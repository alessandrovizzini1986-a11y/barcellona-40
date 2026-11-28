/* E2E del calcolatore dischi (P09; contratto §3.11, C-38; bp-3 §10, §14.2 punto 12). Eseguiti da P12 sulla build
   reale. Orologio con lo scarto di Roma; dati solo sintetici; l'archivio è sempre intercettato (C-11). L'inventario
   iniziale è un'ipotesi (da verificare): 25 ×2, 20 ×4, 15 ×4, 10 ×4, 5 ×4, 2,5 ×4, 1,25 ×4, niente microdischi. */
import { expect, test } from '@playwright/test';
import type { Stato } from '../../src/types.ts';
import { leggiIDB } from '../aiuti/dati.ts';
import { ORA_S2, apri, display, premi, serieIDB, tocca, tocchiAlmeno44 } from './sala.ts';

const foglio = '#sheetHost .sheet.alto';

test.describe('dischi (bp-3 §10.5)', () => {
  test('Calcola: hack squat 22,5 → disegno con 20 e 2,5, «20 + 2,5 = 22,5 kg per lato»; il foglio non scrive', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, '2', '2', 'virgola', '5', 'dischi');
    const f = page.locator(foglio);
    await expect(f).toBeVisible();
    await expect(f.locator('h3')).toHaveText('Dischi · Hack squat');
    await expect(f.locator('[data-testid="dischi-testo"]')).toHaveText('20 + 2,5 = 22,5 kg per lato');
    await expect(f.locator('svg.bilanciere')).toHaveAttribute('aria-label', 'Per lato: 20 più 2,5 chili');
    await expect(f.locator('rect.disco')).toHaveCount(2);
    await tocchiAlmeno44(f);
    // sopra il cassetto: il tocco arriva al foglio
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await f.locator('[data-a="dischi-usa"]').click();
    await expect(page.locator(foglio)).toHaveCount(0);
    await expect(display(page, 'kg')).toHaveText('22,5');
  });

  test('non esatto: 22,75 non si fa; «Usa 23,75» aggiorna il display; Componi con due coppie da 20 e una da 1,25 → «= 41,25 kg per lato»', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, '2', '2', 'virgola', '7', '5', 'dischi');
    const f = page.locator(foglio);
    await expect(f.locator('.dischi-avviso')).toContainText('Con i tuoi dischi 22,75 non si fa.');
    await f.getByRole('button', { name: 'Usa 23,75' }).click();
    await expect(display(page, 'kg')).toHaveText('23,75');
    await premi(page, 'dischi');
    await f.locator('[data-a="dischi-modo"][data-v="componi"]').click();
    await expect(f.locator('[data-testid="dischi-testo"]')).toContainText('= 23,75 kg per lato');
    await f.locator('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]').click();
    await f.locator('[data-a="dischi-coppia"][data-kg="2.5"][data-d="-1"]').click();
    await expect(f.locator('[data-testid="dischi-testo"]')).toContainText('= 41,25 kg per lato');
    await f.locator('[data-a="dischi-usa"]').click();
    await expect(display(page, 'kg')).toHaveText('41,25');
    await premi(page, '[data-a="conferma"]');
    await expect.poll(async () => (await serieIDB(page, 'hack-squat', 0))?.kg).toBe(41.25);
  });

  test('inventario modificato: va in pref.dischi e sopravvive alla ricarica', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, 'dischi');
    const f = page.locator(foglio);
    await f.locator('[data-a="dischi-inventario"]').click();
    await expect(f.locator('.adpill')).toHaveText('da verificare');
    const piu = f.locator('[data-a="dischi-pezzi"][data-kg="0.25"][data-d="1"]');
    await piu.click();
    await piu.click();
    await f.locator('[data-a="dischi-verificato"]').click();
    await expect.poll(async () => ((await leggiIDB(page)).stato as Stato | null)?.pref.dischi?.inventario['0.25']).toBe(2);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, '2', '2', 'virgola', '7', '5', 'dischi');
    await expect(page.locator(foglio).locator('[data-testid="dischi-testo"]')).toHaveText('20 + 2,5 + 0,25 = 22,75 kg per lato');
    await page.locator(foglio).locator('[data-a="dischi-inventario"]').click();
    await expect(page.locator(foglio).locator('.adpill')).toHaveCount(0);
    expect(((await leggiIDB(page)).stato as Stato | null)?.pref.dischi?.verificato).toBe(true);
  });

  test('a foglio aperto il fuoco gira nel foglio: Tab, Shift+Tab e Invio non arrivano al cassetto coperto (bp-3 §7.8)', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, 'dischi');
    const f = page.locator(foglio);
    await expect(f).toBeVisible();
    for (const k of ['Tab', 'Shift+Tab', 'Shift+Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(k);
      expect(await page.evaluate(() => document.activeElement?.closest('.sheet.alto') != null), k).toBe(true);
    }
    // Shift+Tab dal primo bottone va all'ultimo («Inventario dischi»), non al «✓ Conferma» del cassetto sotto il foglio
    await f.locator('[data-a="dischi-attrezzo"]').first().focus();
    await page.keyboard.press('Shift+Tab');
    await expect(f.locator('[data-a="dischi-inventario"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(f.locator('[data-a="dischi-verificato"]')).toBeVisible();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    expect(await serieIDB(page, 'hack-squat', 0)).toBeNull();
    await page.keyboard.press('Escape');
    await expect(page.locator(foglio)).toHaveCount(0);
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await expect(page.locator('#cassetto [data-tasto="dischi"]')).toBeFocused();
  });

  test('🧮 solo per gli esercizi a dischi: i manubri non hanno il tasto', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'distensioni-manubri', 0, 'kg');
    await expect(page.locator('#cassetto [data-tasto="dischi"]')).toHaveCount(0);
    // il cassetto aperto copre metà schermo: la testata della card curl EZ, ancora chiusa, gli sta sotto e il clic di
    // apriCard non ci arriva (bp-3 §7.2: la pagina dietro si scorre, ma qui serve aprire un'altra card). Si chiude con ✕.
    await premi(page, '[data-a="chiudi-cassetto"]');
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);
    await tocca(page, 'curl-ez', 0, 'kg');
    await expect(page.locator('#cassetto [data-tasto="dischi"]')).toHaveCount(1);
  });
});
