import { test, expect, type Page } from '@playwright/test';

//1. Check Sign in Page Routing
//2. Check create account routing
//3. Check forgot password routing from sign in
//4. Check that users can return to sign in
//5. Check switching between sign in and create account on auth page
//6. Check that sign ups start empty
//7. Simulate successful account creation
//8. Simulate password recovery email




// Check Sign in Page Routing
test('sign in routing', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in' }).click();

    await expect(page).toHaveURL('/auth?next=%2F');
});

//Check create account routing
test('create account routing', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', {name: 'Create account'}).click();

    await expect(page).toHaveURL('/auth?mode=signup&next=%2F');
});

// Check forgot password routing from sign in
test('forgot password routing', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('link', {name: 'Forgot password?'}).click();
    
    await expect(page).toHaveURL('/forgot-password');
});

// Check that users can return to sign in
test('return to sign in', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByRole('link', {name: 'Back to sign in'}).click();

    await expect(page).toHaveURL('/auth');
});

// Check switching between sign in and create account on auth page
test('switch between sign in and create account', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('tab', {name: 'Create account'}).click();
    await expect(page.getByLabel('Full name')).toBeVisible();

    await page.getByRole('tab', {name: 'Sign in'}).click();
    await expect(page.getByLabel('Full name')).not.toBeVisible();
});

// Check that sign ups start empty
test('sign up starts empty', async ({ page }) => {
    await page.goto('/auth?mode=signup');
    await page.getByRole('button', {name: 'Create account'}).click();
    await expect(page.getByText('Please enter your email address.')).toBeVisible();
    await expect(page.getByText('Please enter your password.')).toBeVisible();
});

// Simulate successful account creation
test('create a new account', async ({ page }) => {
    await page.route('*/**/auth/v1/signup*', async route => {
        await route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({
                id: '1',
                email: 'student@umass.edu',
                user_metadata: {full_name: 'WAA'},
            })
        });
    });

    await page.goto('/auth?mode=signup');

    await page.getByLabel('Full name').fill('WAA');
    await page.getByLabel('Email address').fill('student@umass.edu');
    await page.getByPlaceholder('At least 8 characters').fill('Password123');

    await page.getByRole('button', {name: 'Create account'}).click();
    await expect(page.getByRole('status')).toContainText('Check your inbox for a confirmation link');
});

// Simulate password recovery email
test('send password reset email', async ({ page }) => {
    await page.route('*/**/auth/v1/recover*', async route => {
        await route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({})
        });
    });

    await page.goto('/forgot-password');

    await page.getByLabel('Email address').fill('student@umass.edu');

    await page.getByRole('button', {name: 'Send reset link'}).click();

    await expect(page.getByRole('status')).toContainText('Check your inbox');
});

//~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

//Sign in Success
//Check incorrect password
//Check invalid email entries
//Check email + password empty
//Check create account invalid email


const TEST_EMAIL = process.env.TEST_EMAIL!;
const TEST_PASSWORD = process.env.TEST_PASSWORD!;

const PROFESSOR_TEST_EMAIL = process.env.PROFESSOR_TEST_EMAIL!;
const PROFESSOR_TEST_PASSWORD = process.env.PROFESSOR_TEST_PASSWORD!;


async function signIn(page: Page) {
    await page.goto('/auth');
    await page.getByLabel('Email address').fill(TEST_EMAIL);
    await page.getByLabel('Password').fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
}

async function profsignIn(page: Page) {
    await page.goto('/auth');
    await page.getByLabel('Email address').fill(PROFESSOR_TEST_EMAIL);
    await page.getByLabel('Password').fill(PROFESSOR_TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
}

//Check Valid Sign in 
test('Valid Sign In', async ({ page }) => {
    await page.goto('/auth');
    await signIn(page);

});

//Check incorrect password
test('incorrect password', async ({page}) => {
    await page.goto('/auth');
    await page.getByLabel('Email address').fill(TEST_EMAIL);
    await page.getByLabel('Password').fill('111');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Invalid login credentials')).toBeVisible({timeout: 5000});
});

//Check invalid email entries
test('invalid email', async ({page}) => {
    await page.goto('/auth');
    await page.getByLabel('Email address').fill('AAAAA');
    await page.getByLabel('Password').fill('111');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Please enter a valid email address.')).toBeVisible();
});

//Check email + password empty in sign in
test('empty email + password', async ({page}) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Please enter your email address.')).toBeVisible();
    await expect(page.getByText('Please enter your password.')).toBeVisible();
});

