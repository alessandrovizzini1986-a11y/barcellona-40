/* Budget del DOM e del ridisegno (P12; contratto §4.6, bp-3 §4.3, INV-226; A8: 47.041 nodi nella 1.0 coi dati veri):
   fixture sintetica di 96 sedute chiuse sulle schede del catalogo. Boot del proprietario ≤ 3.000 nodi (si disegna solo
   l'Allenamento), primo disegno dello Storico ≤ 4.000, ridisegno di ogni vista ≤ 50 ms (il minimo di cinque giri). Senza
   orologio finto, perché performance.now deve essere quello vero; «riduci movimento» rende sincrono il cambio di tab
   (niente View Transition) e il router, col suo scrollTo, forza il layout nello stesso tocco: il tempo misurato comprende
   disegno e layout. serviArchivio sempre attivo; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { stato, storiaCasuale } from '../aiuti/fixture.ts';
import { apri, schede } from './aiuti.ts';

const SEDUTE = 96;
const LIMITE_MS = 50;
const GIRI = 5;
const nodi = (page: Page): Promise<number> => page.evaluate(() => document.getElementsByTagName('*').length);
/** 96 sedute chiuse fino a oggi (l'orologio è quello vero): storiaCasuale pesca date in tutto il periodo di ogni scheda,
 *  anche nelle settimane che devono ancora venire (la Scheda 3 arriva al 03/01/2027). Le sedute future non esistono
 *  nella realtà e gonfierebbero il Report delle ultime 8 settimane: si generano in abbondanza e si tengono le prime 96
 *  con la data fino a oggi. */
function fixture(): object {
  const d = new Date(), oggi = String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const sedute = storiaCasuale(20261128, SEDUTE * 3, schede()).filter((s) => s.data <= oggi).slice(0, SEDUTE);
  if (sedute.length < SEDUTE) throw new Error('fixture: meno di ' + String(SEDUTE) + ' sedute fino a oggi');
  return stato(sedute.map((s) => ({ ...s, chiusa: true })));
}

/** Tempo del tocco su una tab (il router disegna in modo sincrono una vista sporca). */
const tocco = (page: Page, v: string): Promise<number> => page.evaluate((x) => {
  const b = document.querySelector<HTMLElement>('nav.tabs button[data-v="' + x + '"]');
  const t0 = performance.now();
  b?.click();
  return performance.now() - t0;
}, v);

/** Durata del frame in cui il router ridisegna la vista visibile dopo un'invalida (cambio di giorno, INV-066). */
const ridisegnoAllenamento = (page: Page): Promise<number> => page.evaluate(() => new Promise<number>((ok) => {
  const originale = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => originale((t) => {
    window.requestAnimationFrame = originale;
    const t0 = performance.now();
    cb(t);
    ok(performance.now() - t0);
  });
  document.querySelector<HTMLElement>('#dayChips button:not(.on)')?.click();
}));

test('§4.6: 96 sedute chiuse → boot ≤ 3.000 nodi, primo Storico ≤ 4.000, ridisegno di ogni vista ≤ 50 ms', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await apri(page, { idb: { stato: fixture() }, senzaOrologio: true });
  await expect(page.locator('#workoutList article.ex').first()).toBeVisible();
  const boot = await nodi(page);

  await page.locator('nav.tabs button[data-v="history"]').click();
  await expect(page.locator('#sessList details.sess')).toHaveCount(SEDUTE);
  const storico = await nodi(page);
  await page.locator('nav.tabs button[data-v="plan"]').click();
  await page.locator('nav.tabs button[data-v="report"]').click();

  // un'invalida rende sporche tutte le viste: ogni ritorno sulla tab è un ridisegno vero. Cinque giri e il MINIMO: gli
  // altri worker di Playwright girano in parallelo e il carico può solo allungare un tocco, mai accorciarlo; il minimo
  // è il costo dell'app, la mediana quello della macchina (con la mediana di tre il Report sforava solo sotto carico).
  const campioni: Record<string, number[]> = { allenamento: [], scheda: [], report: [], storico: [] };
  for (let giro = 0; giro < GIRI; giro++) {
    await page.locator('nav.tabs button[data-v="workout"]').click();
    campioni['allenamento']?.push(await ridisegnoAllenamento(page));
    for (const [id, v] of [['scheda', 'plan'], ['report', 'report'], ['storico', 'history']] as const) campioni[id]?.push(await tocco(page, v));
    await expect(page.locator('#view-history')).toHaveClass(/\bon\b/);
  }
  const misure = Object.fromEntries(Object.entries(campioni).map(([k, xs]) => [k, Math.min(...xs)]));
  test.info().annotations.push({ type: 'misure', description: 'nodi: boot ' + String(boot) + ', Storico ' + String(storico) + ' · ms (minimo; tutti): '
    + Object.entries(campioni).map(([k, xs]) => k + ' ' + Math.min(...xs).toFixed(1) + ' (' + xs.map((x) => x.toFixed(1)).join(' ') + ')').join(', ') });

  expect(boot, 'nodi al boot').toBeLessThanOrEqual(3000);
  expect(storico, 'nodi al primo disegno dello Storico').toBeLessThanOrEqual(4000);
  for (const [id, ms] of Object.entries(misure)) expect.soft(ms, 'ridisegno della vista ' + id + ' in ms').toBeLessThanOrEqual(LIMITE_MS);
});
