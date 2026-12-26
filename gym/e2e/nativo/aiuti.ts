/* Aiuti degli E2E dell'app Android: prima dell'app la pagina riceve un finto window.IronHorseNativo
   (tests/fabbrica/ponte-finto.ts) che registra i messaggi. Scheda 3, giorno A, dati sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { installaPonteFinto, type OpzioniPonteFinto, type PonteFinto } from '../../tests/fabbrica/ponte-finto.ts';
import { apri, tocchiAlmeno44 } from '../strumenti/sala.ts';

export const ORA = '2026-12-28T18:00:00+01:00';
export type Messaggio = Record<string, unknown>;
export type ConPonte = { IronHorseNativo: PonteFinto };

/** Il ponte finto, e «Comincio da zero» già scelto: lo storico qui è vuoto, e il foglio del primo avvio riguarda solo
 *  le spec che lo provano. */
export async function avvia(page: Page, o: OpzioniPonteFinto = {}): Promise<void> {
  await page.addInitScript(installaPonteFinto, o);
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.benvenutoApp);
  await apri(page, ORA);
  await page.evaluate((k) => { localStorage.removeItem(k); }, CHIAVI_LS.elenco);   // la guida è la scelta di partenza
  await page.locator('#dayChips button[data-g="A"]').click();
}

export const messaggi = (page: Page): Promise<Messaggio[]> => page.evaluate(() => (window as unknown as ConPonte).IronHorseNativo.messaggi);
export const di = async (page: Page, tipo: string): Promise<Messaggio[]> => (await messaggi(page)).filter((m) => m['tipo'] === tipo);

/** «Inizia» apre la guida sul riscaldamento (come in guida.spec.ts: la pagina si lascia ferma prima del tocco). */
export async function inizia(page: Page): Promise<Locator> {
  await expect(page.locator('#oggi [data-a="inizia"]')).toBeVisible();
  await page.evaluate(async () => { window.scrollTo(0, 0); await document.fonts.ready; });
  await expect(page.locator('body')).not.toHaveClass(/\bscrolled\b/);
  await page.locator('#oggi [data-a="inizia"]').click();
  const g = page.locator('#guidaHost .guida');
  await expect(g).toHaveAttribute('data-stato', 'riscaldamento');
  return g;
}

/** …e oltre il riscaldamento e l'avvicinamento, sulla prima serie. */
export async function allaPrimaSerie(page: Page): Promise<Locator> {
  const g = await inizia(page);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await g.locator('[data-a="gd-rampa-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  return g;
}

/** Un evento del guscio (scorciatoie e widget, esito dei permessi), come lo manda evaluateJavascript. */
export const evento = (page: Page, detail: Messaggio): Promise<void> =>
  page.evaluate((d) => { window.dispatchEvent(new CustomEvent('ironhorse-nativo', { detail: d })); }, detail);

/** Bersagli da 44 px e nessuna violazione di axe dentro `dove`. */
export async function accessibile(page: Page, dove: string): Promise<void> {
  await tocchiAlmeno44(page.locator(dove));
  const v = (await new AxeBuilder({ page }).include(dove).analyze()).violations;
  expect(v.map((x) => x.id + ' ' + x.nodes.map((n) => n.target.join(' ') + ' ' + (n.failureSummary ?? '').slice(0, 160)).join(' | '))).toEqual([]);
}
