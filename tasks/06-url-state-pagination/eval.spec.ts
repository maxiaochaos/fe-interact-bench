import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('06-url-state-pagination', () => {
  test('syncs pagination and category filter to URL query parameters', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText(/Page 1 of 6/i)).toBeVisible();

    await page.getByRole('button', { name: /Next/i }).click();
    await expect(page.getByText(/Page 2 of 6/i)).toBeVisible();
    await expect(page).toHaveURL(/page=2/);

    await page.getByLabel(/Category/i).selectOption('Security');
    // Changing category must reset page back to 1 (12 Security items -> 2 pages)
    await expect(page.getByText(/Page 1 of 2/i)).toBeVisible();
    await expect(page).toHaveURL(/category=Security/);
    await expect(page).not.toHaveURL(/page=2/);
  });

  test('hydrates state from deep-linked URL query parameters', async ({
    page,
  }) => {
    await page.goto('/?category=Storage&page=2');
    await expect(page.getByLabel(/Category/i)).toHaveValue('Storage');
    await expect(page.getByText(/Page 2 of 2/i)).toBeVisible();
    await expect(page.getByText(/Storage Node #/i).first()).toBeVisible();
  });

  test('restores previous filter and page accurately on browser Back and Forward', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Next/i }).click();
    await expect(page.getByText(/Page 2 of 6/i)).toBeVisible();

    await page.getByLabel(/Category/i).selectOption('Network');
    await expect(page.getByText(/Page 1 of 2/i)).toBeVisible();

    await page.goBack();
    await expect(page.getByLabel(/Category/i)).toHaveValue('All');
    await expect(page.getByText(/Page 2 of 6/i)).toBeVisible();

    await page.goForward();
    await expect(page.getByLabel(/Category/i)).toHaveValue('Network');
    await expect(page.getByText(/Page 1 of 2/i)).toBeVisible();
  });

  test('clamps out-of-range page numbers safely without rendering empty page', async ({
    page,
  }) => {
    await page.goto('/?category=Compute&page=999');
    await expect(page.getByText(/Page 2 of 2/i)).toBeVisible();
    await expect(page.getByText(/Compute Node #/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Next/i })).toBeDisabled();
  });

  test('displays empty state when search matches zero products', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel(/Search catalog/i).fill('nonexistent-xyz');
    await expect(page.getByText(/No products found/i)).toBeVisible();
    await expect(page.getByText(/Page 1 of 1/i)).toBeVisible();
  });
});
