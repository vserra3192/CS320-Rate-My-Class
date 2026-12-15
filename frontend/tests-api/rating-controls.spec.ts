import { test, expect, type Page } from '@playwright/test';
import type { Course } from '../app/components/course-data';

const course: Course = {
  id: 1,
  code: 'CS320',
  title: 'Software Engineering',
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
};

const sliderNames = [
  'Group vs solo work',
  'Amount of Presentations',
  'Workload in class',
  'Workload out of class',
];

async function openRatingForm(page: Page) {
  // The isolated API test server uses a local mock URL for both API and auth.
  // No authenticated session or live database is needed for these UI checks.
  await page.route(/\/api\/v1\/courses\/(?:[^?]*)(?:\?.*)?$/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== 'GET') {
      await route.fulfill({ status: 401, json: { detail: 'Sign in required' } });
    } else if (path === '/api/v1/courses/1/reviews/') {
      await route.fulfill({ json: [] });
    } else if (path === '/api/v1/courses/1/') {
      await route.fulfill({ json: course });
    } else if (path === '/api/v1/courses/') {
      await route.fulfill({ json: { count: 1, next_offset: null, results: [course] } });
    } else {
      await route.fulfill({ status: 404, json: { detail: 'Course not found' } });
    }
  });
  await page.goto('/ratings?courseId=1');
  await page.getByRole('button', { name: 'Rate this class', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Rate this class' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('all four rating sliders start at three and respect the one-to-five range', async ({ page }) => {
  const dialog = await openRatingForm(page);
  await expect(dialog.getByRole('slider')).toHaveCount(4);
  for (const name of sliderNames) {
    const slider = dialog.getByRole('slider', { name, exact: true });
    await expect(slider).toHaveAttribute('min', '1');
    await expect(slider).toHaveAttribute('max', '5');
    await expect(slider).toHaveAttribute('step', '1');
    await expect(slider).toHaveValue('3');
    await slider.press('Home');
    await expect(slider).toHaveValue('1');
    await slider.press('ArrowLeft');
    await expect(slider).toHaveValue('1');
    await slider.press('End');
    await expect(slider).toHaveValue('5');
    await slider.press('ArrowRight');
    await expect(slider).toHaveValue('5');
  }
});

test('each rating slider changes independently in whole-number steps', async ({ page }) => {
  const dialog = await openRatingForm(page);
  const sliders = sliderNames.map(name => dialog.getByRole('slider', { name, exact: true }));
  await sliders[0].press('ArrowRight');
  await sliders[1].press('ArrowLeft');
  await sliders[2].press('End');
  await expect(sliders[0]).toHaveValue('4');
  await expect(sliders[1]).toHaveValue('2');
  await expect(sliders[2]).toHaveValue('5');
  await expect(sliders[3]).toHaveValue('3');
});

test('overall rating starts unselected and allows only one selected score', async ({ page }) => {
  const dialog = await openRatingForm(page);
  const buttons = [1, 2, 3, 4, 5].map(n =>
    dialog.getByRole('button', { name: String(n), exact: true }),
  );
  for (const button of buttons) await expect(button).toHaveAttribute('aria-pressed', 'false');
  await buttons[0].click();
  await expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
  await buttons[4].click();
  for (const button of buttons.slice(0, 4)) await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(buttons[4]).toHaveAttribute('aria-pressed', 'true');
});

test('guest cannot submit a completed rating form and is prompted to sign in', async ({ page }) => {
  const dialog = await openRatingForm(page);
  const submit = dialog.getByRole('button', { name: 'Post review', exact: true });
  await expect(submit).toBeDisabled();
  await dialog.getByRole('button', { name: '5', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '5', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', /\/auth\?next=.*courseId/);
});
