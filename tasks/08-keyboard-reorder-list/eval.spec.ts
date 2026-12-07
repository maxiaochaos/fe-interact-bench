import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('08-keyboard-reorder-list', () => {
  test('disables boundary Up/Down buttons and reorders items via button click with live announcement', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('button', { name: /Move Audit Auth Tokens up/i }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: /Move Write Release Notes down/i }),
    ).toBeDisabled();

    await page
      .getByRole('button', { name: /Move Database Migration up/i })
      .click();

    const firstItem = page.getByRole('listitem').first();
    await expect(firstItem).toContainText('Database Migration');
    await expect(page.getByRole('status')).toContainText(/Database Migration/i);
    await expect(page.getByRole('status')).toContainText(/position 1/i);
  });

  test('reorders via keyboard ArrowUp/ArrowDown while keeping focus on the moved handle', async ({
    page,
  }) => {
    await page.goto('/');
    const handle = page.getByRole('button', {
      name: /Reorder Setup CI Pipeline/i,
    });
    await handle.focus();
    await page.keyboard.press('ArrowUp');

    const secondItem = page.getByRole('listitem').nth(1);
    await expect(secondItem).toContainText('Setup CI Pipeline');
    await expect(handle).toBeFocused();

    await page.keyboard.press('ArrowUp');
    const firstItem = page.getByRole('listitem').first();
    await expect(firstItem).toContainText('Setup CI Pipeline');
    await expect(handle).toBeFocused();
  });

  test('reverts reorder steps via Undo button and disables Undo when history is empty', async ({
    page,
  }) => {
    await page.goto('/');
    const undoBtn = page.getByRole('button', { name: /Undo/i });
    await expect(undoBtn).toBeDisabled();

    await page
      .getByRole('button', { name: /Move Database Migration up/i })
      .click();
    await expect(page.getByRole('listitem').first()).toContainText(
      'Database Migration',
    );
    await expect(undoBtn).toBeEnabled();

    await undoBtn.click();
    await expect(page.getByRole('listitem').first()).toContainText(
      'Audit Auth Tokens',
    );
    await expect(undoBtn).toBeDisabled();
  });
});
