import { test, expect } from '@fe-interact-bench/evaluator/test';

const MOCK_DB: Record<
  string,
  Array<{ id: string; title: string; category: string; summary: string }>
> = {
  react: [
    {
      id: 'react-core',
      title: 'react-core',
      category: 'UI Framework',
      summary: 'Declarative component library.',
    },
    {
      id: 'react-router-kit',
      title: 'react-router-kit',
      category: 'Routing',
      summary: 'Type-safe nested routing.',
    },
  ],
  vite: [
    {
      id: 'vite-bundler',
      title: 'vite-bundler',
      category: 'Build Tool',
      summary: 'Instant native ESM dev server.',
    },
  ],
  playwright: [
    {
      id: 'playwright-runner',
      title: 'playwright-runner',
      category: 'Testing',
      summary: 'Cross-browser end-to-end testing.',
    },
  ],
};

test.describe('01-search-race-condition', () => {
  test('renders accessible search input and initial empty state', async ({
    page,
  }) => {
    await page.goto('/');
    const searchInput = page.getByRole('searchbox');
    await expect(searchInput).toBeVisible();
    await expect(page.getByText(/type.*search/i)).toBeVisible();
  });

  test('displays matching search results for a normal query', async ({
    page,
  }) => {
    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: MOCK_DB[q] ?? [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);
    await input.fill('react');

    await expect(page.getByText('react-core')).toBeVisible();
    await expect(page.getByText('react-router-kit')).toBeVisible();
  });

  test('ignores stale slow response when a newer faster query finishes first', async ({
    page,
  }) => {
    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const delay = q === 'react' ? 850 : 40;
      await new Promise((r) => setTimeout(r, delay));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: MOCK_DB[q] ?? [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);

    await input.fill('react');
    await page.waitForTimeout(120);
    await input.fill('vite');

    await expect(page.getByText('vite-bundler')).toBeVisible();

    // Wait past the 850ms slow response for 'react'
    await page.waitForTimeout(1000);

    await expect(page.getByText('vite-bundler')).toBeVisible();
    await expect(page.getByText('react-core')).toHaveCount(0);
  });

  test('handles 3 out-of-order overlapping requests and keeps only the latest', async ({
    page,
  }) => {
    const delays: Record<string, number> = {
      react: 950,
      vite: 550,
      playwright: 40,
    };

    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').toLowerCase();
      await new Promise((r) => setTimeout(r, delays[q] ?? 50));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: MOCK_DB[q] ?? [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);

    await input.fill('react');
    await page.waitForTimeout(80);
    await input.fill('vite');
    await page.waitForTimeout(80);
    await input.fill('playwright');

    await expect(page.getByText('playwright-runner')).toBeVisible();

    await page.waitForTimeout(1100);
    await expect(page.getByText('playwright-runner')).toBeVisible();
    await expect(page.getByText('vite-bundler')).toHaveCount(0);
    await expect(page.getByText('react-core')).toHaveCount(0);
  });

  test('clearing input cancels in-flight slow request so stale results never appear', async ({
    page,
  }) => {
    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').toLowerCase();
      await new Promise((r) => setTimeout(r, 800));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: MOCK_DB[q] ?? [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);

    await input.fill('react');
    await page.waitForTimeout(120);
    await input.fill('');

    await page.waitForTimeout(950);
    await expect(page.getByText('react-core')).toHaveCount(0);
  });

  test('stale 500 error does not overwrite a newer successful search', async ({
    page,
  }) => {
    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').toLowerCase();
      if (q === 'fail') {
        await new Promise((r) => setTimeout(r, 750));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Server Error' }),
        });
        return;
      }
      await new Promise((r) => setTimeout(r, 40));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: MOCK_DB[q] ?? [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);

    await input.fill('fail');
    await page.waitForTimeout(120);
    await input.fill('vite');

    await expect(page.getByText('vite-bundler')).toBeVisible();
    await page.waitForTimeout(900);

    await expect(page.getByText('vite-bundler')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('shows empty results message when no packages match', async ({
    page,
  }) => {
    await page.route('**/api/search**', async (route) => {
      const url = new URL(route.request().url());
      const q = url.searchParams.get('q') || '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ query: q, items: [] }),
      });
    });

    await page.goto('/');
    const input = page.getByPlaceholder(/search packages/i);
    await input.fill('zzzznotfound');

    await expect(page.getByText(/no results/i)).toBeVisible();
  });
});
