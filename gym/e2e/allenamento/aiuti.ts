/* Aiuti degli E2E della vista Allenamento (P08). Eseguiti da P12 sulla build reale. Orologio installato prima di goto
   con lo scarto di Roma esplicito (il processo di Playwright gira in UTC, il browser in Europe/Rome); l'archivio è
   sempre intercettato (C-11); dati solo sintetici. */
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaMirror } from '../aiuti/dati.ts';
import { piattaformaFinta, type OpzioniPiattaforma } from '../aiuti/piattaforma.ts';

/** Lunedì della settimana 6 della Scheda 2 (giorno A: hack squat 3×10+10×6 + max, recupero 150 s). */
export const ORA_S2 = '2026-11-16T18:00:00+01:00';
export const OGGI_S2 = '2026-11-16';
/** Lunedì della settimana 2 della Scheda 1 (giorno A col plank 3×35″, giorno B coi push up a tempo). */
export const ORA_S1 = '2026-09-07T18:00:00+02:00';
export const OGGI_S1 = '2026-09-07';

/** `fermo`: Date.now() resta su `ora` al millisecondo (setFixedTime), per gli spec che confrontano un istante esatto
 *  scritto dall'app (inizio, fine: INV-071, 072, 101, 131); timer e frame corrono lo stesso. Senza, l'orologio parte da
 *  `ora` e corre: fra goto e click passano alcune centinaia di ms. */
export async function apri(page: Page, o: { ora: string; stato?: object; piattaforma?: OpzioniPiattaforma; fermo?: boolean }): Promise<void> {
  await serviArchivio(page.context(), { status: 404 });
  await piattaformaFinta(page, o.piattaforma);
  if (o.fermo) await page.clock.setFixedTime(new Date(o.ora));
  else await page.clock.install({ time: new Date(o.ora) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  if (o.stato) await seminaMirror(page, o.stato);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(page.locator('#workoutList')).toBeVisible();
}

export const card = (page: Page, exId: string): Locator => page.locator(`#workoutList article.ex[data-ex="${exId}"]`);
export const riga = (page: Page, exId: string, i: number): Locator => card(page, exId).locator(`.serie[data-i="${String(i)}"]`);
export const toast = (page: Page, testo: string | RegExp): Locator => page.locator('#toasts .toast', { hasText: testo });

export async function apriCard(page: Page, exId: string): Promise<void> {
  const c = card(page, exId);
  if (await c.evaluate((el) => el.classList.contains('chiuso'))) await c.locator('.head .grow').click();
  await expect(c.locator('.serie').first()).toBeVisible();
}

export async function spunta(page: Page, exId: string, i: number): Promise<void> {
  await riga(page, exId, i).locator('[data-a="ck"]').click();
}

interface SedutaMirror { id: string; data: string; giorno: string; chiusa: boolean; inizio: number | null;
  esercizi: Record<string, { kg: number | null; reps: number | null; fatta: boolean }[]>; [campo: string]: unknown }

/** Le sedute del mirror gym_v1 (scritto in modo sincrono a ogni modifica, bp-1 §10). */
export async function sedute(page: Page): Promise<SedutaMirror[]> {
  return page.evaluate((k) => {
    const t = localStorage.getItem(k);
    return t ? (JSON.parse(t) as { sessioni: SedutaMirror[] }).sessioni : [];
  }, CHIAVI_LS.dati);
}
