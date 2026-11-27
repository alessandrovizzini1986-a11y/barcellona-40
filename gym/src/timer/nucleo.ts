/* Nucleo puro del timer (contratto §3.7, bp-2 §8.2): lo stato è l'istante di fine (INV-120), i segnali dipendono solo
   da timestamp e visibilità. Nessun segnale parte con più di 3 s di ritardo (N-02): oltre, la scadenza è «persa». */
import { COSTANTI } from '../costanti.ts';
import type { AnnuncioTimer, EpochMs, OpzioniAvvioTimer, StatoTimer, TipoTimer } from '../types.ts';

export type EffettoTimer =
  | { k: 'mostra'; restanteMs: number; frazione: number; scaduto: boolean }
  | { k: 'avviso-dieci'; plank: boolean }
  | { k: 'scadenza-viva'; t: StatoTimer }
  | { k: 'scadenza-persa'; t: StatoTimer }
  | { k: 'chiudi' };

const TIPI: readonly TipoTimer[] = ['recupero', 'plank', 'riscaldamento', 'stretching', 'rampa'];
/** Salto d'orologio all'indietro: oltre tot + 5 s il conto si riallinea (bp-2 §8.2). */
const MARGINE_SALTO_MS = 5000;

/** Tipo effettivo, anche per i timer della 1.0 (solo `modo`). */
export const tipoDi = (t: StatoTimer): TipoTimer => t.tipo ?? (t.modo === 'plank' ? 'plank' : 'recupero');
const inizioDi = (t: StatoTimer): EpochMs => t.inizio ?? t.fine - t.tot * 1000;

export function avvia(o: OpzioniAvvioTimer & { ora: EpochMs; id: string }): StatoTimer {
  const inizio = o.inizio ?? o.ora;
  const t: StatoTimer = { fine: inizio + o.sec * 1000, tot: o.sec, label: o.label, v: 2, id: o.id, tipo: o.tipo, inizio };
  if (o.tipo === 'plank' && o.plank) {
    t.modo = 'plank';
    t.exId = o.plank.exId;
    t.idx = o.plank.idx;
  }
  if (o.cavallo === true && o.tipo !== 'rampa' && o.tipo !== 'plank') t.cavallo = true;   // C-18: mai cavallo nella rampa
  if (o.sessId !== undefined) t.sessId = o.sessId;
  if (o.annuncio !== undefined) t.annuncio = { testo: o.annuncio.testo, frase: o.annuncio.frase };
  return canonico(t);
}

/** Stesso stato con le chiavi nell'ordine di StatoTimer: il motore confronta e scrive questa forma, così una
 *  rilettura non riscrive la chiave (né sveglia le altre schede) solo per un ordine diverso. */
export function canonico(t: StatoTimer): StatoTimer {
  const c: StatoTimer = { fine: t.fine, tot: t.tot, label: t.label };
  if (t.modo !== undefined) c.modo = t.modo;
  if (t.exId !== undefined) c.exId = t.exId;
  if (t.idx !== undefined) c.idx = t.idx;
  if (t.cavallo !== undefined) c.cavallo = t.cavallo;
  if (t.beep !== undefined) c.beep = t.beep;
  if (t.dieci !== undefined) c.dieci = t.dieci;
  if (t.v !== undefined) c.v = t.v;
  if (t.id !== undefined) c.id = t.id;
  if (t.tipo !== undefined) c.tipo = t.tipo;
  if (t.inizio !== undefined) c.inizio = t.inizio;
  if (t.sessId !== undefined) c.sessId = t.sessId;
  if (t.annuncio !== undefined) c.annuncio = t.annuncio;
  if (t.esito !== undefined) c.esito = t.esito;
  return c;
}

const scaduto = (t: StatoTimer, ora: EpochMs): boolean => t.beep === 1 || t.fine <= ora;

function senzaSegnali(t: StatoTimer): StatoTimer {
  const c = { ...t };
  delete c.beep;
  delete c.dieci;
  delete c.esito;
  return c;
}

/** Focus Bar −15/+15 (D-10). +15 a timer scaduto riparte un conto di 15 s; −15 oltre lo zero = scadenza viva subito. */
export function aggiungi(t: StatoTimer, delta: 15 | -15, ora: EpochMs): StatoTimer {
  const inizio = inizioDi(t);
  if (delta === 15) {
    if (scaduto(t, ora)) return { ...senzaSegnali(t), inizio: ora, fine: ora + 15_000, tot: 15 };
    const fine = Math.max(t.fine, ora) + 15_000;
    return { ...senzaSegnali(t), inizio, fine, tot: Math.round((fine - inizio) / 1000) };
  }
  if (scaduto(t, ora)) return t;
  const fine = Math.max(ora, t.fine - 15_000);
  return { ...t, inizio, fine, tot: Math.max(1, Math.round((fine - inizio) / 1000)) };
}

