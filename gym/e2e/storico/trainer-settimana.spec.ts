/* E2E di «Settimana per esercizio» nella vista trainer (settimana.ts): parte dall'ultima settimana, una riga per
   esercizio raggruppata per giorno con la nota di Ale, frecce fra le settimane col fuoco che resta, card leggibile a
   360 px senza scorrimento orizzontale, assente nella vista dell'atleta, axe pulito. Archivio cifrato servito con
   serviArchivio (C-11); dati sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta } from '../aiuti/fixture.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-10-23T18:00:00+02:00';

function archivio(): object {
  const a1 = seduta({ id: 'a1', data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2,
    esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)] } });
  const b1 = seduta({ id: 'b1', data: '2026-10-15', settimana: 1, giorno: 'B', scheda: 2,
    esercizi: { 'dip-assistiti': [S(-35, 8), S(-35, 8), S(-35, 8)] } });
  const a2 = { ...seduta({ id: 'a2', data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, rir: { 'leg-curl-mono': 1 },
    esercizi: { 'leg-curl-mono': [S(17.5, 12), S(20, 10), S(22.5, 8)] } }), note: 'Leg curl pesante, ginocchio ok' };
  return { formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-10-21T19:00:00.000Z', sessioni: [a1, b1, a2], luoghi: [] };
}

/** Apre la vista trainer e la pagina «Scheda e settimane» dello Storico; si parte da «Tutta la scheda», poi (se chiesto) si passa a «Settimana». */
async function apri(page: Page, modo: 'settimana' | 'scheda' = 'settimana'): Promise<void> {
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer/);
  await apriPaginaStorico(page, 'scheda');
  await expect(page.locator('[data-testid="settimana"].scheda-intera .swtab')).toBeVisible();
  if (modo === 'settimana') {
    await page.locator('[data-a="sett-modo"][data-v="settimana"]').click();
    await expect(page.locator('[data-a="sett-modo"][data-v="settimana"]')).toHaveAttribute('aria-pressed', 'true');
  }
}

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tourTrainer);
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.novitaTrainer);
});

test('ultima settimana, righe per esercizio con serie, RIR, 1RM, confronto, volume e la nota sotto il giorno', async ({ page }) => {
  await apri(page);
  const card = page.locator('[data-testid="settimana"]');
  await expect(card.locator('.swtit b')).toHaveText('Scheda 2 · settimana 2 di 6');
  const riga = card.locator('tr.swr[data-ex="leg-curl-mono"]');
  await expect(riga).toContainText('17.5×12 · 20×10 · 22.5×8');
  await expect(riga.locator('.rirbadge')).toHaveText('RIR 1');
  await expect(riga).toContainText('1RM ≈ 28,5 kg');
  await expect(riga.locator('.swc.su')).toContainText('+3,2 kg 1RM');
  await expect(riga).toContainText('vs 13/10');
  await expect(card.locator('.swnota')).toContainText('Leg curl pesante, ginocchio ok');
  await expect(card).toContainText('non fatto questa settimana');               // giorno B
  await expect(card.locator('[data-a="sett-succ"]')).toBeDisabled();
});

test('le frecce cambiano settimana sul posto e il fuoco resta sulle frecce', async ({ page }) => {
  await apri(page);
  const card = page.locator('[data-testid="settimana"]');
  await card.locator('[data-a="sett-prec"]').click();
  await expect(card.locator('.swtit b')).toHaveText('Scheda 2 · settimana 1 di 6');
  await expect(card.locator('tr.swr[data-ex="dip-assistiti"]')).toContainText('3× -35×8');
  await expect(card.locator('[data-a="sett-prec"]')).toBeDisabled();
  await expect(card.locator('[data-a="sett-succ"]')).toBeFocused();
  await card.locator('[data-a="sett-succ"]').click();
  await expect(card.locator('.swtit b')).toHaveText('Scheda 2 · settimana 2 di 6');
});

test('a 360 px una card per riga, niente scorrimento orizzontale, frecce da 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await apri(page);
  const card = page.locator('[data-testid="settimana"]');
  await expect(card.locator('thead')).toBeHidden();
  const largo = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(largo).toBeLessThanOrEqual(0);
  for (const a of ['sett-prec', 'sett-succ']) {
    const r = await card.locator('[data-a="' + a + '"]').boundingBox();
    expect(r && r.width >= 44 && r.height >= 44).toBe(true);
  }
});

test('axe pulito sulla tabella', async ({ page }) => {
  await apri(page);
  const r = await new AxeBuilder({ page }).include('[data-testid="settimana"]').analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});

test('«Tutta la scheda» (predefinita): le settimane affiancate per esercizio, andamento dalla prima all\'ultima', async ({ page }) => {
  await apri(page, 'scheda');
  const card = page.locator('[data-testid="settimana"]');
  await expect(card.locator('[data-a="sett-modo"][data-v="scheda"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.locator('.swtit b')).toHaveText('Scheda 2 · 6 settimane');
  await expect(card.locator('thead th')).toHaveText(['Esercizio', /^S1/, /^S2/, /^S3/, /^S4/, /^S5/, /^S6/, 'Andamento']);
  const riga = card.locator('tr.swr[data-ex="leg-curl-mono"]');
  await expect(riga.locator('td').nth(0)).toContainText('15×12 · 17.5×10 · 20×8');
  await expect(riga.locator('td').nth(1)).toContainText('17.5×12 · 20×10 · 22.5×8');
  await expect(riga.locator('td').nth(2)).toHaveText('—');                        // settimana 3 non fatta
  await expect(riga.locator('td').nth(6)).toContainText('+3,2 kg 1RM');
  await expect(riga.locator('td').nth(6)).toContainText('S1→S2');
  // la colonna dell'esercizio resta ferma quando la tabella scorre di lato (sul telefono)
  await card.locator('.swscroll').evaluate((el) => { el.scrollLeft = 400; });
  const nome = await riga.locator('th').boundingBox(), box = await card.boundingBox();
  expect(nome && box && Math.abs(nome.x - box.x) < 40).toBe(true);
  const largo = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(largo).toBeLessThanOrEqual(0);
  const r = await new AxeBuilder({ page }).include('[data-testid="settimana"]').analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
