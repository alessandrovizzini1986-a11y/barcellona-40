/* E-PQ-08 (bp-5 §9.8; INV-008, INV-010, INV-188…192, INV-194, C-33): vista trainer da trainer.html#k=… con la busta
   servita. Nessun database, localStorage vuoto (D-T3: dopo la chiusura dello Spotlight Tour SOLO tour_trainer_v2_done
   e tour_trainer_novita_hub_done = '1'), sedute aperte, banner con la data, Report da &v=report, chiave errata, chiave mancante, hashchange verso la
   chiave giusta SENZA ricaricare, titolo «Allenamenti di Ale» dopo 31 s.
   serviArchivio sempre attivo (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { databasi } from '../aiuti/dati.ts';
import { S, seduta } from '../aiuti/fixture.ts';

const ORA = '2026-11-20T18:00:00';
const ALTRA = 'ChiaveSbagliata2026abc';

function archivio(): object {
  return {
    formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z',
    sessioni: [
      seduta({ id: '2026-11-03-t1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
      seduta({ id: '2026-11-05-t2', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
    ],
    luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }],
  };
}

async function apri(page: Page, frammento: string): Promise<void> {
  await page.goto('trainer.html' + frammento);
  await page.waitForURL(/index\.html\?trainer/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio !== undefined);
}

/** D-T3: niente in locale finché il tour (partito da solo) è aperto; chiuso con Esc, SOLO le sue due chiavi a '1', IDB vuoto. */
async function soloLaChiaveDelTour(page: Page): Promise<void> {
  await expect(page.locator('#tutHost .tut.pronto')).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#tutHost .tut')).toHaveCount(0);
  expect(await page.evaluate(() => Object.entries(localStorage).sort((a, b) => a[0].localeCompare(b[0]))))
    .toEqual([['tour_trainer_novita_hub_done', '1'], ['tour_trainer_v2_done', '1']]);
  expect(await databasi(page)).toEqual([]);
}

const errore = (page: Page) => page.locator('[data-testid="errore-trainer"]');
const banner = (page: Page) => page.locator('[data-testid="banner-trainer"]');

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await page.clock.install({ time: new Date(ORA) });                   // prima di ogni goto, una volta sola
});

test('E-PQ-08: trainer.html#k= → index.html?trainer#k=, sedute (tendine chiuse), banner, niente IDB né localStorage', async ({ page }) => {
  await apri(page, '#k=' + CHIAVE_PROVA);
  expect(page.url()).toMatch(new RegExp('index\\.html\\?trainer#k=' + CHIAVE_PROVA + '$'));
  await expect(page.locator('body')).toHaveClass(/trainer/);
  await expect(page).toHaveTitle('IronHorse · vista trainer');
  await expect(banner(page)).toContainText('Vista trainer · sola lettura');
  await expect(banner(page)).toContainText('aggiornato al 20 novembre 2026');
  await expect(page.locator('#sessList details.sess')).toHaveCount(2);
  // dal 01/12 le tendine partono chiuse anche in vista trainer (prima tutte aperte, INV-190): il corpo arriva al toggle
  await expect(page.locator('#sessList details.sess[open]')).toHaveCount(0);
  await expect(page.locator('#datiHost')).toBeEmpty();                               // sezione Dati non montata
  expect(await databasi(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await soloLaChiaveDelTour(page);
});

test('E-PQ-08: &v=report apre il Report', async ({ page }) => {
  await apri(page, '#k=' + CHIAVE_PROVA + '&v=report');
  expect(page.url()).toContain('index.html?trainer=report#k=' + CHIAVE_PROVA);
  await expect(page.locator('#view-report')).toHaveClass(/\bon\b/);
});

test('E-PQ-08: chiave sbagliata → testo di chiave errata; senza #k → «Manca la chiave…»; mai dati locali', async ({ page }) => {
  await apri(page, '#k=' + ALTRA);
  await expect(errore(page)).toContainText('Il link non apre lo storico: probabilmente Alessandro ha cambiato chiave. Chiedigli il link nuovo.');
  await expect(page.locator('#sessList details.sess')).toHaveCount(0);
  await apri(page, '');
  await expect(errore(page)).toContainText('Apri il link completo che ti ha mandato Alessandro (quello che finisce con #k=…).');
  expect(await databasi(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await soloLaChiaveDelTour(page);
});

test('E-PQ-08, C-33: hashchange verso la chiave giusta → contenuto, senza ricaricare la pagina', async ({ page }) => {
  await apri(page, '#k=' + ALTRA);
  await expect(errore(page)).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __stessaPagina: boolean }).__stessaPagina = true; });
  await page.evaluate((k) => { location.hash = 'k=' + k; }, CHIAVE_PROVA);
  await expect(page.locator('#sessList details.sess')).toHaveCount(2);
  await expect(errore(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __stessaPagina?: boolean }).__stessaPagina)).toBe(true);
});

test('E-PQ-08, INV-191: dopo 31 s il titolo resta «Allenamenti di Ale»', async ({ page }) => {
  await apri(page, '#k=' + CHIAVE_PROVA);
  await expect(page.locator('#hiText')).toHaveText('Allenamenti di Ale');
  await page.clock.runFor(31_000);
  await expect(page.locator('#hiText')).toHaveText('Allenamenti di Ale');
});

test('INV-188: la richiesta dell\'archivio porta ?t= e nessun ?nc=', async ({ page }) => {
  const r = page.waitForRequest(/\/storico\.enc\.json\?t=\d+$/);
  await apri(page, '#k=' + CHIAVE_PROVA);
  expect((await r).url()).not.toContain('nc=');
});