//Check inability to post review when signed out
test('signed out review attempt', async ({page}) => {
    await page.goto('/ratings?courseId=1');
    
    await page.getByRole('button', {name: 'Rate this class'}).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', {name: '5'}).click();
    await expect(page.getByRole('dialog').getByRole('button', {name: 'Post review'})).toBeDisabled();
    await expect(page.getByRole('dialog').getByRole('link', {name: 'Sign in'})).toBeVisible();
});

//Check posting when signed in as a student
test('signed in review attempt as a student', async ({page}) => {
    await signIn(page);
    await page.waitForTimeout(5000);
    await page.goto('/ratings?courseId=1');
    
    await page.getByRole('button', {name: 'Rate this class'}).click();

    const review = page.getByRole('dialog');

    await expect(review).toBeVisible();
    await page.getByRole('dialog').getByRole('button', {name: '5'}).click();

    await page.route(
        '**/api/v1/courses/1/reviews/',
        async route => {
            if (route.request().method() !== 'POST') {
                await route.continue();
                return;
            }

            await route.fulfill({
                status: 201,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 10,
                    author: 'Test Student',
                    author_role: 'student',
                    overall_rating: 5,
                    comment: 'This is a test review.'
                })
            });
        }
    );
    await expect(review.getByRole('button', {name: 'Post review'})).toBeEnabled();

    const responsePromise = page.waitForResponse(response =>
    response.url().endsWith('/api/v1/courses/1/reviews/') &&
    response.request().method() === 'POST');

    await review.getByRole('button', {name: 'Post review'}).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
});

//Signed in as student professor comment should be unavailable
test('professor add comment shouldnt be visible to students', async ({page}) => {
    await page.goto('/ratings/professor?courseId=1');

    await expect(page.getByRole('button', { name: 'Add a comment' })).not.toBeVisible();

});

//Check posting when signed in as a professor
test('signed in comment attempt as a professor', async ({page}) => {
    await profsignIn(page);
    await page.waitForTimeout(5000);
    await page.goto('/ratings/professor?courseId=1');

    await page.getByRole('button', {name: 'Add a comment'}).click();

    const review = page.getByRole('dialog');

    await expect(review).toBeVisible();

    await review.getByLabel('Comment', {exact: true}).fill('This is a test professor comment.');

    await page.route(
        '**/api/v1/courses/1/reviews/',
        async route => {
            if (route.request().method() !== 'POST') {
                await route.continue();
                return;
            }

            await route.fulfill({
                status: 201,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 11,
                    author: 'Test Professor',
                    author_role: 'professor',
                    comment: 'This is a test professor comment.'
                })
            });
        }
    );

    await expect(review.getByRole('button', {
        name: 'Post comment'
    })).toBeEnabled();

    const responsePromise = page.waitForResponse(response =>
        response.url().endsWith('/api/v1/courses/1/reviews/') &&
        response.request().method() === 'POST');

    await review.getByRole('button', {name: 'Post comment'}).click();

    const response = await responsePromise;
    expect(response.status()).toBe(201);

    await expect(review.getByRole('status')).toContainText('Posted.');
});

//Signed in as professor student rating should be unavailable
test('student rating button shouldnt be visible to professors', async ({page}) => {
    await profsignIn(page);
    await page.waitForTimeout(5000);
    await page.goto('/ratings?courseId=1');

    await expect(page.getByRole('button', {name: 'Rate this class'})).not.toBeVisible();
});
