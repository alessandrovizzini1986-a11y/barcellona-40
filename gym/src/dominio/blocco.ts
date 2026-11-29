/* Cronometro dei blocchi EMOM e AMRAP (Scheda 3, richiesta del 29/11/2026). Nucleo puro (in dominio/ perché la vista
   Allenamento lo legge, §3.0): lo stato è l'istante di inizio
   più i contatori, e tutto il resto (minuto in corso, serie da segnare, avvisi da dare) si calcola dall'orologio, come il
   timer di recupero (INV-120): un ricaricamento o la pagina nascosta non perdono il conto. Vive in una chiave sua
   (CHIAVI_LS.blocco), separata da gym_timer_v1: il motore del recupero non cambia.
   - EMOM: «min» minuti; al minuto m tocca l'esercizio ex[m % ex.length] (due esercizi = superset alternato) e la sua
     serie idx[k] + floor(m / ex.length). A ogni minuto finito quella serie si segna fatta (segnati conta le segnate).
   - AMRAP: conto alla rovescia di «min» minuti; «rip» sono le ripetizioni contate (+1 round = +ripRound); alla fine
     vanno nella serie idx[0] dell'unico esercizio. */
import type { BloccoDef, DataISO, EpochMs } from '../types.ts';
import { CHIAVI_LS } from '../costanti.ts';

export interface StatoBlocco {
  readonly v: 1;
  readonly tipo: BloccoDef['tipo'];
  /** Giorno della scheda e data in cui il blocco è partito (la seduta a cui vanno le serie). */
  readonly giorno: string;
  readonly data: DataISO;
  /** Uno o due esercizi (EMOM alternato); per l'AMRAP uno solo. */
  readonly ex: readonly string[];
  /** Per ogni esercizio, l'indice della prima serie del blocco. */
  readonly idx: readonly number[];
  readonly inizio: EpochMs;
  readonly min: number;
  readonly ripRound: number;
  /** AMRAP: ripetizioni contate finora. */
  readonly rip: number;
  /** EMOM: minuti già segnati come serie fatte. */
  readonly segnati: number;
}

/** Un ritardo oltre questo non fa più partire voce e vibrazione (come N-02 del timer di recupero). */
export const TOLLERANZA_SEGNALI_MS = 3000;
/** Un blocco finito da più di così è vecchio: si scarta senza scrivere nulla. */
export const SCADENZA_MS = 12 * 3600_000;

export const fineDi = (b: StatoBlocco): EpochMs => b.inizio + b.min * 60_000;

/** Minuti interi trascorsi, fra 0 e min. */
export function minutiPassati(b: StatoBlocco, ora: EpochMs): number {
  return Math.max(0, Math.min(b.min, Math.floor((ora - b.inizio) / 60_000)));
}

/** EMOM: esercizio e serie del minuto m (0-based). */
export function serieDelMinuto(b: StatoBlocco, m: number): { k: number; exId: string; i: number } {
  const n = b.ex.length, k = m % n;
  return { k, exId: b.ex[k] ?? '', i: (b.idx[k] ?? 0) + Math.floor(m / n) };
}

export type EventoBlocco =
  /** EMOM: inizia il minuto m (segnale «vai»). */
  | { readonly k: 'minuto'; readonly m: number }
  /** AMRAP: restano sec secondi (60 e 10). */
  | { readonly k: 'avviso'; readonly sec: number }
  /** Tempo finito. */
  | { readonly k: 'fine' };

/** I segnali fra due istanti (da escluso, a incluso), solo quelli in ritardo di al massimo TOLLERANZA_SEGNALI_MS
 *  rispetto ad «a»: una pagina rimasta nascosta non recupera i segnali persi (le serie invece sì, con daSegnare). */
export function segnaliTra(b: StatoBlocco, da: EpochMs, a: EpochMs): EventoBlocco[] {
  const out: EventoBlocco[] = [];
  const dentro = (t: EpochMs): boolean => t > da && t <= a && a - t <= TOLLERANZA_SEGNALI_MS;
  if (b.tipo === 'emom') {
    for (let m = 1; m < b.min; m++) if (dentro(b.inizio + m * 60_000)) out.push({ k: 'minuto', m });
  } else {
    for (const sec of [60, 10]) if (b.min * 60 > sec && dentro(fineDi(b) - sec * 1000)) out.push({ k: 'avviso', sec });
  }
  if (dentro(fineDi(b))) out.push({ k: 'fine' });
  return out;
}

/** EMOM: le serie dei minuti finiti non ancora segnate, in ordine. */
export function daSegnare(b: StatoBlocco, ora: EpochMs): { m: number; exId: string; i: number }[] {
  if (b.tipo !== 'emom') return [];
  const out: { m: number; exId: string; i: number }[] = [];
  for (let m = b.segnati; m < minutiPassati(b, ora); m++) out.push({ m, ...serieDelMinuto(b, m) });
  return out;
}

export const finito = (b: StatoBlocco, ora: EpochMs): boolean => ora >= fineDi(b);

/** Restante del minuto in corso (EMOM) o del blocco (AMRAP), in ms. */
export function restanteMs(b: StatoBlocco, ora: EpochMs): number {
  if (b.tipo === 'amrap') return Math.max(0, fineDi(b) - ora);
  const m = minutiPassati(b, ora);
  return m >= b.min ? 0 : Math.max(0, b.inizio + (m + 1) * 60_000 - ora);
}

const intero = (x: unknown, min: number): x is number => Number.isInteger(x) && (x as number) >= min;
const testo = (x: unknown): x is string => typeof x === 'string' && x !== '';

/** Valida la chiave salvata; null se rotta o scaduta (chi chiama la rimuove). */
export function leggiBlocco(raw: string | null, ora: EpochMs): StatoBlocco | null {
  if (raw === null) return null;
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return null;
  const g = o as Record<string, unknown>;
  if (g.v !== 1 || (g.tipo !== 'emom' && g.tipo !== 'amrap') || !testo(g.giorno) || !testo(g.data)) return null;
  if (!Array.isArray(g.ex) || !g.ex.length || g.ex.length > 2 || !g.ex.every(testo)) return null;
  if (!Array.isArray(g.idx) || g.idx.length !== g.ex.length || !g.idx.every((x) => intero(x, 0))) return null;
  if (typeof g.inizio !== 'number' || !Number.isFinite(g.inizio) || !intero(g.min, 1) || g.min > 60) return null;
  if (!intero(g.ripRound, 1) || !intero(g.rip, 0) || !intero(g.segnati, 0)) return null;
  if (g.tipo === 'amrap' && g.ex.length !== 1) return null;
  const b: StatoBlocco = {
    v: 1, tipo: g.tipo, giorno: g.giorno, data: g.data, ex: g.ex, idx: g.idx, inizio: g.inizio,
    min: g.min, ripRound: g.ripRound, rip: g.rip, segnati: Math.min(g.segnati, g.min),
  };
  if (ora - fineDi(b) > SCADENZA_MS || b.inizio - ora > 60_000) return null;
  return b;
}

/** Il blocco salvato, o null (senza storage, come in vista trainer, non c'è mai). */
export function bloccoSalvato(storage: Pick<Storage, 'getItem'> | null, ora: EpochMs): StatoBlocco | null {
  try {
    return leggiBlocco(storage?.getItem(CHIAVI_LS.blocco) ?? null, ora);
  } catch {
    return null;                                         // storage bloccato: nessun blocco (come senza storage)
  }
}

/** 'm:ss' arrotondato per eccesso. */
export function tempo(ms: number): string {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return String(Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
}
