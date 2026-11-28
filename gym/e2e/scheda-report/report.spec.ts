/* E2E del Report (P11; INV-174…185, D-25, §4.6). Eseguiti da P12 sulla build reale (progetti iphone e pixel).
   Orologio installato prima di goto, prima della Scheda 1, durante la Scheda 2 e dopo l'ultima scheda del catalogo
   (ultima-scheda.ts: regge una Scheda 3 aggiunta come solo dati, C-12); dati solo sintetici; l'archivio è sempre
   intercettato (C-11). La scheda compilata del report di una giornata è di P10: qui si controlla solo il suo titolo. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';
import { DOPO_ULTIMA, ULTIMA, dataBreve } from './ultima-scheda.ts';

// con lo scarto di Roma: il processo di Playwright può girare in UTC, il browser è in Europe/Rome («alle 18:00»)
const DURANTE = '2026-11-20T18:00:00+01:00';   // Scheda 2, settimana 6

/** Due sedute recenti della Scheda 2 (una con nota), una vecchia della Scheda 1 con una nota fuori dalle 8 settimane. */
function fixture(): object {
  return statoV3([
    { ...seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12), S(70, 10)] } }), note: 'Nota vecchia di prova' },
    { ...seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] } }), note: 'Nota recente di prova' },
    seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(22.5, 6), S(22.5, 6)] } }),
    seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-30, 8)] } }),
  ], { resoconti: { 2: 'Prima riga del resoconto.\nSeconda riga.' } });
}

async function apri(page: Page, ora: string, stato: object = fixture()): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ora) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaMirror(page, stato);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="report"]').click();
  await expect(page.locator('#view-report #reportBody')).not.toBeEmpty();
}

const corpo = (page: Page) => page.locator('#reportBody');
const periodo = (page: Page) => page.locator('#repPeriod');

test.beforeEach(async ({ context }) => {
  await serviArchivio(context, { status: 404 });              // C-11: sempre, anche per il 404
});

test('selettore: 8 settimane di default, i periodi e i soli giorni allenati, dal più recente (INV-174)', async ({ page }) => {
  await apri(page, DURANTE);
  await expect(periodo(page)).toHaveValue('56');
  await expect(periodo(page).locator('optgroup[label="Periodo"] option'))
    .toHaveText(['Ultime 4 settimane', 'Ultime 8 settimane', 'Ultime 12 settimane', 'Tutto lo storico']);
  await expect(periodo(page).locator('optgroup[label="Singolo allenamento"] option'))
    .toHaveText(['gio 19 nov · B · 1 serie', 'mar 17 nov · A · 2 serie', 'mar 10 nov · A · 4 serie', 'mar 1 set · A · 2 serie']);
  await expect(page.locator('#printhead')).toBeHidden();         // solo in stampa (INV-175)
  await expect(page.locator('#printPeriod')).toHaveText('Periodo: ultime 8 settimane · generato il 20/11/26 alle 18:00');
});

test('report di periodo: blocchi nell\'ordine, grafici dopo il resto, note del solo periodo (INV-176…183, D-25)', async ({ page }) => {
  await apri(page, DURANTE);
  const titoli = corpo(page).locator('h2.sec');
  await expect(titoli.first()).toHaveText('Target vs eseguito · settimana per settimana');
  await expect(titoli.nth(1)).toHaveText('Volume per gruppo muscolare');
  await expect(corpo(page).locator('tr', { hasText: 'Hack squat' }).first().locator('td').nth(3)).toContainText('20+20×9');
  await expect(corpo(page).locator('tr', { hasText: 'Hack squat' }).first().locator('td b')).toHaveText('20+20×9');   // MAX
  await page.clock.runFor(100);
  await expect(page.locator('#rep-ch-hack-squat svg.chart')).toBeVisible();
  await expect(corpo(page)).toContainText('Nota recente di prova');
  await expect(corpo(page)).not.toContainText('Nota vecchia di prova');   // INV-182: fuori dalle 8 settimane
  await expect(corpo(page).locator('h2.sec', { hasText: 'Resoconto di Alessandro · Scheda 2' })).toBeVisible();
  await expect(corpo(page).locator('p[style*="pre-wrap"]')).toHaveText('Prima riga del resoconto.\nSeconda riga.');

  await periodo(page).selectOption('0');
  await expect(page.locator('#printPeriod')).toHaveText('Periodo: tutto lo storico · generato il 20/11/26 alle 18:00');
  await expect(corpo(page)).toContainText('Nota vecchia di prova');
  await expect(corpo(page).locator('h3', { hasText: 'Scheda 1' })).toBeVisible();   // più schede: titolo per scheda
});

