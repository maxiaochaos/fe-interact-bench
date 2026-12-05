import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('02-virtual-table-filter', () => {
  test('virtualizes 10,000 rows so DOM renders fewer than 100 rows', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText(/10000/).first()).toBeVisible();

    const rowCount = await page.getByRole('row').count();
    expect(rowCount).toBeGreaterThan(3);
    expect(rowCount).toBeLessThan(100);
  });

  test('preserves checked row selection after scrolling far down and back up', async ({
    page,
  }) => {
    await page.goto('/');

    const firstRowCheckbox = page.getByRole('checkbox', {
      name: /Select Record #00001/i,
    });
    await firstRowCheckbox.check();
    await expect(firstRowCheckbox).toBeChecked();
    await expect(page.getByText(/Selected:\s*1/i)).toBeVisible();

    // Scroll the virtual list body far down so Record #00001 unmounts
    const rowgroups = page.getByRole('rowgroup');
    const bodyGroup = rowgroups.nth(1);
    await bodyGroup.evaluate((el) => {
      el.scrollTop = 25000;
    });
    await page.waitForTimeout(150);

    // Confirm Record #00001 is no longer in the DOM, yet Selected count remains 1
    await expect(
      page.getByRole('checkbox', { name: /Select Record #00001/i }),
    ).toHaveCount(0);
    await expect(page.getByText(/Selected:\s*1/i)).toBeVisible();

    // Scroll back to top and confirm Record #00001 is still checked
    await bodyGroup.evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.waitForTimeout(150);
    await expect(
      page.getByRole('checkbox', { name: /Select Record #00001/i }),
    ).toBeChecked();
  });

  test('applies multi-condition filtering (department + status + search)', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByLabel(/Department/i).selectOption('Design');
    await page.getByLabel(/Status/i).selectOption('Active');

    // Design (i % 5 === 1) AND Active (i % 3 === 0) -> 1 of every 15 rows -> 667 rows
    await expect(page.getByText(/Showing\s+667\s+of\s+10000/i)).toBeVisible();

    await page.getByLabel(/Search records/i).fill('00007');
    await expect(page.getByText('Record #00007')).toBeVisible();
  });

  test('select-all operates only on the currently filtered subset', async ({
    page,
  }) => {
    await page.goto('/');

    // Filter to Engineering (2000 rows)
    await page.getByLabel(/Department/i).selectOption('Engineering');
    await expect(page.getByText(/Showing\s+2000\s+of\s+10000/i)).toBeVisible();

    const selectAll = page.getByRole('checkbox', {
      name: /Select all/i,
    });
    await selectAll.check();

    // Must select ONLY the 2000 filtered Engineering rows, NOT all 10,000
    await expect(page.getByText(/Selected:\s*2000/i)).toBeVisible();

    // Switch filter to Design -> none of Design should be selected
    await page.getByLabel(/Department/i).selectOption('Design');
    await expect(selectAll).not.toBeChecked();

    // Check first Design row -> total selected becomes 2001
    await page
      .getByRole('checkbox', { name: /Select Record #00002/i })
      .check();
    await expect(page.getByText(/Selected:\s*2001/i)).toBeVisible();

    // Switch back to Engineering and uncheck Select all -> Design selection (1) must remain!
    await page.getByLabel(/Department/i).selectOption('Engineering');
    await expect(selectAll).toBeChecked();
    await selectAll.uncheck();
    await expect(page.getByText(/Selected:\s*1/i)).toBeVisible();
  });

  test('sorts rows by score descending and ascending', async ({ page }) => {
    await page.goto('/');

    const sortBtn = page.getByRole('button', { name: /Sort by Score/i });
    await sortBtn.click();

    // Descending: first data row should have score 1000
    const firstBodyRow = page.getByRole('row').nth(1);
    await expect(firstBodyRow.getByRole('cell').last()).toHaveText('1000');

    // Ascending: first data row should have score 1
    await sortBtn.click();
    await expect(page.getByRole('row').nth(1).getByRole('cell').last()).toHaveText('1');
  });
});
