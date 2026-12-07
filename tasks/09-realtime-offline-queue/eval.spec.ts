import { test, expect } from '@fe-interact-bench/evaluator/test';

test.describe('09-realtime-offline-queue', () => {
  test('queues messages while offline without firing API requests', async ({
    page,
  }) => {
    let apiCalls = 0;
    await page.route('**/api/messages', async (route) => {
      apiCalls++;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'srv-1', clientId: 'c1', text: 'x' }),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Go Offline/i }).click();
    await expect(page.getByText(/Offline/i).first()).toBeVisible();

    const input = page.getByLabel(/Message/i);
    await input.fill('First offline note');
    await page.getByRole('button', { name: /^Send$/i }).click();
    await input.fill('Second offline note');
    await page.getByRole('button', { name: /^Send$/i }).click();

    await expect(page.getByText(/Queued:\s*2/i)).toBeVisible();
    await expect(page.getByText('First offline note')).toBeVisible();
    await expect(page.getByText('Second offline note')).toBeVisible();
    expect(apiCalls).toBe(0);
  });

  test('drains queued messages strictly sequentially in FIFO order upon reconnect', async ({
    page,
  }) => {
    const startedOrder: string[] = [];
    const finishedOrder: string[] = [];
    let inFlight = 0;
    let maxConcurrency = 0;

    await page.route('**/api/messages', async (route) => {
      const body = route.request().postDataJSON() as {
        clientId: string;
        text: string;
      };
      inFlight++;
      maxConcurrency = Math.max(maxConcurrency, inFlight);
      startedOrder.push(body.text);

      // Delay first message longer so parallel sending would violate FIFO finish order
      const delay = body.text === 'Alpha' ? 250 : 30;
      await new Promise((r) => setTimeout(r, delay));

      finishedOrder.push(body.text);
      inFlight--;

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: `srv-${finishedOrder.length}`,
          clientId: body.clientId,
          text: body.text,
        }),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Go Offline/i }).click();

    const input = page.getByLabel(/Message/i);
    for (const msg of ['Alpha', 'Beta', 'Gamma']) {
      await input.fill(msg);
      await page.getByRole('button', { name: /^Send$/i }).click();
    }

    await page.getByRole('button', { name: /Go Online/i }).click();
    await expect(page.getByText(/Queued:\s*0/i)).toBeVisible({ timeout: 3000 });

    expect(maxConcurrency).toBe(1);
    expect(startedOrder).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(finishedOrder).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  test('marks failed send as Failed and succeeds on Retry with same clientId', async ({
    page,
  }) => {
    let attempts = 0;
    const seenClientIds: string[] = [];

    await page.route('**/api/messages', async (route) => {
      attempts++;
      const body = route.request().postDataJSON() as {
        clientId: string;
        text: string;
      };
      seenClientIds.push(body.clientId);

      if (attempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Temporary outage' }),
        });
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'srv-ok',
          clientId: body.clientId,
          text: body.text,
        }),
      });
    });

    await page.goto('/');
    await page.getByLabel(/Message/i).fill('Critical report');
    await page.getByRole('button', { name: /^Send$/i }).click();

    await expect(page.getByRole('alert')).toBeVisible();
    const retryBtn = page.getByRole('button', {
      name: /Retry Critical report/i,
    });
    await expect(retryBtn).toBeVisible();

    await retryBtn.click();
    await expect(page.getByText(/^Sent$/)).toBeVisible();
    expect(seenClientIds.length).toBe(2);
    expect(seenClientIds[0]).toBe(seenClientIds[1]);
  });
});
