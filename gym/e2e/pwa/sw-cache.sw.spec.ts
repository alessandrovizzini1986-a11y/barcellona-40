/* E2E delle cache del service worker (bp-2 §15.2 E-SW-03, 04, 05; INV-244, INV-246, C-44, bp-2 §2.11).
   Progetto «sw». Server proprio sulla porta 4176; archivio sempre intercettato con serviArchivio (C-11). */
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, chiaviCache } from '../aiuti/dati.ts';

const PORTA = 4176;
const BASE = (process.env.BASE_PATH ?? '/barcellona-40/').replace(/\/?$/, '/');
const ORIGINE = `http://localhost:${PORTA}`;
const GYM = `${ORIGINE}${BASE}gym/`;
const SERVER = fileURLToPath(new URL('./server-commutabile.mjs', import.meta.url));
const DIST = fileURLToPath(new URL('../../../dist/gym', import.meta.url));

let server: ChildProcess | null = null;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  const p = spawn(process.execPath, [SERVER, '--porta', String(PORTA), '--base', BASE, '--dist', DIST], { stdio: ['ignore', 'pipe', 'inherit'] });
  server = p;
  await new Promise<void>((ok, ko) => {
    p.stdout?.on('data', (b: Buffer) => { if (b.toString().includes('pronto')) ok(); });
    p.on('exit', (c) => { ko(new Error('server-commutabile uscito con ' + String(c))); });
  });
});
test.afterAll(() => { server?.kill('SIGTERM'); });
test.beforeEach(async ({ context }) => {
  await fetch(ORIGINE + '/__ih/azzera');
  await serviArchivio(context, { status: 404 });
  await context.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
});

async function controllata(page: Page, url = GYM): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}
const chiaviDati = (page: Page): Promise<string[]> => page.evaluate(async () =>
  (await (await caches.open('ironhorse-dati')).keys()).map((r) => r.url));

test('E-SW-03 / C-44: ?nc=1 e ?t=2 → una sola voce senza query in ironhorse-dati; con 404 nessuna copia', async ({ page, context }) => {
  await controllata(page);
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T18:00:00Z', sessioni: [], luoghi: [] }));
  const stati = await page.evaluate(async () => [
    (await fetch('storico.enc.json?nc=1')).status, (await fetch('storico.enc.json?t=1764000000000')).status,
  ]);
  expect(stati).toEqual([200, 200]);
  expect(await chiaviDati(page)).toEqual([GYM + 'storico.enc.json']);
  await serviArchivio(context, { status: 404 });
  expect(await page.evaluate(async () => (await fetch('storico.enc.json?t=3')).status)).toBe(404);
  expect(await chiaviDati(page)).toEqual([]);
});

test('offline con una copia salvata → la copia, con X-IH-Origine: cache', async ({ page, context }) => {
  await controllata(page);
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T18:00:00Z', sessioni: [], luoghi: [] }));
  await page.evaluate(async () => { await fetch('storico.enc.json?t=1'); });
  await serviArchivio(context, 'offline');
  const r = await page.evaluate(async () => {
    const x = await fetch('storico.enc.json?t=2');
    return { status: x.status, origine: x.headers.get('X-IH-Origine') };
  });
  expect(r).toEqual({ status: 200, origine: 'cache' });
});

test('fuori dalla base (la cartella ironhorse accanto a gym/): versione.json va in rete a ogni lettura, la pagina di download non è la shell', async ({ page, context }) => {
  let letture = 0;
  await context.route(ORIGINE + BASE + 'ironhorse/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/versione.json')) {
      letture++;                                                     // ogni lettura riceve un codice diverso: una copia si riconoscerebbe
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ codice: letture, nome: '3.0.0', url: 'ironhorse.apk', note: '' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Scarica</title><h1 id="scarica">Scarica IronHorse</h1>' });
    }
  });
  await controllata(page);
  // come la legge l'app (app/versione-app.ts): accanto a gym/, senza cache
  const lette = await page.evaluate(async () => {
    const out: { url: string; codice: unknown; origine: string | null }[] = [];
    for (let i = 0; i < 2; i++) {
      const r = await fetch(new URL('../ironhorse/versione.json', new URL('.', location.href)), { cache: 'no-store' });
      out.push({ url: r.url, codice: (await r.json() as { codice: unknown }).codice, origine: r.headers.get('X-IH-Origine') });
    }
    return out;
  });
  const indirizzo = ORIGINE + BASE + 'ironhorse/versione.json';
  expect(lette).toEqual([{ url: indirizzo, codice: 1, origine: null }, { url: indirizzo, codice: 2, origine: null }]);
  expect(letture).toBe(2);
  expect((await chiaviCache(page)).filter((k) => k.includes(BASE + 'ironhorse/'))).toEqual([]);

  // chi apre il link con il service worker di IronHorse già installato vede la pagina di download, non l'app
  await page.goto(ORIGINE + BASE + 'ironhorse/');
  await expect(page.locator('#scarica')).toHaveText('Scarica IronHorse');
  await expect(page.locator('#view-workout')).toHaveCount(0);
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
});

test('E-SW-04 / bp-2 §2.11: index.html?trainer#k=… → nessuna chiave di cache contiene # o k=', async ({ page }) => {
  await controllata(page, GYM + 'index.html?trainer#k=' + CHIAVE_PROVA);
  await page.reload();
  const chiavi = await chiaviCache(page);
  expect(chiavi.length).toBeGreaterThan(0);
  for (const k of chiavi) {
    expect(k).not.toContain('#');
    expect(k).not.toContain('k=');
    expect(k).not.toContain(CHIAVE_PROVA);
  }
});

test('E-SW-05 / INV-244: all\'attivazione sparisce gym-v34, restano londra-x e soldi-v6', async ({ page }) => {
  await page.goto(GYM + 'manifest.json');                // stessa origine, nessun SW ancora registrato
  await page.evaluate(async () => {
    for (const n of ['londra-x', 'soldi-v6', 'gym-v34']) await (await caches.open(n)).put('/prova-' + n, new Response(n));
  });
  await controllata(page);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('gym-v34');
  const nomi = await page.evaluate(() => caches.keys());
  expect(nomi).toEqual(expect.arrayContaining(['londra-x', 'soldi-v6']));
  expect(nomi.some((n) => n.startsWith('ironhorse-precache-'))).toBe(true);
});
