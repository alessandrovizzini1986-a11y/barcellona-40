/* E2E della Focus Bar (P09; contratto §3.11, §5.3; bp-3 §8, §14.2 punti 2 e 9; bp-2 §9; D-10, C-14, C-16). Eseguiti da
   P12 sulla build reale. Orologio con lo scarto di Roma; dati solo sintetici; l'archivio è sempre intercettato (C-11). */
import { expect, test } from '@playwright/test';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { ORA_S2, apri, apriCard, card, tocca, tocchiAlmeno44 } from './sala.ts';

const barra = '#focus-bar';

test.describe('Focus Bar (bp-3 §8)', () => {
  test('spunta → recupero con titolo, 2:30 e prossima serie; −15 / +15 al posto di «+30s»; ✕ → seduta', async ({ page }) => {
    await apri(page, ORA_S2);
    await apriCard(page, 'hack-squat');
    await card(page, 'hack-squat').locator('.serie[data-i="0"] [data-a="ck"]').click();
    const fb = page.locator(barra);
    await expect(fb.locator('.fb--recupero')).toBeVisible();
    await expect(fb.locator('[data-testid="fb-titolo"]')).toHaveText('Recupero · Hack squat');
    await expect(fb.locator('[data-testid="fb-tempo"]')).toHaveText('2:30');
    await expect(fb.locator('[data-testid="fb-prossima"]')).toContainText('Prossima: Hack squat · S2/4');
    await expect(fb).not.toContainText('+30');
    await fb.locator('[data-a="fb-meno15"]').click();
    await expect(fb.locator('[data-testid="fb-tempo"]')).toHaveText('2:15');
    await fb.locator('[data-a="fb-piu15"]').click();
    await expect(fb.locator('[data-testid="fb-tempo"]')).toHaveText('2:30');
    await tocchiAlmeno44(fb);
    await fb.locator('[data-a="fb-stop"]').click();
    await expect(fb.locator('.fb--seduta')).toBeVisible();
    await expect(fb.locator('[data-testid="fb-titolo"]')).toContainText('In corso · 0′ · 1/');
  });

  test('scadenza: «VAI!» e vibrazione di recupero, dopo 10 s si torna alla seduta', async ({ page }) => {
    await apri(page, ORA_S2);
    await apriCard(page, 'hack-squat');
    await card(page, 'hack-squat').locator('.serie[data-i="0"] [data-a="ck"]').click();
    await page.clock.runFor(150_000);
    const fb = page.locator(barra);
    await expect(fb.locator('.fb--scaduto [data-testid="fb-tempo"]')).toHaveText('VAI!');
    await expect(fb.locator('.fb-sotto')).toHaveText('recupero finito');
    expect((await registroPiattaforma(page)).vibrazioni).toContainEqual([220, 110, 220]);
    await page.clock.runFor(10_500);
    await expect(fb.locator('.fb--scaduto')).toHaveCount(0);
    await expect(fb.locator('.fb--seduta')).toBeVisible();
  });

  test('persistente: con la seduta in corso è visibile su Storico; il tocco porta ad Allenamento col cassetto sulla prossima serie', async ({ page }) => {
    await apri(page, ORA_S2);
    await apriCard(page, 'hack-squat');
    await card(page, 'hack-squat').locator('.serie[data-i="0"] [data-a="ck"]').click();
    await page.locator(barra + ' [data-a="fb-stop"]').click();
    await page.locator('nav.tabs button[data-v="history"]').click();
    await expect(page.locator('#view-history')).toBeVisible();
    await expect(page.locator(barra + ' .fb--seduta')).toBeVisible();
    await page.locator(barra + ' [data-a="fb-vai"]').click();
    await expect(page.locator('#view-workout')).toBeVisible();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await expect(page.locator('#cassetto-titolo')).toHaveText('Hack squat · serie 2/4');
  });

  test('col cassetto aperto la barra sparisce (il conto va nella testata del cassetto), poi torna', async ({ page }) => {
    await apri(page, ORA_S2);
    await apriCard(page, 'hack-squat');
    await card(page, 'hack-squat').locator('.serie[data-i="0"] [data-a="ck"]').click();
    await expect(page.locator(barra + ' .fb--recupero')).toBeVisible();
    await tocca(page, 'hack-squat', 1, 'kg');
    await expect(page.locator(barra)).toBeHidden();
    await expect(page.locator('#cassetto [data-testid="cassetto-timer"]')).toHaveText(/^⏱ 2:\d\d$/);
    await page.keyboard.press('Escape');
    await expect(page.locator(barra + ' .fb--recupero')).toBeVisible();
  });

  test('senza una seduta in corso la barra non c\'è', async ({ page }) => {
    await apri(page, ORA_S2);
    await expect(page.locator(barra)).toBeHidden();
    await page.locator('nav.tabs button[data-v="report"]').click();
    await expect(page.locator(barra)).toBeHidden();
  });
});
