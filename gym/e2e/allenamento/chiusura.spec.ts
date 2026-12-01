/* E2E della chiusura e dell'annullo (P08; INV-101, INV-102, INV-103, C-42). */
import { expect, test } from '@playwright/test';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { OGGI_S2, ORA_S2, apri, sedute, toast } from './aiuti.ts';

function conDueSerie(): object {
  const inizio = new Date('2026-11-16T17:15:00+01:00').getTime();
  return statoV3([{ ...seduta({ data: OGGI_S2, giorno: 'A', scheda: 2, settimana: 6, chiusa: false, inizio, id: OGGI_S2 + '-chiudi',
    esercizi: { 'hack-squat': [S(8, 6), S(8, 6), S(null, null, false), S(null, null, false)] } }), fine: null }]);
}

test.describe('chiusura della seduta (INV-101, INV-102)', () => {
  test('senza seduta: «Nessuna sessione aperta», nulla cambia', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#btnCloseSession').click();
    await expect(toast(page, 'Nessuna sessione aperta')).toBeVisible();
    expect(await sedute(page)).toEqual([]);
  });

  test('con due serie sotto target: chiusa con fine, festa del primo traguardo, toast finale; si resta sul giorno A', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: conDueSerie(), fermo: true });                // fine = ORA_S2 al millisecondo
    await page.locator('#btnCloseSession').click();
    await expect(toast(page, /^Sessione salvata · 2 serie · 45 min/)).toBeVisible();
    await expect(page.locator('.medal')).toContainText('ALLENAMENTO N° 1');
    const [s] = await sedute(page);
    expect(s?.chiusa).toBe(true);
    expect(s?.fine).toBe(new Date(ORA_S2).getTime());
    await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'A');
    await expect(page.locator('[data-testid="prossimo-meta"]')).toContainText('ultima volta: già fatto oggi');
    await expect(page.locator('[data-testid="hero-serie"]')).toHaveText('0/27');
  });
});

test.describe('annullo della seduta (INV-103)', () => {
  test('con serie segnate chiede conferma: «Annulla» non tocca nulla', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: conDueSerie() });
    page.once('dialog', (d) => {
      expect(d.message()).toBe('Butto via la sessione in corso (2 serie segnate)? Non finisce nello storico.');
      void d.dismiss();
    });
    await page.locator('#btnCancelSession').click();
    expect(await sedute(page)).toHaveLength(1);
  });

  test('confermato: la seduta sparisce, «Sessione annullata: niente è stato salvato»', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: conDueSerie() });
    page.once('dialog', (d) => { void d.accept(); });
    await page.locator('#btnCancelSession').click();
    await expect(toast(page, 'Sessione annullata: niente è stato salvato')).toBeVisible();
    expect(await sedute(page)).toEqual([]);
    await expect(page.locator('[data-testid="hero-serie"]')).toHaveText('0/27');
  });

  test('senza seduta: «Nessuna sessione da annullare»', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#btnCancelSession').click();
    await expect(toast(page, 'Nessuna sessione da annullare')).toBeVisible();
  });
});

test.describe('backup di fine seduta (richiesta del 01/12)', () => {
  test('chiusa la seduta compare «Seduta salvata»: «⬇ Scarica il backup» consegna il backup in chiaro, «Più tardi» chiude', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: conDueSerie(), fermo: true });
    await page.locator('#btnCloseSession').click();
    const foglio = page.locator('#sheetHost .sheet', { hasText: 'Seduta salvata' });
    await expect(foglio).toBeVisible();
    await expect(foglio).toContainText('caricalo nella chat con Claude');
    const [scarica] = await Promise.all([page.waitForEvent('download'), foglio.locator('[data-a="backup-fine"]').click()]);
    expect(scarica.suggestedFilename()).toMatch(/^ironhorse-backup-\d{4}-\d{2}-\d{2}\.json$/);
    await expect(toast(page, /Backup/)).toBeVisible();
    await expect(foglio).toHaveCount(0);
  });
});
