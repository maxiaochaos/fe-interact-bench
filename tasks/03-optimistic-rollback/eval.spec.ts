import { test, expect } from '@fe-interact-bench/evaluator/test';

const INITIAL_ITEMS = [
  { id: 'item-1', title: 'Design System Tokens', likes: 12, liked: false },
  { id: 'item-2', title: 'Virtual Scroll Engine', likes: 24, liked: true },
  { id: 'item-3', title: 'Accessibility Audit Guide', likes: 8, liked: false },
];

test.describe('03-optimistic-rollback', () => {
  test('optimistically updates Like immediately and rolls back on HTTP 500', async ({
    page,
  }) => {
    await page.route('**/api/items', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: INITIAL_ITEMS }),
      });
    });

    await page.route('**/api/items/item-1/like', async (route) => {
      await new Promise((r) => setTimeout(r, 350));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Server failure' }),
      });
    });

    await page.goto('/');
    const likeBtn = page.getByRole('button', {
      name: /Like.*Design System Tokens/i,
    });
    await expect(likeBtn).toContainText('12');
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'false');

    await likeBtn.click();

    // Immediately updated optimistically before 350ms server error arrives
    await expect(likeBtn).toContainText('13');
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'true');

    // After 500 returns, rolls back accurately and shows alert
    await expect(likeBtn).toContainText('12', { timeout: 2000 });
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('optimistically renames an item and rolls back on HTTP 500', async ({
    page,
  }) => {
    await page.route('**/api/items', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: INITIAL_ITEMS }),
      });
    });

    await page.route('**/api/items/item-1', async (route) => {
      if (route.request().method() === 'PATCH') {
        await new Promise((r) => setTimeout(r, 300));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Rename failed' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    await page
      .getByRole('button', { name: /Rename Design System Tokens/i })
      .click();

    const input = page.getByLabel(/Edit title/i);
    await input.fill('Renamed Architecture');
    await page.getByRole('button', { name: /^Save$/i }).click();

    // Optimistically updated immediately
    await expect(page.getByText('Renamed Architecture')).toBeVisible();

    // Rolls back to original title after 500
    await expect(
      page.getByText('Design System Tokens', { exact: true }),
    ).toBeVisible({
      timeout: 2000,
    });
    await expect(
      page.getByText('Renamed Architecture', { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('optimistically deletes an item and restores it on HTTP 500', async ({
    page,
  }) => {
    await page.route('**/api/items', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: INITIAL_ITEMS }),
      });
    });

    await page.route('**/api/items/item-2', async (route) => {
      if (route.request().method() === 'DELETE') {
        await new Promise((r) => setTimeout(r, 300));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Delete failed' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    await expect(page.getByText('Virtual Scroll Engine')).toBeVisible();

    await page
      .getByRole('button', { name: /Delete Virtual Scroll Engine/i })
      .click();

    // Optimistically removed immediately
    await expect(
      page.getByText('Virtual Scroll Engine', { exact: true }),
    ).toHaveCount(0);

    // Restored after 500
    await expect(
      page.getByText('Virtual Scroll Engine', { exact: true }),
    ).toBeVisible({
      timeout: 2000,
    });
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('handles rapid consecutive Like clicks without out-of-order corruption', async ({
    page,
  }) => {
    let callCount = 0;
    await page.route('**/api/items', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: INITIAL_ITEMS }),
      });
    });

    await page.route('**/api/items/item-1/like', async (route) => {
      callCount++;
      const currentCall = callCount;
      const body = route.request().postDataJSON() as { liked: boolean };
      // First request is slow (700ms) and fails; 2nd & 3rd are fast and succeed
      if (currentCall === 1) {
        await new Promise((r) => setTimeout(r, 700));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Stale failure' }),
        });
        return;
      }
      await new Promise((r) => setTimeout(r, 40));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'item-1',
          liked: body.liked,
          likes: body.liked ? 13 : 12,
        }),
      });
    });

    await page.goto('/');
    const likeBtn = page.getByRole('button', {
      name: /Like.*Design System Tokens/i,
    });

    // Click 1 (like -> 13, slow 500), Click 2 (unlike -> 12, fast 200), Click 3 (like -> 13, fast 200)
    await likeBtn.click();
    await page.waitForTimeout(40);
    await likeBtn.click();
    await page.waitForTimeout(40);
    await likeBtn.click();

    await expect(likeBtn).toContainText('13');
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'true');

    // Wait past the slow 700ms 1st request failure — must NOT overwrite latest succeeded state!
    await page.waitForTimeout(850);
    await expect(likeBtn).toContainText('13');
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'true');
  });
});
