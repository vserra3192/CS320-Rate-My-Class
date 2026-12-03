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


const TEST_EMAIL = 'riazahamedf@gmail.com';
const TEST_PASSWORD = 'password';


async function signIn(page: Page) {
    await page.goto('/auth');
    await page.getByLabel('Email address').fill(TEST_EMAIL);
    await page.getByLabel('Password').fill(TEST_PASSWORD);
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

    await expect(page.getByText('Invalid login credentials')).toBeVisible();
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


