/* Aiuti comuni agli E2E degli strumenti da sala (P09): avvio con orologio e piattaforma finta, card, bottoni-valore,
   tasti del cassetto, lettura della seduta da IDB. Solo ID e data-testid fissati dal contratto (§5.3–§5.4). */
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { Serie, Stato } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaMirror } from '../aiuti/dati.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';

// ore con lo scarto di Roma: il processo di Playwright può girare in UTC, il browser è in Europe/Rome
/** Lunedì della settimana 6 della Scheda 2: giorno A (hack squat, chin up, …, distensioni con manubri, curl EZ). */
export const ORA_S2 = '2026-11-16T18:00:00+01:00';
/** Lunedì della settimana 2 della Scheda 1: giorno A (leg press, pull up assistiti, …, plank). */
export const ORA_S1 = '2026-09-07T18:00:00+02:00';

export async function apri(page: Page, ora: string = ORA_S2, stato?: object): Promise<void> {
  await serviArchivio(page.context(), { status: 404 });          // C-11: sempre, anche per il 404
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ora) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  if (stato) await seminaMirror(page, stato);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(page.locator('#workoutList')).toBeVisible();
}

export const card = (page: Page, exId: string): Locator => page.locator(`#workoutList article.ex[data-ex="${exId}"]`);

export async function apriCard(page: Page, exId: string): Promise<void> {
  const c = card(page, exId);
  if (await c.evaluate((el) => el.classList.contains('chiuso'))) await c.locator('[data-a="testa"]').first().click();
  await expect(c.locator('.serie').first()).toBeVisible();
}

export const riga = (page: Page, exId: string, i: number): Locator => card(page, exId).locator(`.serie[data-i="${i}"]`);

/** Tocco sul bottone-valore della riga: apre il cassetto su quel campo. */
export async function tocca(page: Page, exId: string, i: number, campo: 'kg' | 'reps'): Promise<void> {
  await apriCard(page, exId);
  await riga(page, exId, i).locator(`button.val[data-a="num"][data-f="${campo}"]`).click();
  await expect(page.locator('#cassetto.aperto')).toBeVisible();
}

/** Tasti del cassetto per nome di §5.3: '0'…'9', 'virgola', 'cancella', …; un selettore CSS passa così com'è. */
export async function premi(page: Page, ...tasti: string[]): Promise<void> {
  for (const t of tasti) {
    await page.locator('#cassetto ' + (/^[[.#]/.test(t) ? t : `[data-tasto="${t}"]`)).click();
  }
}

export const display = (page: Page, campo: 'kg' | 'reps'): Locator => page.locator(`#cassetto [data-testid="cassetto-display-${campo}"]`);

/** La serie i dell'esercizio nella prima seduta salvata in IDB (null se non c'è ancora). */
export async function serieIDB(page: Page, exId: string, i: number): Promise<Serie | null> {
  const { stato } = await leggiIDB(page);
  const s = (stato as Stato | null)?.sessioni[0];
  return s?.esercizi[exId]?.[i] ?? null;
}

/** Ogni bottone visibile dentro il contenitore misura almeno 44×44 px (bp-3 §3.6, §12.2). */
export async function tocchiAlmeno44(contenitore: Locator): Promise<void> {
  // si misura il contenitore fermo: a metà dell'apertura (translateY del foglio o del cassetto) Chromium dà rettangoli
  // in virgola mobile, 44 px diventano 43,9999; si attendono le animazioni finite (non il cursore, che lampeggia sempre)
  await contenitore.evaluate((el) => Promise.all(el.getAnimations({ subtree: true })
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null))));
  const piccoli = await contenitore.evaluate((el) => [...el.querySelectorAll('button')].filter((b) => b.offsetParent !== null)
    .map((b) => ({ b, r: b.getBoundingClientRect() })).filter(({ r }) => r.width < 44 || r.height < 44)
    .map(({ b, r }) => (b.dataset['tasto'] ?? b.dataset['a'] ?? b.textContent ?? '') + ' ' + String(Math.round(r.width)) + '×' + String(Math.round(r.height))));
  expect(piccoli).toEqual([]);
}
