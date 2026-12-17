import { test, expect, type Page } from '@playwright/test';
import type { Course } from '../app/components/course-data';

const courses: Course[] = Array.from({ length: 45 }, (_, i) => ({
  id: i + 1,
  code: i < 25 ? `CS${100 + i}` : `HIST${100 + i}`,
  title: i < 25 ? `Software Engineering ${i + 1}` : `History ${i + 1}`,
  professor: 'Test Instructor',
  credits: 3,
  review_count: 0,
  average_ratings: {
    overall_rating: null,
    group_vs_solo: null,
    presentations: null,
    workload_in_class: null,
    workload_out_of_class: null,
  },
}));

type CourseRequest = { search: string; limit: number; offset: number };
type Failure = 'http' | 'network' | null;

// A controlled catalog makes the tests independent of the shared database.
async function mockCourseApi(page: Page) {
  const requests: CourseRequest[] = [];
  let failure: Failure = null;

  await page.route(/\/api\/v1\/courses\/(?:\?.*)?$/, async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const search = params.get('search') ?? '';
    const limit = Number(params.get('limit'));
    const offset = Number(params.get('offset'));
    requests.push({ search, limit, offset });

    if (failure === 'http') {
      await route.fulfill({ status: 503, json: { detail: 'Service unavailable' } });
      return;
    }
    if (failure === 'network') {
      await route.abort('failed');
      return;
    }
    if (!params.has('limit') || !params.has('offset') || limit !== 20 || !Number.isInteger(offset) || offset < 0) {
      await route.fulfill({ status: 400, json: { detail: 'Invalid pagination request' } });
      return;
    }

    const query = search.toLowerCase();
    const matches = courses.filter(({ title, code }) =>
      title.toLowerCase().includes(query) || (code ?? '').toLowerCase().includes(query),
    );
    const results = matches.slice(offset, offset + limit);
    const end = offset + results.length;
    await route.fulfill({
      json: {
        count: matches.length,
        next_offset: end < matches.length && results.length > 0 ? end : null,
        results,
      },
    });
  });

  return { requests, setFailure: (value: Failure) => { failure = value; } };
}

function controls(page: Page) {
  const top = page.getByRole('navigation', { name: 'Course pagination (top)', exact: true });
  return {
    top,
    previous: top.getByRole('button', { name: 'Previous page', exact: true }),
    next: top.getByRole('button', { name: 'Next page', exact: true }),
    range: top.getByRole('status'),
    rows: page.getByRole('link', { name: 'View class ratings', exact: true }),
    search: page.getByRole('textbox', { name: 'Search classes', exact: true }),
    submit: page.getByRole('button', { name: 'Search Classes', exact: true }),
    clear: page.getByRole('button', { name: 'Clear search', exact: true }),
  };
}

async function expectPage(page: Page, start: number, end: number, total: number) {
  const ui = controls(page);
  await expect(ui.range).toHaveText(`${start}–${end} of ${total}`);
  await expect(ui.rows).toHaveCount(end - start + 1);
}

async function expectRequest(requests: CourseRequest[], search: string, offset: number) {
  await expect.poll(() => requests).toContainEqual({ search, limit: 20, offset });
}

test('initial page requests and displays only twenty courses', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  await expectRequest(api.requests, '', 0);
  const ui = controls(page);
  await expect(ui.previous).toBeDisabled();
  await expect(ui.next).toBeEnabled();
  await expect(ui.rows.first()).toHaveAttribute('href', '/ratings?courseId=1');
  await expect(ui.rows.last()).toHaveAttribute('href', '/ratings?courseId=20');
});

