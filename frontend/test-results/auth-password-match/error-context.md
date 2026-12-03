# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> password match
- Location: tests\auth.spec.ts:95:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByLabel('New password', { exact: true })

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - main [ref=e2]:
    - generic [ref=e3]:
      - link "← Back to sign in" [ref=e4] [cursor=pointer]:
        - /url: /auth
      - generic [aria-hidden] [ref=e5]: ◎
      - paragraph [ref=e6]: ACCOUNT RECOVERY
      - heading "Set a new password" [level=1] [ref=e7]
      - paragraph [ref=e8]: Choose a strong password you haven’t used before.
      - alert [ref=e9]:
        - text: This password reset link is invalid or has expired. Request a new one to continue.
        - paragraph [ref=e10]:
          - link "Request a new reset link →" [ref=e11] [cursor=pointer]:
            - /url: /forgot-password
    - paragraph [ref=e12]: Thoughtfully made for your next chapter.
  - generic [ref=e17] [cursor=pointer]:
    - button "Open Next.js Dev Tools" [ref=e18]
    - generic [ref=e22]:
      - button "Open issues overlay" [ref=e23]:
        - generic [ref=e24]:
          - generic [aria-hidden] [ref=e25]: "0"
          - generic [ref=e26]: "1"
        - generic [ref=e27]: Insight
      - button "Collapse issues badge" [ref=e28]
  - alert [ref=e31]
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | 
  3   | // Check Sign in Page Routing
  4   | test('sign in routing', async ({ page }) => {
  5   |     await page.goto('/');
  6   |     await page.getByRole('link', { name: 'Sign in' }).click();
  7   | 
  8   |     await expect(page).toHaveURL('/auth?next=%2F');
  9   | });
  10  | 
  11  | //Check create account routing
  12  | test('create account routing', async ({ page }) => {
  13  |     await page.goto('/');
  14  |     await page.getByRole('link', {name: 'Create account'}).click();
  15  | 
  16  |     await expect(page).toHaveURL('/auth?mode=signup&next=%2F');
  17  | });
  18  | 
  19  | // Check forgot password routing from sign in
  20  | test('forgot password routing', async ({ page }) => {
  21  |     await page.goto('/auth');
  22  |     await page.getByRole('link', {name: 'Forgot password?'}).click();
  23  |     
  24  |     await expect(page).toHaveURL('/forgot-password');
  25  | });
  26  | 
  27  | // Check that users can return to sign in
  28  | test('return to sign in', async ({ page }) => {
  29  |     await page.goto('/forgot-password');
  30  |     await page.getByRole('link', {name: 'Back to sign in'}).click();
  31  | 
  32  |     await expect(page).toHaveURL('/auth');
  33  | });
  34  | 
  35  | // Check switching between sign in and create account on auth page
  36  | test('switch between sign in and create account', async ({ page }) => {
  37  |     await page.goto('/auth');
  38  |     await page.getByRole('tab', {name: 'Create account'}).click();
  39  |     await expect(page.getByLabel('Full name')).toBeVisible();
  40  | 
  41  |     await page.getByRole('tab', {name: 'Sign in'}).click();
  42  |     await expect(page.getByLabel('Full name')).not.toBeVisible();
  43  | });
  44  | 
  45  | // Check that sign ups start empty
  46  | test('sign up starts empty', async ({ page }) => {
  47  |     await page.goto('/auth?mode=signup');
  48  |     await page.getByRole('button', {name: 'Create account'}).click();
  49  |     await expect(page.getByText('Please enter your email address.')).toBeVisible();
  50  |     await expect(page.getByText('Please enter your password.')).toBeVisible();
  51  | });
  52  | 
  53  | // Simulate successful account creation
  54  | test('create a new account', async ({ page }) => {
  55  |     await page.route('*/**/auth/v1/signup*', async route => {
  56  |         await route.fulfill({
  57  |             contentType: 'application/json',
  58  |             body: JSON.stringify({
  59  |                 id: '1',
  60  |                 email: 'student@umass.edu',
  61  |                 user_metadata: {full_name: 'WAA'},
  62  |             })
  63  |         });
  64  |     });
  65  | 
  66  |     await page.goto('/auth?mode=signup');
  67  | 
  68  |     await page.getByLabel('Full name').fill('WAA');
  69  |     await page.getByLabel('Email address').fill('student@umass.edu');
  70  |     await page.getByPlaceholder('At least 8 characters').fill('Password123');
  71  | 
  72  |     await page.getByRole('button', {name: 'Create account'}).click();
  73  |     await expect(page.getByRole('status')).toContainText('Check your inbox for a confirmation link');
  74  | });
  75  | 
  76  | // Simulate password recovery email
  77  | test('send password reset email', async ({ page }) => {
  78  |     await page.route('*/**/auth/v1/recover*', async route => {
  79  |         await route.fulfill({
  80  |             contentType: 'application/json',
  81  |             body: JSON.stringify({})
  82  |         });
  83  |     });
  84  | 
  85  |     await page.goto('/forgot-password');
  86  | 
  87  |     await page.getByLabel('Email address').fill('student@umass.edu');
  88  | 
  89  |     await page.getByRole('button', {name: 'Send reset link'}).click();
  90  | 
  91  |     await expect(page.getByRole('status')).toContainText('Check your inbox');
  92  | });
  93  | 
  94  | // Check password match when resetting
  95  | test('password match', async ({ page }) => {
  96  |     await page.goto('/reset-password');
> 97  |     await page.getByLabel('New password', {exact: true}).fill('NewPassword123');
      |                                                          ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  98  |     await page.getByLabel('Confirm new password').fill('DifferentPassword123');
  99  | 
  100 |     await page.getByRole('button', {name: 'Update password'}).click();
  101 | 
  102 |     await expect(page.getByText('Your passwords do not match.')).toBeVisible();
  103 | });
```