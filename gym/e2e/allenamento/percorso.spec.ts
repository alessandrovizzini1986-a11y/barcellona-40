/* E2E del «Percorso di oggi» (22/12): il cavallo aspetta fuori schermo e corre quando il percorso torna visibile, il dito
   sceglie una serie, «Vai» porta la card sotto la testata, ferma con «riduci movimento», accessibile. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { apri, apriCard, card, tocchiAlmeno44 } from '../strumenti/sala.ts';

const ORA = '2026-12-22T19:30:00+01:00';

test('cavallo, dito, «Vai» e accessibilità', async ({ page }) => {
  await apri(page, ORA);
  await page.locator('#dayChips button[data-g="B"]').click();
  const p = page.locator('[data-testid="percorso"]');
  await expect(p.locator('[data-testid="percorso-arrivo"]')).toHaveText(/🏁 \d\d:\d\d/);
  await expect(p.locator('.pz-dove')).toContainText('serie 1 di 5');
  await expect(async () => { await p.scrollIntoViewIfNeeded({ timeout: 1000 }); }).toPass();             // può ridisegnarsi intanto
  await tocchiAlmeno44(p);
  expect((await new AxeBuilder({ page }).include('[data-testid="percorso"]').analyze()).violations).toEqual([]);

  const ex = 'stacchi-rumeni-bilanciere', sinistra = () => p.locator('.pz-cavallo').evaluate((e) => parseFloat((e as HTMLElement).style.left));
  const prima = await sinistra();
  await apriCard(page, ex);
  await card(page, ex).locator('.serie .ck').nth(1).scrollIntoViewIfNeeded();
  await card(page, ex).locator('.serie .ck').first().click();
  await expect(p.locator('clipPath rect')).toHaveCount(1);
  await expect(p.locator('.pz-dove')).toContainText('adesso · serie 2 di 5');
  await expect(async () => { await p.scrollIntoViewIfNeeded({ timeout: 1000 }); }).toPass();             // può ridisegnarsi intanto
  await expect(p.locator('.pz-cavallo')).not.toHaveClass(/corre/);            // la corsa finisce da sola
  expect(await sinistra()).toBeGreaterThan(prima);

  const z = (await p.locator('.pz-zona').boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await page.mouse.click(z.x + z.width * 0.93, z.y + z.height / 2);
  await expect(p.locator('.pz-dove b')).toHaveText('Side plank statico');
  await p.locator('[data-a="percorso-vai"]').click();
  await page.clock.runFor(2000);
  await expect(card(page, 'side-plank')).not.toHaveClass(/chiuso/);
  await expect.poll(async () => {
    const t = await page.locator('#testata').boundingBox(), c = await card(page, 'side-plank').boundingBox();
    return t && c ? c.y - (t.y + t.height) : -1;
  }).toBeGreaterThanOrEqual(0);
  await expect(card(page, 'side-plank').locator('h3')).toBeInViewport();
});

test('«riduci movimento»: il cavallo si sposta senza correre', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await apri(page, ORA);
  await page.locator('#dayChips button[data-g="B"]').click();
  await apriCard(page, 'stacchi-rumeni-bilanciere');
  await card(page, 'stacchi-rumeni-bilanciere').locator('.serie .ck').first().click();
  await expect(async () => { await page.locator('[data-testid="percorso"]').scrollIntoViewIfNeeded({ timeout: 1000 }); }).toPass();   // può ridisegnarsi intanto
  await expect(page.locator('.pz-cavallo')).toHaveCount(1);
  expect(await page.locator('.pz-cavallo').evaluate((e) => e.getAnimations().length)).toBe(0);
});