test('periodo senza esercizi: «Nessuna sessione nel periodo scelto.» (INV-176)', async ({ page }) => {
  await apri(page, DURANTE, statoV3([seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } })]));
  await expect(corpo(page)).toHaveText('🧾Nessuna sessione nel periodo scelto.');
  await periodo(page).selectOption('0');
  await expect(corpo(page).locator('h2.sec', { hasText: 'Leg press' })).toBeVisible();
});

test('report di una giornata: riepilogo e una scheda compilata per seduta (INV-184)', async ({ page }) => {
  await apri(page, DURANTE);
  await periodo(page).selectOption('d:2026-11-10');
  await expect(page.locator('#printPeriod')).toHaveText('Allenamento di martedì 10 novembre 2026 · generato il 20/11/26 alle 18:00');
  await expect(corpo(page).locator('h2.sec').first()).toHaveText('Martedì 10 novembre 2026');
  await expect(corpo(page).locator('.kpi').first()).toContainText('4serie');
  await expect(corpo(page).locator('.kpi').first()).toContainText('100%a target (4/4)');
  await expect(corpo(page).locator('h2.sec', { hasText: 'Giorno A · scheda compilata' })).toBeVisible();
  // la scelta resta al ritorno sulla tab
  await page.locator('nav.tabs button[data-v="history"]').click();
  await page.locator('nav.tabs button[data-v="report"]').click();
  await expect(periodo(page)).toHaveValue('d:2026-11-10');
});

test('«🖨️ Salva PDF»: ridisegna e chiama window.print dopo 80 ms (INV-185)', async ({ page }) => {
  await apri(page, DURANTE);
  // dopo install il tempo scorre da solo: lo si ferma, così gli 80 ms passano solo con runFor
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await expect(page.locator('#btnPrint')).toHaveText('🖨️ Salva PDF');
  await expect(page.locator('#view-report .noprint')).toContainText('Su Android: «Salva PDF» → destinazione «Salva come PDF», poi condividilo su WhatsApp col trainer.');
  await page.locator('#btnPrint').click();
  expect((await registroPiattaforma(page)).stampe).toBe(0);
  await page.clock.runFor(80);
  expect((await registroPiattaforma(page)).stampe).toBe(1);
  await expect(page.locator('#rep-ch-hack-squat svg.chart')).toBeVisible();
});

for (const [nome, ora, attesa] of [
  ['prima della Scheda 1', '2026-08-20T18:00:00+02:00', 'Scheda 1 · '],
  ['durante la Scheda 2', '2026-11-03T18:00:00+01:00', 'Scheda 2 · Primo approccio pull up · 12/10/26–22/11/26 · settimana 4/6'],
  ['dopo l\'ultima scheda', DOPO_ULTIMA, ULTIMA.nome + ' · ' + ULTIMA.obiettivo + ' · ' + dataBreve(ULTIMA.inizio) + '–' +
    dataBreve(ULTIMA.fine) + ' · settimana ' + String(ULTIMA.settimane) + '/' + String(ULTIMA.settimane)],
] as const) {
  test('riga della scheda nella testata di stampa, ' + nome + ' (INV-175)', async ({ page }) => {
    await apri(page, ora);
    await expect(page.locator('#printScheda')).toContainText(attesa);
  });
}
