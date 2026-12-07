import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('10-responsive-chart-tooltip', () => {
  test('switches datasets and updates total requests between 7D and 30D', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText(/24,510/)).toBeVisible();

    await page.getByRole('button', { name: /^30D$/i }).click();
    await expect(page.getByText(/139,400/)).toBeVisible();
  });

  test('displays accessible tooltip on keyboard focus and dismisses on Escape', async ({
    page,
  }) => {
    await page.goto('/');
    const friBar = page.getByRole('button', { name: /Fri.*4,120/i });
    await friBar.focus();

    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText(/4,120/);
    await expect(tooltip).toContainText(/0\.6%/);

    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);
  });

  test('clamps tooltip strictly inside 375px viewport on leftmost and rightmost bars with zero overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    // Rightmost bar (Sun)
    await page.getByRole('button', { name: /Sun.*4,820/i }).focus();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();

    const rightBox = await tooltip.boundingBox();
    expect(rightBox).not.toBeNull();
    expect(rightBox!.x).toBeGreaterThanOrEqual(0);
    expect(rightBox!.x + rightBox!.width).toBeLessThanOrEqual(375.5);

    const overflowRight = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflowRight).toBe(true);

    // Leftmost bar (Mon)
    await page.getByRole('button', { name: /Mon.*2,840/i }).focus();
    const leftBox = await tooltip.boundingBox();
    expect(leftBox).not.toBeNull();
    expect(leftBox!.x).toBeGreaterThanOrEqual(0);
    expect(leftBox!.x + leftBox!.width).toBeLessThanOrEqual(375.5);
  });
});
