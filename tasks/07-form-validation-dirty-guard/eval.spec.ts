import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('07-form-validation-dirty-guard', () => {
  test('sets aria-invalid/aria-describedby and moves focus to the first invalid field on submit', async ({
    page,
  }) => {
    await page.goto('/');
    const emailInput = page.getByLabel(/Email/i);
    const bioInput = page.getByLabel(/Bio/i);

    await emailInput.fill('not-an-email');
    await bioInput.fill('x'.repeat(130));
    await page.getByRole('button', { name: /Save Profile/i }).click();

    await expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy = await emailInput.getAttribute('aria-describedby');
    expect(Boolean(describedBy)).toBe(true);
    await expect(emailInput).toBeFocused();
  });

  test('rejects taken username via async API check and focuses username input', async ({
    page,
  }) => {
    await page.route('**/api/check-username**', async (route) => {
      const url = new URL(route.request().url());
      const u = (url.searchParams.get('u') || '').toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ username: u, available: u !== 'admin' }),
      });
    });

    await page.goto('/');
    const usernameInput = page.getByLabel(/Username/i);
    await usernameInput.fill('admin');
    await page.getByRole('button', { name: /Save Profile/i }).click();

    await expect(page.getByText(/already taken/i)).toBeVisible();
    await expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
    await expect(usernameInput).toBeFocused();
  });

  test('navigates immediately without dialog when form is clean', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Leave Page/i }).click();

    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByText(/Navigated away safely/i)).toBeVisible();
  });

  test('guards dirty edits with Unsaved Changes dialog and allows Stay or Discard', async ({
    page,
  }) => {
    await page.goto('/');
    const bioInput = page.getByLabel(/Bio/i);
    await bioInput.fill('Edited unsaved bio');

    await page.getByRole('button', { name: /Leave Page/i }).click();
    const dialog = page
      .getByRole('alertdialog', { name: /Unsaved Changes/i })
      .or(page.getByRole('dialog', { name: /Unsaved Changes/i }));
    await expect(dialog).toBeVisible();

    await page.getByRole('button', { name: /Stay/i }).click();
    await expect(dialog).toHaveCount(0);
    await expect(bioInput).toHaveValue('Edited unsaved bio');

    await page.getByRole('button', { name: /Leave Page/i }).click();
    await page.getByRole('button', { name: /Discard Changes/i }).click();
    await expect(page.getByText(/Navigated away safely/i)).toBeVisible();
  });

  test('clears dirty state after successful save so Leave Page no longer warns', async ({
    page,
  }) => {
    await page.route('**/api/check-username**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ username: 'fresh_user', available: true }),
      });
    });

    await page.goto('/');
    await page.getByLabel(/Username/i).fill('fresh_user');
    await page.getByRole('button', { name: /Save Profile/i }).click();
    await expect(page.getByText(/Profile saved/i)).toBeVisible();

    await page.getByRole('button', { name: /Leave Page/i }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByText(/Navigated away safely/i)).toBeVisible();
  });
});
