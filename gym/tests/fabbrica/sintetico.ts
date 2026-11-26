/* Fixture SINTETICHE e deterministiche (contratto §7.2, bp-4 §12). Mai dati reali.
   Il file non importa il catalogo né JSON: gira anche sotto Node con il type stripping, negli script dell'oracolo
   (scripts/oracolo/*.mjs) e negli E2E (e2e/aiuti/fixture.ts). Solo `import type` da src/. */
import type { DataISO, DatoRT, EpochMs, Rir, Serie, Sessione, Stato, TipoEsercizio } from '../../src/types.ts';

/** Generatore pseudo-casuale mulberry32: stesso seme, stessa sequenza in [0, 1). */
export function mulberry32(seme: number): () => number {
  let a = seme | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function S(kg: number | null, reps: number | null, fatta = true): Serie {
  return { kg, reps, fatta };
}

/** Istante locale «AAAA-MM-GG» + «hh:mm» (nel fuso del processo: Europe/Rome nei test e nell'oracolo). */
export function istante(data: DataISO, ora = '18:00'): EpochMs {
  return new Date(data + 'T' + ora).getTime();
}

function dataLocale(ms: EpochMs): DataISO {
  const d = new Date(ms);
  return String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function piuGiorni(data: DataISO, n: number): DataISO {
  const d = new Date(data + 'T12:00');
  d.setDate(d.getDate() + n);
  return dataLocale(d.getTime());
}

export interface OpzioniSeduta {
  data: DataISO;
  settimana: number;
  giorno: string;
  scheda: number;
  esercizi: Record<string, Serie[]>;
  rt?: Record<string, DatoRT>;
  rir?: Record<string, Rir>;
  pt?: boolean;
  /** id = data + '-' + seme (predefinito: il giorno). */
  seme?: string | number;
  id?: string;
  chiusa?: boolean;
  /** Predefinito: 18:00 locali della data; null = seduta senza inizio. */
  inizio?: EpochMs | null;
}

/** bp-4 §12: inizio alle 18:00 locali, fine = inizio + 60′, mai note, luoghi o testo libero. */
export function seduta(o: OpzioniSeduta): Sessione {
  const inizio = o.inizio === undefined ? istante(o.data) : o.inizio;
  const s: Sessione = {
    id: o.id ?? o.data + '-' + String(o.seme ?? o.giorno),
    data: o.data, giorno: o.giorno, scheda: o.scheda, settimana: o.settimana,
    chiusa: o.chiusa ?? true,
    inizio, fine: inizio === null ? null : inizio + 3600e3,
    esercizi: o.esercizi,
  };
  if (o.rt) s.rt = o.rt;
  if (o.rir) s.rir = o.rir;
  if (o.pt !== undefined) s.pt = o.pt;
  return s;
}

/** Ordinamento della 1.0 (r.1617): (data, inizio ?? 0), stabile, senza spareggio per id (C-31). */
export function ordina<T extends { data: DataISO; inizio?: EpochMs | null }>(sessioni: readonly T[]): T[] {
  return [...sessioni].sort((a, b) => (a.data !== b.data ? (a.data < b.data ? -1 : 1) : (a.inizio ?? 0) - (b.inizio ?? 0)));
}

/** Stato v4 valido: sedute ordinate come r.1617, nient'altro. */
export function stato(sessioni: readonly Sessione[], extra: Partial<Stato> = {}): Stato {
  return {
    v: 4, sessioni: ordina(sessioni), luoghi: [], pref: { geo: null }, note: {}, resoconti: {}, quarantena: [],
    ...extra,
  };
}

/** Forma 1.0 (gym_v1, v:3) con lo stub di scheda (bp-1 §10.1): le sedute restano nell'ordine dato (le ordina la 1.0). */
export interface StatoV3 {
  v: 3;
  sessioni: object[];
  luoghi: object[];
  pref: { geo: boolean | null };
  note: Record<string, unknown>;
  resoconto: string;
  scheda: { id: number; giorni: [] };
  [campo: string]: unknown;
}
export function statoV3(sessioni: readonly object[], extra: Partial<StatoV3> = {}): StatoV3 {
  return {
    v: 3, sessioni: [...sessioni], luoghi: [], pref: { geo: null }, note: {}, resoconto: '', scheda: { id: 2, giorni: [] },
    ...extra,
  };
}

/** Forma minima di una scheda per storiaCasuale: SchedaDef la soddisfa (si passa SCHEDE o il JSON letto da file). */
export interface SchedaPerStoria {
  readonly id: number;
  readonly inizio: DataISO;
  readonly settimane: number;
  readonly giorni: readonly { readonly id: string; readonly esercizi: readonly { readonly id: string; readonly tipo: TipoEsercizio }[] }[];
}

const CARICHI = [-40, -35, -30, 10, 12.5, 15, 16, 17.5, 18, 20] as const;

/**
 * n sedute casuali ma deterministiche (stesso seme → stesse sedute), nell'ordine di generazione (NON ordinate).
 * Terzo argomento («idEsercizi» del contratto §7.2): le schede da cui prendere periodi, giorni e id degli esercizi.
 * C-31: circa 1 seduta su 10 ha la stessa data di una precedente e `inizio: null` (collisione per l'ordinamento).
 */
export function storiaCasuale(seme: number, n: number, idEsercizi: readonly SchedaPerStoria[]): Sessione[] {
  const r = mulberry32(seme);
  const scegli = <T>(a: readonly T[]): T => {
    const x = a[Math.floor(r() * a.length)];
    if (x === undefined) throw new Error('storiaCasuale: elenco vuoto');
    return x;
  };
  const out: Sessione[] = [];
  for (let i = 0; i < n; i++) {
    // collisione (C-31): stessa data, scheda e settimana di una seduta precedente, senza inizio
    const prec = out.length > 0 && r() < 0.1 ? scegli(out) : null;
    const sc = (prec && idEsercizi.find((x) => x.id === prec.scheda)) || scegli(idEsercizi);
    const g = scegli(sc.giorni);
    const settimana = prec ? prec.settimana : 1 + Math.floor(r() * sc.settimane);
    const data = prec ? prec.data : piuGiorni(sc.inizio, (settimana - 1) * 7 + Math.floor(r() * 7));
    const inizio = prec ? null : istante(data, String(17 + Math.floor(r() * 3)) + ':' + String(Math.floor(r() * 60)).padStart(2, '0'));
    const esercizi: Record<string, Serie[]> = {};
    const rt: Record<string, DatoRT> = {};
    for (const e of g.esercizi) {
      if (r() >= 0.6) continue;
      if (e.tipo === 'rt') {
        rt[e.id] = { reps: 25 + Math.floor(r() * 20), sec: r() < 0.1 ? 0 : 300 + Math.floor(r() * 300), start: null };
        continue;
      }
      const nSerie = 2 + Math.floor(r() * 4);
      esercizi[e.id] = Array.from({ length: nSerie }, () => {
        const kg = e.tipo === 'tempo' ? 0 : r() < 0.1 ? null : scegli(CARICHI);
        const reps = r() < 0.05 ? null : e.tipo === 'tempo' ? 20 + Math.floor(r() * 26) : Math.floor(r() * 13);
        return S(kg, reps, r() < 0.85);
      });
    }
    const s = seduta({ id: data + '-' + String(i), data, settimana, giorno: g.id, scheda: sc.id, esercizi, inizio, chiusa: r() < 0.85 });
    if (Object.keys(rt).length) s.rt = rt;
    out.push(s);
  }
  return out;
}

export interface Scenario { readonly nome: string; readonly ora: string; readonly sessioni: Sessione[] }

type Riga = readonly [data: DataISO, settimana: number, giorno: string, esercizi: Record<string, Serie[]>];
const daRighe = (righe: readonly Riga[]): Sessione[] =>
  ordina(righe.map(([data, settimana, giorno, esercizi]) => seduta({ data, settimana, giorno, scheda: 2, esercizi })));
const x4 = (kg: number, reps: number): Serie[] => [S(kg, reps), S(kg, reps), S(kg, reps), S(kg, reps)];
const x3 = (kg: number, reps: number, ultima: Serie): Serie[] => [S(kg, reps), S(kg, reps), S(kg, reps), ultima];

/** bp-4 §12.1: progressione «pulita» su S2 (verificata sulla 1.0 con l'orologio al 10/11/2026 → settimana 5). */
export function scenarioA(): Scenario {
  return {
    nome: 'A', ora: '2026-11-10T18:00:00',
    sessioni: daRighe([
      ['2026-10-13', 1, 'A', { 'hack-squat': x3(10, 6, S(10, 8)) }],
      ['2026-10-15', 1, 'B', { 'dip-assistiti': x3(-35, 6, S(-35, 8)), 'stacchi-rumeni': x3(16, 6, S(16, 8)) }],
      ['2026-10-20', 2, 'A', { 'hack-squat': x3(12.5, 6, S(12.5, 8)) }],
      ['2026-10-22', 2, 'B', { 'dip-assistiti': x3(-35, 7, S(-35, 9)), 'stacchi-rumeni': x3(18, 6, S(18, 7)) }],
      ['2026-10-27', 3, 'A', { 'hack-squat': x3(15, 6, S(15, 7)) }],
      ['2026-10-29', 3, 'B', { 'dip-assistiti': x3(-35, 8, S(-35, 10)), 'stacchi-rumeni': x3(18, 6, S(null, 9)) }],
      ['2026-11-03', 4, 'A', { 'hack-squat': x3(15, 6, S(17.5, 9)) }],
      ['2026-11-05', 4, 'B', { 'dip-assistiti': x4(-35, 9), 'stacchi-rumeni': x3(20, 6, S(20, 6, false)) }],
    ]),
  };
}

/** bp-4 §12.2: replica sintetica dell'audit 3 (orologio al 20/11/2026 → settimana 6). */
export function scenarioB(): Scenario {
  return {
    nome: 'B', ora: '2026-11-20T18:00:00',
    sessioni: daRighe([
      ['2026-10-13', 1, 'A', { 'hack-squat': x4(10, 6) }],
      ['2026-10-16', 1, 'B', { 'dip-assistiti': x4(-35, 6), 'stacchi-rumeni': x4(16, 6) }],
      ['2026-10-20', 2, 'A', { 'hack-squat': x3(12.5, 6, S(12.5, 10)) }],
      ['2026-10-22', 2, 'B', { 'dip-assistiti': x3(-35, 6, S(-35, 8)), 'stacchi-rumeni': x3(16, 6, S(16, 10)) }],
      ['2026-10-26', 3, 'A', { 'hack-squat': [S(10, 6), S(12.5, 6), S(null, null, false), S(null, null, false)] }],
      ['2026-10-29', 3, 'B', {
        'dip-assistiti': x3(-35, 7, S(-35, 9)),
        'stacchi-rumeni': [S(18, 8), S(18, 6), S(18, 8), S(18, 10)],
      }],
      ['2026-11-02', 4, 'A', { 'hack-squat': x3(17.5, 6, S(17.5, 10)) }],
      ['2026-11-05', 4, 'B', {
        'dip-assistiti': [S(-35, 8), S(-35, 9), S(-35, 8), S(-35, 9)],
        'stacchi-rumeni': x3(20, 6, S(20, 10)),
      }],
      ['2026-11-10', 5, 'A', { 'hack-squat': x3(20, 6, S(20, 10)) }],
    ]),
  };
}

/** bp-4 §12.3: varianti del dip (orologio al 20/11/2026). */
export function scenarioC(): Scenario {
  return {
    nome: 'C', ora: '2026-11-20T18:00:00',
    sessioni: daRighe([
      ['2026-10-15', 1, 'B', { 'dip-assistiti': x3(-35, 9, S(-35, 11)) }],
      ['2026-10-22', 2, 'B', { 'dip-assistiti': x3(-35, 7, S(-30, 9)) }],
      ['2026-10-29', 3, 'B', { 'dip-assistiti': x3(-30, 9, S(-30, 10)) }],
      ['2026-11-05', 4, 'B', { 'dip-assistiti': x4(-30, 9) }],
      ['2026-11-12', 5, 'B', { 'dip-assistiti': x3(-25, 9, S(-25, 12)) }],
    ]),
  };
}
