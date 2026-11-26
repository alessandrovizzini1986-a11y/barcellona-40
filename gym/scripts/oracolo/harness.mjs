// Oracolo differenziale (contratto §7.3): la 1.0 congelata (tests/oracolo-v1/index.html) in Chromium, con dati
// SINTETICI in localStorage e orologio fisso. Usato dagli script oro-*.mjs; la CI non lo esegue.
//   apriOracolo({ sessioni, luoghi, ora }) → { page, valuta(fn, arg), errori, chiudi() }
//   scriviOro('tests/<area>/oro/<nome>.json', oggetto)
// Le ore senza fuso («2026-11-20T18:00:00») sono ore di Europe/Rome, come nei test Vitest.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { statoV3 } from '../../tests/fabbrica/sintetico.ts';

process.env.TZ = 'Europe/Rome';
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';

export const GYM = fileURLToPath(new URL('../../', import.meta.url));
const INDICE = join(GYM, 'tests', 'oracolo-v1', 'index.html');

let condiviso = null;   // { browser, server, porta, aperti }

async function avvia() {
  if (condiviso) return condiviso;
  const { chromium } = await import('playwright-core');
  const html = await readFile(INDICE);
  // Solo la 1.0: tutto il resto (storico.json compreso, icone, sw.js) è 404.
  const server = createServer((q, r) => {
    const u = new URL(q.url ?? '/', 'http://localhost');
    if (u.pathname === '/gym/' || u.pathname === '/gym/index.html') {
      r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      r.end(html);
      return;
    }
    r.writeHead(404);
    r.end();
  });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  const porta = server.address().port;
  const browser = await chromium.launch();
  condiviso = { browser, server, porta, aperti: 0 };
  return condiviso;
}

async function spegni() {
  const c = condiviso;
  condiviso = null;
  if (!c) return;
  await c.browser.close();
  await new Promise((ok) => { c.server.close(() => { ok(); }); });
}

export async function apriOracolo({ sessioni = [], luoghi = [], ora = '2026-11-20T18:00:00' } = {}) {
  const c = await avvia();
  c.aperti++;
  const ctx = await c.browser.newContext({
    serviceWorkers: 'block', locale: 'it-IT', timezoneId: 'Europe/Rome', viewport: { width: 390, height: 844 },
  });
  const page = await ctx.newPage();
  const errori = [];
  page.on('pageerror', (e) => { errori.push(String(e)); });
  page.on('dialog', (d) => { void d.accept(); });
  await page.clock.install({ time: new Date(ora) });
  const dati = JSON.stringify(statoV3(sessioni, { luoghi }));
  await page.addInitScript((testo) => {
    localStorage.setItem('gym_v1', testo);
    localStorage.setItem('gym_tut_v1', '1');
    localStorage.setItem('gym_noauto', '1');
  }, dati);
  await page.goto('http://127.0.0.1:' + c.porta + '/gym/index.html');
  // la funzione gira nella pagina: globalThis è la window della 1.0
  await page.waitForFunction(() => typeof globalThis.renderAll === 'function' && globalThis.document.querySelector('#workoutList') !== null);
  let chiuso = false;
  return {
    page,
    errori,
    valuta: (fn, arg) => page.evaluate(fn, arg),
    chiudi: async () => {
      if (chiuso) return;
      chiuso = true;
      await ctx.close();
      if (--c.aperti === 0 && condiviso === c) await spegni();
    },
  };
}

/** JSON indentato di 2 con a capo finale; il percorso è relativo a gym/. */
export async function scriviOro(percorsoRelativoAGym, oggetto) {
  const p = join(GYM, percorsoRelativoAGym);
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, JSON.stringify(oggetto, null, 2) + '\n');
  return p;
}
