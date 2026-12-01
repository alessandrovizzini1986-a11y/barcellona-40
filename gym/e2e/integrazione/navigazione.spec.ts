/* Navigazione e spazio utile (audit del 01/12): ogni tab ricorda dov'era rimasta e la tab già aperta porta in cima; col
   tastierino aperto la testata si ritira e la riga in modifica resta visibile anche a 360×640. Dati sintetici. */
import { expect, test } from '@playwright/test';
import { apri, apriCard, card, riga } from '../strumenti/sala.ts';

const ORA_S3 = '2026-12-01T18:00:00+01:00';

test('cambiando tab si torna dov\'eri; ritoccare la tab aperta porta in cima', async ({ page }) => {
  await apri(page, ORA_S3);
  await page.evaluate(() => { window.scrollTo(0, 1200); });
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(1200);
  await page.locator('nav.tabs button[data-v="plan"]').click();
  await expect(page.locator('#view-plan')).toHaveClass(/\bon\b/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.locator('nav.tabs button[data-v="workout"]').click();
  await expect(page.locator('#view-workout')).toHaveClass(/\bon\b/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(1200);
  await page.locator('nav.tabs button[data-v="workout"]').click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test.describe('a 360×640', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  test('col tastierino aperto la testata si ritira e la riga in modifica si vede tutta', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="A"]').click();
    await apriCard(page, 'vertical-leg-press');
    await riga(page, 'vertical-leg-press', 1).locator('button.val[data-a="num"][data-f="kg"]').click();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await expect.poll(async () => (await page.locator('#testata').boundingBox())?.y ?? 0).toBeLessThan(-50);
    const r = await riga(page, 'vertical-leg-press', 1).boundingBox(), c = await page.locator('#cassetto').boundingBox();
    expect(r && c && r.y >= 0 && r.y + r.height <= c.y).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);
    await expect.poll(async () => (await page.locator('#testata').boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
    await expect(card(page, 'vertical-leg-press')).toBeVisible();
  });
});
