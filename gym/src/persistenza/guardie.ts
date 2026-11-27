/* Guardie primitive e percorsi leggibili per la validazione (bp-1 §4.1, contratto §3.4). Pure, mai eccezioni. */
import type { DataISO, EpochMs } from '../types.ts';

export const eRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

export const eTestoNonVuoto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

export const eIntero = (x: unknown): x is number => Number.isInteger(x);

export const eNumeroFinito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export const eBooleano = (x: unknown): x is boolean => typeof x === 'boolean';

/** 'AAAA-MM-GG' di un giorno che esiste davvero, anno 2020..2100. */
export const eDataISO = (x: unknown): x is DataISO => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const [a, m, g] = x.split('-').map(Number) as [number, number, number];
  if (a < 2020 || a > 2100) return false;
  const d = new Date(Date.UTC(a, m - 1, g));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g;
};

/** Millisecondi plausibili (2017..2103): un orario in secondi (1.7e9) non passa. */
export const eEpochMs = (x: unknown): x is EpochMs => eNumeroFinito(x) && x >= 1.5e12 && x <= 4.2e12;

export function eNullOppure<T>(g: (x: unknown) => x is T): (x: unknown) => x is T | null {
  return (x: unknown): x is T | null => x === null || g(x);
}

/** Campo di un percorso: dopo l'etichetta di una seduta «→», altrimenti «.». */
export function figlio(p: string, campo: string): string {
  if (p === '') return campo;
  return p.endsWith(')') ? p + ' → ' + campo : p + '.' + campo;
}

export function indice(p: string, i: number): string {
  return p + '[' + String(i) + ']';
}

export function chiave(p: string, k: string): string {
  return (p.endsWith(')') ? p + ' → ' : p) + '[' + JSON.stringify(k) + ']';
}

/** 'sessioni[12] (20/10/26, Giorno A)': data e giorno solo se leggibili. */
export function etichettaSeduta(x: unknown, i: number): string {
  const base = 'sessioni[' + String(i) + ']';
  if (!eRecord(x)) return base;
  const parti: string[] = [];
  if (typeof x.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.data)) {
    const [a, m, g] = x.data.split('-') as [string, string, string];
    parti.push(g + '/' + m + '/' + a.slice(2));
  }
  if (eTestoNonVuoto(x.giorno)) parti.push('Giorno ' + x.giorno);
  return parti.length ? base + ' (' + parti.join(', ') + ')' : base;
}

/** Uguaglianza profonda di valori JSON/IDB (ordine delle chiavi indifferente). */
export function uguali(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b);
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => uguali(x, b[i]));
  }
  const ra = a as Record<string, unknown>, rb = b as Record<string, unknown>;
  const ka = Object.keys(ra).filter((k) => ra[k] !== undefined);
  const kb = Object.keys(rb).filter((k) => rb[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(rb, k) && uguali(ra[k], rb[k]));
}
