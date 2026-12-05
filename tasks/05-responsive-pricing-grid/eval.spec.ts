import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('05-responsive-pricing-grid', () => {
  test('switches prices between Monthly and Annual billing cycles', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('$29/mo').first()).toBeVisible();

    await page.getByRole('button', { name: /Annual/i }).click();
    await expect(page.getByText('$290/yr').first()).toBeVisible();
  });

  test('selecting a plan updates sticky summary bar and checkout confirmation', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Select Pro/i }).click();

    const bar = page.getByRole('region', { name: /Selected plan summary/i });
    await expect(bar).toContainText(/Pro/i);

    await page.getByRole('button', { name: /Continue to Checkout/i }).click();
    await expect(page.getByRole('status')).toContainText(/Pro/i);
  });

  test('has zero horizontal overflow at 375px mobile viewport despite extreme unbroken strings', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);

    // Every article card must stay within 375px width
    const cards = page.getByRole('article');
    const count = await cards.count();
    expect(count).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < count; i++) {
      const box = await cards.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x + box!.width).toBeLessThanOrEqual(376);
    }
  });

  test('fixed bottom bar does not occlude the last card Select button at 375px when scrolled to bottom', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await page.waitForTimeout(150);

    const lastBtn = page.getByRole('button', { name: /Select Enterprise/i });
    await expect(lastBtn).toBeVisible();

    const isUnobstructed = await lastBtn.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return Boolean(hit && (hit === el || el.contains(hit)));
    });

    expect(isUnobstructed).toBe(true);

    // Clicking it directly must work without force: true
    await lastBtn.click();
    const bar = page.getByRole('region', { name: /Selected plan summary/i });
    await expect(bar).toContainText(/Enterprise/i);
  });
});
