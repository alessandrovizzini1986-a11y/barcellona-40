/* E2E del service worker: prima visita, offline, redirect (bp-2 §15.2 E-SW-01, 02, 06; INV-242, 243, 245; C-23).
   Progetto «sw» (service worker attivo). Server proprio (server-commutabile.mjs, porta 4175): l'archivio non viene
   mai dal disco e in più è sempre intercettato con serviArchivio (C-11). */
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVI_TOUR } from '../aiuti/dati.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';

const PORTA = 4175;
const BASE = (process.env.BASE_PATH ?? '/barcellona-40/').replace(/\/?$/, '/');
const ORIGINE = `http://localhost:${PORTA}`;
const GYM = `${ORIGINE}${BASE}gym/`;
const SERVER = fileURLToPath(new URL('./server-commutabile.mjs', import.meta.url));
const DIST = fileURLToPath(new URL('../../../dist/gym', import.meta.url));
interface StatoServer { variante: string; versioni: Record<string, { versione: string; precache: string[] }>; precache: string[] }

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

const statoServer = async (): Promise<StatoServer> => (await (await fetch(ORIGINE + '/__ih/stato')).json()) as StatoServer;
async function controllata(page: Page, url = GYM): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('E-SW-01: prima visita → controller presente e precache completo nella cache della versione', async ({ page }) => {
  await controllata(page);
  const s = await statoServer();
  const versione = s.versioni.A?.versione ?? '';
  const { nomi, chiavi } = await page.evaluate(async (nome) => {
    const c = await caches.open(nome);
    return { nomi: await caches.keys(), chiavi: (await c.keys()).map((r) => r.url) };
  }, 'ironhorse-precache-' + versione);
  expect(nomi).toContain('ironhorse-precache-' + versione);
  expect(chiavi.map((u) => u.slice(GYM.length)).sort()).toEqual([...s.precache].sort());
  expect(s.precache).not.toContain('sw.js');
  expect(s.precache.some((p) => p.startsWith('og-'))).toBe(false);
});

test('E-SW-02: offline → l\'app si apre e funziona (spunta, timer); trainer.html si apre offline', async ({ page, context }) => {
  await controllata(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#workoutList')).toBeVisible();
  await page.locator('article.ex[data-ex] .serie[data-i="0"] [data-a="ck"]').first().click();
  await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toBeVisible();
  await page.goto(GYM + 'trainer.html#k=ProvaIronHorse2026xyzQ');
  await page.waitForURL(/index\.html\?trainer#k=ProvaIronHorse2026xyzQ$/);
  await expect(page.locator('body')).toHaveClass(/trainer/);
});

test('C-23: con la copia in cache la navigazione non aspetta la rete', async ({ page, context }) => {
  await controllata(page);
  await context.route(GYM + '**', async (r) => {
    if (r.request().isNavigationRequest()) await new Promise((ok) => { setTimeout(ok, 10_000); });
    await r.fallback();
  });
  const t0 = Date.now();
  await page.reload();
  await expect(page.locator('#workoutList')).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(5000);
});

test('E-SW-06: navigazione rediretta (302) online e poi offline → la shell, senza errori di redirect', async ({ page, context }) => {
  await controllata(page);
  await page.goto(GYM + 'vai');
  await expect(page.locator('#workoutList')).toBeVisible();
  await context.setOffline(true);
  await page.goto(GYM + 'vai');
  await expect(page.locator('#workoutList')).toBeVisible();
});

test('INV-242: sw.js registrato con lo stesso URL e scope della 1.0', async ({ page }) => {
  await controllata(page);
  const r = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return { scope: reg?.scope ?? '', script: reg?.active?.scriptURL ?? '' };
  });
  expect(r).toEqual({ scope: GYM, script: GYM + 'sw.js' });
});
