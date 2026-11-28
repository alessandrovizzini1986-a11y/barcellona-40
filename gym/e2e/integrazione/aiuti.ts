/* Aiuti degli E2E d'integrazione (P12). Orologio installato prima di goto con lo scarto di Roma esplicito (il processo
   di Playwright gira in UTC, il browser in Europe/Rome); l'archivio è SEMPRE intercettato (C-11); dati solo sintetici.
   Gli E2E non importano il dominio né il catalogo (§1.7): le schede si leggono da gym/src/data con node:fs. */
import { readFileSync, readdirSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { BustaCifrataV1, Meta, SchedaDef } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaIDB, seminaMirror } from '../aiuti/dati.ts';
import { piattaformaFinta, type OpzioniPiattaforma } from '../aiuti/piattaforma.ts';

const DATI = new URL('../../src/data/', import.meta.url);

/** Le schede del catalogo, ordinate per id (come catalogo.ts), lette dai JSON. */
export function schede(): SchedaDef[] {
  return readdirSync(DATI).filter((n) => /^scheda-\d+\.json$/.test(n))
    .map((n) => JSON.parse(readFileSync(new URL(n, DATI), 'utf8')) as SchedaDef)
    .sort((a, b) => a.id - b.id);
}

export function scheda(id: number): SchedaDef {
  const sc = schede().find((x) => x.id === id);
  if (!sc) throw new Error('manca la scheda ' + String(id));
  return sc;
}

export interface OpzioniApri {
  ora?: string;
  /** Stato 1.0 (v3) da scrivere in gym_v1 alla prima navigazione. */
  mirror?: object;
  /** Stato v4 (e meta, segreti) da scrivere in IndexedDB prima di aprire l'app. */
  idb?: { stato: object; meta?: Partial<Meta>; segreti?: object };
  /** Ciò che risponde storico.enc.json (predefinito 404). */
  archivio?: BustaCifrataV1 | { status: number } | 'offline';
  /** false = primo avvio: nessuna chiave del tour (CHIAVI_TOUR, nemmeno gym_tut_v1) e il tour parte da solo. */
  tutorialVisto?: boolean;
  /** false = il ripristino automatico dal sito è ammesso (gym_noauto assente). */
  noAuto?: boolean;
  piattaforma?: OpzioniPiattaforma;
  /** Mai installare l'orologio finto (per misure con performance.now vero). */
  senzaOrologio?: boolean;
  dopo?: string;
}

export async function apri(page: Page, o: OpzioniApri = {}): Promise<void> {
  await serviArchivio(page.context(), o.archivio ?? { status: 404 });
  await piattaformaFinta(page, o.piattaforma);
  if (!o.senzaOrologio) await page.clock.install({ time: new Date(o.ora ?? '2026-11-16T18:00:00+01:00') });
  await page.addInitScript(([tut, noAuto, vistoTut, conNoAuto]) => {
    if (vistoTut) for (const k of tut) localStorage.setItem(k, '1');
    if (conNoAuto) localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto, o.tutorialVisto !== false, o.noAuto !== false] as const);
  if (o.idb) await seminaIDB(page, o.idb.stato, o.idb.meta, o.idb.segreti);
  if (o.mirror) await seminaMirror(page, o.mirror);
  await page.goto(o.dopo ?? './');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
}

export const tab = async (page: Page, v: 'workout' | 'plan' | 'history' | 'report'): Promise<void> => {
  await page.locator(`nav.tabs button[data-v="${v}"]`).click();
  await expect(page.locator(`#view-${v}`)).toHaveClass(/\bon\b/);
};
export const card = (page: Page, exId: string): Locator => page.locator(`#workoutList article.ex[data-ex="${exId}"]`);
export const riga = (page: Page, exId: string, i: number): Locator => card(page, exId).locator(`.serie[data-i="${String(i)}"]`);
export const toast = (page: Page, testo: string | RegExp): Locator => page.locator('#toasts .toast', { hasText: testo });

/** Il giorno scelto a mano (nessuna scrittura, INV-066) e la card che si apre per prima. */
export async function giorno(page: Page, id: string): Promise<void> {
  await page.locator(`#dayChips [data-g="${id}"]`).click();
  await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', id);
}

export async function spunta(page: Page, exId: string, i: number): Promise<void> {
  await riga(page, exId, i).locator('[data-a="ck"]').click();
}

export interface SedutaMirror {
  id: string; data: string; giorno: string; chiusa: boolean; scheda?: number; settimana?: number; inizio: number | null;
  esercizi: Record<string, { kg: number | null; reps: number | null; fatta: boolean }[]>;
}

/** Le sedute del mirror gym_v1 (scritto in modo sincrono a ogni modifica, bp-1 §10). */
export async function sedute(page: Page): Promise<SedutaMirror[]> {
  return page.evaluate((k) => {
    const t = localStorage.getItem(k);
    return t ? (JSON.parse(t) as { sessioni: SedutaMirror[] }).sessioni : [];
  }, CHIAVI_LS.dati);
}

/** Il testo del bottone di un carico com'è scritto (virgola it-IT, bp-3 §3.5). */
export const kgTxt = (kg: number): string => String(kg).replace('.', ',');

/** 'AAAA-MM-GG' + n giorni di calendario (a mezzogiorno UTC: nessun cambio d'ora sposta la data). */
export function aggiungiGiorni(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
