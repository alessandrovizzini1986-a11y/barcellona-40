/* E2E dell'aggiornamento del service worker (bp-2 §15.2 E-SW-07, 08, 09; INV-246, bp-2 §6.2, §14). Progetto «sw».
   Server commutabile sulla porta 4177: variante A (build), B (shell diversa), T (solo trainer.html), V1 (la 1.0). */
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVI_TOUR } from '../aiuti/dati.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';

const PORTA = 4177;
const BASE = (process.env.BASE_PATH ?? '/barcellona-40/').replace(/\/?$/, '/');
const ORIGINE = `http://localhost:${PORTA}`;
const GYM = `${ORIGINE}${BASE}gym/`;
const SERVER = fileURLToPath(new URL('./server-commutabile.mjs', import.meta.url));
const DIST = fileURLToPath(new URL('../../../dist/gym', import.meta.url));
interface StatoServer { variante: string; versioni: Record<string, { versione: string; precache: string[] }> }

let server: ChildProcess | null = null;
let versioni: StatoServer['versioni'] = {};
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  const p = spawn(process.execPath, [SERVER, '--porta', String(PORTA), '--base', BASE, '--dist', DIST], { stdio: ['ignore', 'pipe', 'inherit'] });
  server = p;
  await new Promise<void>((ok, ko) => {
    p.stdout?.on('data', (b: Buffer) => { if (b.toString().includes('pronto')) ok(); });
    p.on('exit', (c) => { ko(new Error('server-commutabile uscito con ' + String(c))); });
  });
  versioni = ((await (await fetch(ORIGINE + '/__ih/stato')).json()) as StatoServer).versioni;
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

const variante = async (v: 'A' | 'B' | 'T' | 'V1'): Promise<void> => { await fetch(ORIGINE + '/__ih/variante?v=' + v); };
async function controllata(page: Page): Promise<void> {
  await page.goto(GYM);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}
const aggiornaReg = (page: Page): Promise<void> => page.evaluate(async () => {
  await (await navigator.serviceWorker.getRegistration())?.update();
});
/** Versione del SW che controlla la pagina (null se non risponde, come il SW della 1.0). */
const versioneController = (page: Page): Promise<string | null> => page.evaluate(() => new Promise<string | null>((ok) => {
  const c = navigator.serviceWorker.controller;
  if (!c) { ok(null); return; }
  const canale = new MessageChannel();
  const h = setTimeout(() => { ok(null); }, 1000);
  canale.port1.onmessage = (e: MessageEvent<{ versione?: string }>) => { clearTimeout(h); ok(e.data.versione ?? null); };
  c.postMessage({ tipo: 'versione' }, [canale.port2]);
}));
const marcatore = (page: Page): Promise<string> => page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--ih-variante').trim());
const banner = (page: Page) => page.locator('#banner-aggiornamento');

test('E-SW-07: versione nuova → banner nascosto durante il recupero, visibile dopo; «Aggiorna» → reload sulla B', async ({ page }) => {
  await controllata(page);
  await page.locator('article.ex[data-ex] .serie[data-i="0"] [data-a="ck"]').first().click();
  await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toBeVisible();
  await variante('B');
  await aggiornaReg(page);
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting != null)).toBe(true);
  await page.waitForTimeout(500);
  await expect(banner(page)).toBeHidden();                                // nessun reload a metà serie
  await page.locator('#focus-bar [data-a="fb-stop"]').click();
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText('Nuova versione di IronHorse pronta');
  await Promise.all([page.waitForEvent('load'), banner(page).locator('[data-a="aggiorna"]').click()]);
  await expect.poll(() => marcatore(page)).toBe('B');
  await expect.poll(() => versioneController(page)).toBe(versioni.B?.versione);
});

test('«Dopo» nasconde il banner fino al prossimo avvio', async ({ page }) => {
  await controllata(page);
  await variante('B');
  await aggiornaReg(page);
  await expect(banner(page)).toBeVisible();
  await banner(page).locator('[data-a="aggiorna-dopo"]').click();
  await expect(banner(page)).toBeHidden();
  expect(await marcatore(page)).toBe('');
});

test('E-SW-08: cambia solo trainer.html (stessa firma) → nessun banner, nuovo SW attivo, nessun reload', async ({ page }) => {
  await controllata(page);
  await page.evaluate(() => { (window as unknown as { __ihStessaPagina: boolean }).__ihStessaPagina = true; });
  await variante('T');
  await aggiornaReg(page);
  await expect.poll(() => versioneController(page), { timeout: 15_000 }).toBe(versioni.T?.versione);
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __ihStessaPagina?: boolean }).__ihStessaPagina)).toBe(true);
});

test('E-SW-09: migrazione dalla 1.0 → la 2.0 parte, attivazione silenziosa, gym-v34 cancellata, timer 1.0 ripreso', async ({ page }) => {
  await variante('V1');
  await page.goto(GYM);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => caches.keys())).toContain('gym-v34');
  await page.evaluate((k) => {
    localStorage.setItem(k, JSON.stringify({ fine: Date.now() + 60_000, tot: 90, label: 'Hack squat' }));   // formato 1.0
  }, CHIAVI_LS.timer);
  await variante('A');
  await page.reload();                                   // il SW della 1.0 (rete prima per l'HTML) porta la 2.0
  await expect(page.locator('#workoutList')).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __ihStessaPagina: boolean }).__ihStessaPagina = true; });
  await expect.poll(() => versioneController(page), { timeout: 20_000 }).toBe(versioni.A?.versione);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('gym-v34');
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { __ihStessaPagina?: boolean }).__ihStessaPagina)).toBe(true);
  await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toBeVisible();
});
