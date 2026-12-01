/* E-PQ-04 (bp-5 §9.8; INV-204, INV-205, INV-206, C-29, C-44): telefono vuoto, la card «Telefono nuovo?» c'è anche
   senza chiave; «Ripristina dal sito» con un link dalla chiave sbagliata, poi con quello giusto; la chiave finisce nei
   segreti; i target si ricalcolano senza ricaricare; la seconda volta «niente di nuovo»; varianti 404 e offline.
   serviArchivio è sempre attivo, anche per i 404 (C-11). Dati solo sintetici. Si esegue per la prima volta in P12.
   I valori attesi (carico prima e dopo, giorno consigliato) vengono dal dominio: stanno in
   tests/privacy/oro/ripristino-e2e.json, che tests/privacy/condivisione/oro-ripristino.test.ts ricalcola sulla stessa
   fixture (qui il dominio non gira: il catalogo passa da import.meta.glob di Vite). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB } from '../aiuti/dati.ts';
import { S, seduta } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

interface Oro {
  ora: string; scheda: number; giorno: string; esercizio: string;
  sedute: { id: string; data: string; settimana: number; serie: [number, number][] }[];
  atteso: { kgPrima: number; kgDopo: number; giornoDopo: string; primoDelGiornoDopo: string };
}
const oro = JSON.parse(readFileSync(new URL('../../tests/privacy/oro/ripristino-e2e.json', import.meta.url), 'utf8')) as Oro;

const ORA = oro.ora;
const SBAGLIATA = 'ChiaveSbagliata2026abc';
const link = (k: string): string => 'https://esempio.test/barcellona-40/gym/trainer.html#k=' + k;

/** 3 sedute chiuse di hack squat in salita: dopo il ripristino la progressione cambia il carico mostrato. La stessa
 *  costruzione di sedute() in tests/privacy/condivisione/oro-ripristino.test.ts. */
function archivio(): object {
  const sedute = oro.sedute.map((x) => seduta({ id: x.id, data: x.data, settimana: x.settimana, giorno: oro.giorno, scheda: oro.scheda,
    esercizi: { [oro.esercizio]: x.serie.map(([kg, reps]) => S(kg, reps)) } }));
  return { formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-10T19:00:00.000Z', sessioni: sedute, luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }] };
}

async function apriVuoto(page: Page): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript((ks) => { for (const k of ks) localStorage.setItem(k, '1'); }, CHIAVI_TOUR);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.evaluate(() => { (window as unknown as { __senzaReload: boolean }).__senzaReload = true; });
}

async function storico(page: Page): Promise<void> {
  await page.locator('nav.tabs button[data-v=history]').click();
  // la vista ricorda la pagina aperta: prima di guardare quale è visibile, la tab dev'essere davvero quella attiva
  await expect(page.locator('#view-history')).toHaveClass(/\bon\b/);
  await apriPaginaStorico(page, 'dati');
}
/** Il numero sul bottone kg della prima serie dell'esercizio della fixture (§5.3), con la virgola italiana. */
async function kgMostrato(page: Page): Promise<number> {
  const t = await page.locator('article.ex[data-ex="' + oro.esercizio + '"] .serie[data-i="0"] button.val[data-a="num"][data-f="kg"]').innerText();
  return Number((/-?\d+(?:[.,]\d+)?/.exec(t)?.[0] ?? 'NaN').replace(',', '.'));
}
const allenamento = (page: Page) => page.locator('nav.tabs button[data-v=workout]').click();
const toast = (page: Page) => page.locator('#toasts');

async function incolla(page: Page, testo: string): Promise<void> {
  const foglio = page.locator('#sheetHost .sheet');
  await foglio.locator('[data-campo="chiave"]').fill(testo);
  await foglio.locator('[data-a="chiave-usa"]').click();
}

test('E-PQ-04: card «Telefono nuovo?», chiave sbagliata poi giusta, ricalcolo senza ricaricare, niente di nuovo', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await apriVuoto(page);
  expect(await kgMostrato(page)).toBe(oro.atteso.kgPrima);                // carico di partenza, nessuna storia

  await storico(page);
  const card = page.locator('[data-testid="telefono-nuovo"]');
  await expect(card).toContainText('Telefono nuovo? Ripristina dal sito con il link di Stefano');
  expect((await leggiIDB(page)).segreti).toBeNull();                       // C-29: anche senza chiave salvata

  await card.locator('[data-a="ripristina"]').click();
  await expect(page.locator('#sheetHost .sheet')).toContainText('Incolla il link che hai mandato a Stefano, o solo la chiave dopo #k=');
  await incolla(page, link(SBAGLIATA));
  await expect(page.locator('#sheetHost .sheet')).toContainText('Questa chiave non apre lo storico pubblicato. Usa il link più recente che hai mandato a Stefano.');
  await incolla(page, '  ' + link(CHIAVE_PROVA) + '\n');
  await expect(toast(page)).toContainText('Storico ripristinato dal sito: 3 sessioni ✔');
  await expect.poll(async () => ((await leggiIDB(page)).segreti as { chiaveTrainer?: string } | null)?.chiaveTrainer).toBe(CHIAVE_PROVA);
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: unknown[] }).sessioni.length).toBe(3);
  await expect(page.locator('[data-testid="telefono-nuovo"]')).toHaveCount(0);

  await allenamento(page);
  // INV-204 (r.3537): dopo il ripristino si passa al giorno consigliato (lo imposta P12 sull'evento del commit)
  await expect(page.locator('article.ex[data-ex="' + oro.atteso.primoDelGiornoDopo + '"]')).toHaveCount(1);
  // INV-206: il carico si ricalcola dalla cache svuotata, senza ricaricare la pagina; cambiare giorno non scrive
  await page.locator('#dayChips [data-a="giorno"][data-g="' + oro.giorno + '"]').click();
  await expect.poll(() => kgMostrato(page)).toBe(oro.atteso.kgDopo);
  expect(await page.evaluate(() => (window as unknown as { __senzaReload?: boolean }).__senzaReload)).toBe(true);

  await storico(page);
  await page.locator('#btnRestore').click();
  await expect(toast(page)).toContainText('Sul sito non c\'è niente in più di quello che hai già');
});

test('E-PQ-04, variante 404: «Nessuno storico pubblicato per ora.»', async ({ page, context }) => {
  await serviArchivio(context, { status: 404 });
  await apriVuoto(page);
  await storico(page);
  await page.locator('#btnRestore').click();
  await expect(toast(page)).toContainText('Nessuno storico pubblicato per ora.');
});

test('E-PQ-04, variante offline: «Non riesco a leggere lo storico dal sito: sei online?»', async ({ page, context }) => {
  await serviArchivio(context, 'offline');
  await apriVuoto(page);
  await storico(page);
  await page.locator('#btnRestore').click();
  await expect(toast(page)).toContainText('Non riesco a leggere lo storico dal sito: sei online?');
});

test('C-44: la pagina chiede storico.enc.json con ?t=', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await apriVuoto(page);
  await storico(page);
  const richiesta = page.waitForRequest(/\/storico\.enc\.json\?t=\d+$/);
  await page.locator('#btnRestore').click();
  await richiesta;
});
