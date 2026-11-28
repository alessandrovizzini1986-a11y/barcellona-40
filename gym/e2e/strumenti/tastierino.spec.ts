/* E2E del tastierino da sala (P09; contratto §3.11, bp-3 §7, §14.2 punti 1–5, 7–8; bp-5 E-PQ-06; INV-079, 086, 087,
   089, 239). Eseguiti da P12 sulla build reale (progetti iphone e pixel). Orologio installato prima di goto con lo
   scarto di Roma; dati solo sintetici; l'archivio è sempre intercettato (C-11). */
import { expect, test } from '@playwright/test';
import { leggiIDB } from '../aiuti/dati.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { ORA_S1, ORA_S2, apri, display, premi, riga, serieIDB, tocca, tocchiAlmeno44 } from './sala.ts';

test.describe('tastierino (bp-3 §7)', () => {
  test('E-PQ-06 manubri: 8 , 7 5 → Conferma → in IDB kg 8.75; display «8,75»; nessun input[type=number]', async ({ page }) => {
    await apri(page, ORA_S2);
    await expect(page.locator('input[type=number]')).toHaveCount(0);
    await tocca(page, 'distensioni-manubri', 0, 'kg');
    await premi(page, '8', 'virgola', '7', '5');
    await expect(display(page, 'kg')).toHaveText('8,75');
    await premi(page, '[data-a="conferma"]');
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);
    await expect(riga(page, 'distensioni-manubri', 0)).toHaveClass(/\bfatta\b/);
    await expect.poll(async () => (await serieIDB(page, 'distensioni-manubri', 0))?.kg).toBe(8.75);
    await expect(page.locator('input[type=number]')).toHaveCount(0);
  });

  test('E-PQ-06 pull up assistiti: Assistito, 3 7 , 5 → kg −37.5 e «A 37,5»; Zavorra, 2 , 5 → kg 2.5', async ({ page }) => {
    await apri(page, ORA_S1);
    await tocca(page, 'pull-up-ass', 0, 'kg');
    await premi(page, '[data-a="assistito"]', '3', '7', 'virgola', '5');
    await expect(display(page, 'kg')).toHaveText('A 37,5');
    await premi(page, '[data-a="conferma"]');
    await expect.poll(async () => (await serieIDB(page, 'pull-up-ass', 0))?.kg).toBe(-37.5);
    await page.locator('#focus-bar [data-a="fb-stop"]').click();
    await tocca(page, 'pull-up-ass', 1, 'kg');
    await premi(page, '[data-a="zavorra"]', '2', 'virgola', '5');
    await expect(display(page, 'kg')).toHaveText('+ 2,5');
    await premi(page, '[data-a="conferma"]');
    await expect.poll(async () => (await serieIDB(page, 'pull-up-ass', 1))?.kg).toBe(2.5);
    await expect(page.locator('input[type=number]')).toHaveCount(0);
  });

  test('flusso principale: valore → +2,5 → Conferma & Recupera → riga fatta, cassetto chiuso, recupero nella Focus Bar', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await expect(page.locator('#cassetto [data-a="conferma"]')).toHaveText('✓ Conferma & Recupera · 2\'–3\'');
    await premi(page, '[data-tasto="passo"][data-d="2.5"]');
    await premi(page, '[data-a="conferma"]');
    await expect(riga(page, 'hack-squat', 0)).toHaveClass(/\bfatta\b/);
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);
    await expect(page.locator('#focus-bar .fb--recupero')).toBeVisible();
    await expect(page.locator('#focus-bar [data-testid="fb-prossima"]')).toContainText('Hack squat · S2/4');
    await expect.poll(async () => (await serieIDB(page, 'hack-squat', 0))?.kg).toBe(12.5);
  });

  test('tastiera fisica: «22.5» scrive 22,5; Tab passa alle ripetizioni; Esc chiude e il valore resta (INV-086)', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 1, 'kg');
    await page.keyboard.type('22.5');
    await expect(display(page, 'kg')).toHaveText('22,5');
    await page.keyboard.press('Tab');
    await expect(display(page, 'reps')).toHaveClass(/\battivo\b/);
    await page.keyboard.type('7');
    await page.keyboard.press('Escape');
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);
    await expect.poll(async () => await serieIDB(page, 'hack-squat', 1)).toEqual({ kg: 22.5, reps: 7, fatta: false });
    // ricarica: il valore digitato c'è ancora, la serie non è spuntata
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await expect(riga(page, 'hack-squat', 1).locator('button.val[data-f="kg"]')).toContainText('22,5');
  });

  test('serie MAX senza ripetizioni: il cassetto resta sul campo reps col messaggio, toast warn verbatim (INV-089)', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 3, 'reps');
    await premi(page, '[data-a="conferma"]');
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await expect(display(page, 'reps')).toHaveClass(/\battivo\b/);
    await expect(page.locator('#cassetto [data-testid="cassetto-messaggio"]')).toHaveText('Serie MAX: scrivi quante ripetizioni hai fatto');
    await expect(page.locator('#toasts .toast.warn')).toContainText('Serie MAX: scrivi quante ripetizioni hai fatto');
    expect((await registroPiattaforma(page)).vibrazioni).toContainEqual([10, 40, 10]);
    await expect(riga(page, 'hack-squat', 3)).not.toHaveClass(/\bfatta\b/);
  });

  test('niente fantasmi: aprire e chiudere il cassetto senza tasti non crea sedute né cambia meta.rev', async ({ page }) => {
    await apri(page, ORA_S2);
    const prima = await leggiIDB(page);
    await tocca(page, 'hack-squat', 0, 'kg');
    await premi(page, 'avanti');
    await premi(page, '[data-a="chiudi-cassetto"]');
    await tocca(page, 'hack-squat', 1, 'reps');
    await page.keyboard.press('Escape');
    const dopo = await leggiIDB(page);
    expect((dopo.stato as { sessioni: unknown[] } | null)?.sessioni ?? []).toEqual((prima.stato as { sessioni: unknown[] } | null)?.sessioni ?? []);
    expect((dopo.meta as { rev: number } | null)?.rev).toBe((prima.meta as { rev: number } | null)?.rev);
  });

  test('tocchi: ogni bottone del cassetto almeno 44×44 (INV-239); la conferma resta visibile', async ({ page }) => {
    await apri(page, ORA_S2);
    await tocca(page, 'hack-squat', 0, 'kg');
    await tocchiAlmeno44(page.locator('#cassetto'));
    await expect(page.locator('#cassetto [data-a="conferma"]')).toBeInViewport();
    await expect(page.locator('#focus-bar')).toBeHidden();
  });
});
