import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('04-modal-focus-trap', () => {
  test('opens primary modal and traps Tab / Shift+Tab focus strictly inside it', async ({
    page,
  }) => {
    await page.goto('/');
    const openBtn = page.getByRole('button', { name: /Open Settings/i });
    await openBtn.click();

    const primaryDialog = page.getByRole('dialog', {
      name: /Workspace Settings/i,
    });
    await expect(primaryDialog).toBeVisible();

    // Press Tab 8 times and verify focus never leaves primaryDialog
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      const inside = await primaryDialog.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(inside).toBe(true);
    }

    // Press Shift+Tab 5 times and verify focus stays inside primaryDialog
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Shift+Tab');
      const inside = await primaryDialog.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(inside).toBe(true);
    }
  });

  test('traps Tab focus strictly inside the secondary confirmation modal when stacked', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open Settings/i }).click();
    await page.getByRole('button', { name: /Delete Workspace/i }).click();

    const confirmDialog = page
      .getByRole('alertdialog', { name: /Confirm Deletion/i })
      .or(page.getByRole('dialog', { name: /Confirm Deletion/i }));
    await expect(confirmDialog).toBeVisible();

    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const inside = await confirmDialog.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(inside).toBe(true);
    }
  });

  test('pressing Escape once closes only the secondary modal and restores focus to Delete Workspace', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open Settings/i }).click();
    const deleteBtn = page.getByRole('button', { name: /Delete Workspace/i });
    await deleteBtn.click();

    const confirmDialog = page
      .getByRole('alertdialog', { name: /Confirm Deletion/i })
      .or(page.getByRole('dialog', { name: /Confirm Deletion/i }));
    await expect(confirmDialog).toBeVisible();

    // First Escape closes ONLY secondary modal
    await page.keyboard.press('Escape');
    await expect(confirmDialog).toHaveCount(0);

    const primaryDialog = page.getByRole('dialog', {
      name: /Workspace Settings/i,
    });
    await expect(primaryDialog).toBeVisible();
    await expect(deleteBtn).toBeFocused();
  });

  test('pressing Escape a second time closes primary modal and restores focus to trigger button', async ({
    page,
  }) => {
    await page.goto('/');
    const openBtn = page.getByRole('button', { name: /Open Settings/i });
    await openBtn.click();
    await page.getByRole('button', { name: /Delete Workspace/i }).click();

    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(openBtn).toBeFocused();
  });

  test('confirming deletion closes both modals, updates status, and restores focus', async ({
    page,
  }) => {
    await page.goto('/');
    const openBtn = page.getByRole('button', { name: /Open Settings/i });
    await openBtn.click();
    await page.getByRole('button', { name: /Delete Workspace/i }).click();
    await page.getByRole('button', { name: /Confirm Delete/i }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByText(/Workspace deleted/i)).toBeVisible();
    await expect(openBtn).toBeFocused();
  });
});