export function frazione(t: StatoTimer, ora: EpochMs): number {
  const durata = t.fine - inizioDi(t);
  if (!(durata > 0)) return 0;
  return Math.max(0, Math.min(1, (t.fine - ora) / durata));
}

/** Idempotente: rivalutare lo stesso stato alla stessa ora non ripete i segnali. Da nascosta nessun effetto. */
export function valuta(t: StatoTimer, c: { ora: EpochMs; visibile: boolean }): { stato: StatoTimer | null; effetti: EffettoTimer[] } {
  if (!c.visibile) return { stato: t, effetti: [] };
  const rest = t.fine - c.ora;
  const { avvisoDieci, tolleranzaRitardoMs, chiusuraDopoMs } = COSTANTI.timer;
  if (rest > 0) {
    const effetti: EffettoTimer[] = [{ k: 'mostra', restanteMs: rest, frazione: frazione(t, c.ora), scaduto: false }];
    if (t.dieci !== 1 && t.tot >= avvisoDieci.totMinSec && rest > avvisoDieci.daMs && rest <= avvisoDieci.aMs) {
      effetti.push({ k: 'avviso-dieci', plank: tipoDi(t) === 'plank' });
      return { stato: { ...t, dieci: 1 }, effetti };
    }
    return { stato: t, effetti };
  }
  if (t.beep !== 1) {
    if (-rest <= tolleranzaRitardoMs) {
      const viva: StatoTimer = { ...t, beep: 1, esito: 'festeggiato' };
      return { stato: viva, effetti: [{ k: 'mostra', restanteMs: 0, frazione: 0, scaduto: true }, { k: 'scadenza-viva', t: viva }] };
    }
    return { stato: null, effetti: [{ k: 'scadenza-persa', t: { ...t, beep: 1, esito: 'perso' } }, { k: 'chiudi' }] };
  }
  if (t.esito === 'perso') return { stato: null, effetti: [{ k: 'chiudi' }] };
  if (c.ora - t.fine > chiusuraDopoMs) return { stato: null, effetti: [{ k: 'chiudi' }] };
  return { stato: t, effetti: [{ k: 'mostra', restanteMs: 0, frazione: 0, scaduto: true }] };
}

const finito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const testo = (x: unknown): x is string => typeof x === 'string';

function annuncioDi(x: unknown): AnnuncioTimer | undefined {
  if (typeof x !== 'object' || x === null) return undefined;
  const a = x as { testo?: unknown; frase?: unknown };
  return testo(a.testo) && testo(a.frase) ? { testo: a.testo, frase: a.frase } : undefined;
}

/** Valida e normalizza gym_timer_v1 (anche nel formato 1.0, r.2795). null se JSON rotto, campi non finiti, plank senza
 *  esercizio o (C-13) finito da più di COSTANTI.finestraRipresaMs: chi chiama rimuove la chiave, come r.2801. */
export function leggiTimer(raw: string | null, ora: EpochMs): StatoTimer | null {
  if (raw === null) return null;
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return null;
  const g = o as Record<string, unknown>;
  if (!finito(g.fine) || !finito(g.tot) || g.tot < 0) return null;
  if (ora - g.fine > COSTANTI.finestraRipresaMs) return null;
  const tipo: TipoTimer = TIPI.includes(g.tipo as TipoTimer) ? (g.tipo as TipoTimer) : g.modo === 'plank' ? 'plank' : 'recupero';
  const t: StatoTimer = { fine: g.fine, tot: g.tot, label: testo(g.label) && g.label !== '' ? g.label : 'Recupero', tipo };
  if (tipo === 'plank') {
    if (!testo(g.exId) || !Number.isInteger(g.idx) || (g.idx as number) < 0) return null;
    t.modo = 'plank';
    t.exId = g.exId;
    t.idx = g.idx as number;
  }
  if (g.cavallo === true && tipo !== 'rampa' && tipo !== 'plank') t.cavallo = true;
  if (g.beep === 1) t.beep = 1;
  if (g.dieci === 1) t.dieci = 1;
  if (g.v === 2) t.v = 2;
  if (testo(g.id)) t.id = g.id;
  if (testo(g.sessId)) t.sessId = g.sessId;
  const annuncio = annuncioDi(g.annuncio);
  if (annuncio) t.annuncio = annuncio;
  if (g.esito === 'festeggiato' || g.esito === 'perso') t.esito = g.esito;
  t.inizio = finito(g.inizio) && g.inizio <= g.fine ? g.inizio : g.fine - g.tot * 1000;
  if (t.fine - ora > t.tot * 1000 + MARGINE_SALTO_MS) {            // orologio spostato indietro
    t.fine = ora + t.tot * 1000;
    t.inizio = ora;
  }
  return canonico(t);
}

/** Secondi arrotondati per eccesso, 'm:ss' (INV-121). */
export function testoTempo(restanteMs: number): string {
  const s = Math.ceil(Math.max(0, restanteMs) / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