test('next and previous arrows replace results and send the correct offsets', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  const ui = controls(page);
  await ui.next.click();
  await expectPage(page, 21, 40, 45);
  await expectRequest(api.requests, '', 20);
  await expect(ui.rows.first()).toHaveAttribute('href', '/ratings?courseId=21');
  await expect(ui.rows.last()).toHaveAttribute('href', '/ratings?courseId=40');
  await expect(page.getByRole('link', { name: 'Software Engineering 1', exact: true })).toHaveCount(0);
  await ui.previous.click();
  await expectPage(page, 1, 20, 45);
  await expect(ui.rows.first()).toHaveAttribute('href', '/ratings?courseId=1');
  expect(api.requests[api.requests.length - 1]).toEqual({ search: '', limit: 20, offset: 0 });
  await expect(ui.previous).toBeDisabled();
});

test('last page shows the remaining courses and disables next navigation', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  const ui = controls(page);
  await ui.next.click();
  await expectPage(page, 21, 40, 45);
  await ui.next.click();
  await expectPage(page, 41, 45, 45);
  await expectRequest(api.requests, '', 40);
  await expect(ui.rows.last()).toHaveAttribute('href', '/ratings?courseId=45');
  await expect(ui.previous).toBeEnabled();
  await expect(ui.next).toBeDisabled();
  const bottom = page.getByRole('navigation', { name: 'Course pagination (bottom)', exact: true });
  await expect(bottom.getByRole('status')).toHaveText('41–45 of 45');
  await expect(bottom.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('new search resets the page and retains the query on subsequent pages', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  const ui = controls(page);
  await ui.next.click();
  await expectPage(page, 21, 40, 45);
  await ui.search.fill('  Software  ');
  await ui.submit.click();
  await expectPage(page, 1, 20, 25);
  await expectRequest(api.requests, 'Software', 0);
  await expect(ui.previous).toBeDisabled();
  await ui.next.click();
  await expectPage(page, 21, 25, 25);
  await expectRequest(api.requests, 'Software', 20);
  await expect(ui.next).toBeDisabled();
});

test('course code search works with Enter and clearing restores the catalog', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  const ui = controls(page);
  await ui.search.fill('cs100');
  await ui.search.press('Enter');
  await expectPage(page, 1, 1, 1);
  await expectRequest(api.requests, 'cs100', 0);
  await expect(ui.rows.first()).toHaveAttribute('href', '/ratings?courseId=1');
  await expect(ui.next).toBeDisabled();
  await ui.clear.click();
  await expectPage(page, 1, 20, 45);
  await expect(ui.search).toHaveValue('');
  expect(api.requests[api.requests.length - 1]).toEqual({ search: '', limit: 20, offset: 0 });
});

test('empty results show a message and disable both arrows', async ({ page }) => {
  const api = await mockCourseApi(page);
  await page.goto('/');
  await expectPage(page, 1, 20, 45);
  const ui = controls(page);
  await ui.search.fill('no-matching-course');
  await ui.submit.click();
  await expect(page.getByText('No courses found.', { exact: true })).toBeVisible();
  await expect(ui.range).toHaveText('0 results');
  await expect(ui.rows).toHaveCount(0);
  await expect(ui.previous).toBeDisabled();
  await expect(ui.next).toBeDisabled();
  await expectRequest(api.requests, 'no-matching-course', 0);
});

for (const failure of ['http', 'network'] as const) {
  test(`handles ${failure === 'http' ? 'a 503 response' : 'a network failure'} and recovers on retry`, async ({ page }) => {
    const api = await mockCourseApi(page);
    await page.goto('/');
    await expectPage(page, 1, 20, 45);
    const ui = controls(page);
    api.setFailure(failure);
    await ui.search.fill('Software');
    await ui.submit.click();
    await expect(page.getByText('Could not load classes.', { exact: true })).toBeVisible();
    await expect(page.getByText('No courses found.', { exact: true })).toHaveCount(0);
    await expect(ui.rows).toHaveCount(0);
    await expect(ui.previous).toBeDisabled();
    await expect(ui.next).toBeDisabled();
    api.setFailure(null);
    await ui.submit.click();
    await expectPage(page, 1, 20, 25);
    await expect(page.getByText('Could not load classes.', { exact: true })).toHaveCount(0);
  });
}
