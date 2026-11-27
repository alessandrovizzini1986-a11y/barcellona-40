/* Fixture SINTETICHE della persistenza (bp-1 §18): stessa forma del backup reale descritta in bp-1 §2, nessun dato vero.
   Testi neutri («Palestra Prova 1», «nota di prova»). Più l'ambiente dei test dell'archivio (IDB finto nuovo per ogni
   test, Storage finto, orologio iniettato) e i guasti simulati di IndexedDB. */
import { IDBFactory, IDBDatabase as FDBDatabase } from 'fake-indexeddb';
import { vi } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { apriArchivio, type DipendenzeArchivio } from '../../src/persistenza/archivio.ts';
import type { Archivio, EventoArchivio, RapportoAvvio, Serie, Sessione } from '../../src/types.ts';
import { S, istante, mulberry32, seduta, statoV3, type StatoV3 } from '../fabbrica/sintetico.ts';
import { creaStorageFinto, type StorageFinto } from '../fabbrica/storage-finto.ts';

export const ADESSO = istante('2026-11-25', '10:00');

const vuote = (n: number): Serie[] => Array.from({ length: n }, () => S(null, null, false));
const x3 = (kg: number, reps: number): Serie[] => [S(kg, reps), S(kg, reps), S(kg, reps)];

/** Giorni delle due schede vere, con il numero di serie della 1.0 (solo gli id servono ai fantasmi). */
const GIORNI: Record<string, Record<string, number>> = {
  '1A': { 'leg-press': 3, 'pull-up-ass': 4, 'leg-extension': 3, 'pulley-triangolo': 3, 'chest-press': 4, 'push-down': 3, plank: 3 },
  '1B': { 'affondi-indietro': 4, 'lat-prona': 4, 'leg-curl': 3, 'low-row': 3, 'push-up-ginocchia': 1, 'curl-manubri': 3, 'alzate-laterali': 2 },
  '2A': { 'hack-squat': 4, 'chin-up': 4, 'leg-curl-mono': 3, 'distensioni-manubri': 4 },
  '2B': { 'stacchi-rumeni': 4, 'dip-assistiti': 4, 'leg-ext-mono': 3, 'lat-monobraccio': 3 },
};
const fantasmaEsercizi = (k: string): Record<string, Serie[]> =>
  Object.fromEntries(Object.entries(GIORNI[k] ?? {}).map(([id, n]) => [id, vuote(n)]));

/** 10 chiuse della scheda 1 SENZA campo scheda (bp-1 §2). */
function chiuseS1(): Sessione[] {
  const date: [string, number, 'A' | 'B'][] = [
    ['2026-09-01', 1, 'A'], ['2026-09-03', 1, 'B'], ['2026-09-08', 2, 'A'], ['2026-09-10', 2, 'B'], ['2026-09-15', 3, 'A'],
    ['2026-09-17', 3, 'B'], ['2026-09-22', 4, 'A'], ['2026-09-24', 4, 'B'], ['2026-09-29', 5, 'A'], ['2026-10-01', 5, 'B'],
  ];
  return date.map(([data, settimana, giorno], i) => {
    const esercizi = giorno === 'A'
      ? { 'leg-press': [S(60, 12), S(70, 10), S(80, 8)], 'pull-up-ass': [S(-60, 8), S(-60, 8), S(-65, 10), S(-65, 10)], plank: x3(0, 30) }
      : { 'lat-prona': [S(30, 12), S(35, 10), S(40, 8), S(30, 14)], 'curl-manubri': [S(8, 10), S(6, 12), S(6, 12)] };
    const s = seduta({ data, settimana, giorno, scheda: 1, esercizi, seme: 'a' + String(i).padStart(6, '0') });
    delete (s as Partial<Sessione>).scheda;
    s.warm = { w0: true, w1: true };
    if (giorno === 'B') s.rt = { 'push-up-ginocchia': { reps: 30 + i, sec: 400 + i, start: null } };
    return s;
  });
}

/** 8 chiuse della scheda 2 con kg decimali e negativi, PT, note, luoghi. */
function chiuseS2(): Sessione[] {
  const date: [string, number, 'A' | 'B'][] = [
    ['2026-10-13', 1, 'A'], ['2026-10-15', 1, 'B'], ['2026-10-20', 2, 'A'], ['2026-10-22', 2, 'B'],
    ['2026-10-27', 3, 'A'], ['2026-10-29', 3, 'B'], ['2026-11-03', 4, 'A'], ['2026-11-05', 4, 'B'],
  ];
  return date.map(([data, settimana, giorno], i) => {
    const esercizi = giorno === 'A'
      ? { 'hack-squat': [S(10 + 2.5 * settimana, 6), S(10 + 2.5 * settimana, 6), S(10 + 2.5 * settimana, 6), S(12.5, 8)], 'chin-up': x3(-35, 5) }
      : { 'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 7), S(-30, 8)], 'stacchi-rumeni': x3(16 + settimana, 6) };
    const s = seduta({ data, settimana, giorno, scheda: 2, esercizi, seme: 'b' + String(i).padStart(6, '0') });
    s.warm = { w0: true, w1: true, stretch: i % 2 === 0 };
    s.luogoId = 'l' + String(1 + (i % 3));
    s.luogoNome = 'Palestra Prova ' + String(1 + (i % 3));
    if (i === 0) { s.pt = true; s.ptEx = { 'hack-squat': true }; }
    if (i === 1) s.ptEx = {};
    if (i % 3 === 0) s.note = 'nota di prova';
    if (i % 2 === 1) s.warmOpen = true;
    return s;
  });
}

function ricostruite(): Sessione[] {
  return [['2026-11-10', 'A'], ['2026-11-12', 'B']].map(([data, giorno]) => {
    const s = seduta({
      id: data + '-ric' + giorno, data: data!, settimana: 5, giorno: giorno!, scheda: 2, inizio: null,
      esercizi: giorno === 'A' ? { 'hack-squat': x3(20, 6) } : { 'dip-assistiti': x3(-30, 8) },
    });
    s.ricostruita = true;
    s.luogoNome = 'Palestra Prova 2';
    return s;
  });
}

/** 16 fantasmi della 1.0 (r.2259): aperti, vuoti, inizio null; 3 con luogo, uno subito dopo una chiusa (D3). */
function fantasmi(): Sessione[] {
  const date: [string, number, string][] = [
    ['2026-09-02', 1, '1B'], ['2026-09-04', 1, '1A'], ['2026-09-09', 2, '1B'], ['2026-09-16', 3, '1B'], ['2026-09-23', 4, '1B'],
    ['2026-09-30', 5, '1B'], ['2026-10-02', 5, '1A'], ['2026-10-14', 1, '2B'], ['2026-10-16', 1, '2A'], ['2026-10-21', 2, '2B'],
    ['2026-10-28', 3, '2B'], ['2026-11-04', 4, '2B'], ['2026-11-05', 4, '2B'], ['2026-11-06', 4, '2A'], ['2026-11-13', 5, '2A'],
    ['2026-11-20', 6, '2A'],
  ];
  return date.map(([data, settimana, k], i) => {
    const s = seduta({
      data, settimana, giorno: k.slice(1), scheda: Number(k[0]), inizio: null, chiusa: false,
      esercizi: fantasmaEsercizi(k), seme: 'f' + String(i).padStart(6, '0'),
    });
    s.fine = null;
    if (i % 2 === 0) s.warm = {};
    if (i < 3) { s.luogoId = 'l1'; s.luogoNome = 'Palestra Prova 1'; }
    if (i === 3) s.warmOpen = true;
    if (i === 4) s.ptEx = {};
    return s;
  });
}

/** La bozza abbandonata del 18/10: inizio valorizzato, 0 serie fatte, 6 valori scritti. */
function bozza(): Sessione {
  const s = seduta({
    data: '2026-10-18', settimana: 1, giorno: 'A', scheda: 2, inizio: istante('2026-10-18', '17:30'), chiusa: false,
    esercizi: { 'hack-squat': [S(10, 6, false), S(10, 6, false), S(10, 6, false), S(10, 6, false)], 'chin-up': [S(-35, 5, false), S(-35, 5, false), S(null, null, false)] },
    seme: 'bozza01',
  });
  s.fine = null;
  return s;
}

export const LUOGHI = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: 'l' + String(n), nome: 'Palestra Prova ' + String(n) })),
  { id: 'l7', nome: 'Palestra Prova 7', lat: 45.1, lng: 9.2 },
];

const SCHEDA_CALCOLATA = { id: 2, giorni: [{ id: 'A', nome: 'Giorno A', esercizi: [{ id: 'hack-squat', serie: 4, target: [{ kg: 22.5, rip: 6, ripMax: null, max: false }] }] }] };

/** Mescola in modo deterministico (l'array reale non è ordinato, D7). */
function mescola<T>(xs: T[], seme: number): T[] {
  const r = mulberry32(seme), out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** bp-1 §18: 20 chiuse (10 S1 senza scheda, 8 S2, 2 ricostruite), 16 fantasmi (3 con luogo), 1 bozza, scheda calcolata
 *  finta in radice, note {}, resoconto '', array non ordinato. */
export function statoV3Tipico(): StatoV3 {
  const sessioni = [...chiuseS1(), ...chiuseS2(), ...ricostruite(), ...fantasmi(), bozza()];
  return statoV3(mescola(sessioni, 7), { luoghi: structuredClone(LUOGHI), pref: { geo: true }, note: {}, resoconto: '', scheda: SCHEDA_CALCOLATA as unknown as StatoV3['scheda'] });
}

/** storico.json della 1.0 (r.1797–1808, INV-248): v:2, aggiornato, scheda calcolata, 20 chiuse, luoghi senza coordinate. */
export function storicoV2Tipico(): Record<string, unknown> {
  const chiuse = [...chiuseS1(), ...chiuseS2(), ...ricostruite()];
  return {
    v: 2, aggiornato: '2026-11-20T17:00:00.000Z', scheda: SCHEDA_CALCOLATA, sessioni: chiuse,
    luoghi: LUOGHI.map((l) => ({ id: l.id, nome: l.nome })),
  };
}

/** palestra_dati_v1 (bozza multi-file): niente v, sedute senza id o giorno, campi extra, scheda dell'utente. */
export function bozzaV1(): Record<string, unknown> {
  return {
    sessioni: [
      { id: 'vecchia-1', data: '2026-08-20', chiusa: true, esercizi: { 'leg-press': [S(50, 10), S(55, 8)] }, extra: 'campo extra' },
      { data: '2026-08-22', chiusa: true, esercizi: { 'leg-press': [S(55, 10)] } },
      { id: 'vecchia-3', data: '2026-08-24', giorno: 'B', chiusa: false, esercizi: {} },
    ],
    scheda: { giorni: [{ id: 'A', esercizi: [{ id: 'leg-press', n: 'Leg Press' }] }] },
    luoghi: [],
  };
}

export interface Ambiente {
  idb: IDBFactory;
  storage: StorageFinto;
  ora: { t: number };
  d: DipendenzeArchivio;
}

/** IDB finto NUOVO (new IDBFactory()), Storage finto, orologio fermo su ADESSO. */
export function ambiente(o: { iniziale?: Record<string, string>; ora?: number; idb?: IDBFactory; d?: Partial<DipendenzeArchivio> } = {}): Ambiente {
  const idb = o.idb ?? new IDBFactory();
  const storage = creaStorageFinto(o.iniziale ?? {});
  const ora = { t: o.ora ?? ADESSO };
  const d: DipendenzeArchivio = {
    idb, storage, catalogo, adesso: () => ora.t, versioneApp: 'prova', schedaAttivaId: () => 2,
    persistenzaStorage: null, installata: false, timeoutMs: 2000, ...o.d,
  };
  return { idb, storage, ora, d };
}

export interface Aperto { archivio: Archivio; rapporto: RapportoAvvio; eventi: EventoArchivio[] }

export async function apri(a: Ambiente, opz?: Parameters<typeof apriArchivio>[1]): Promise<Aperto> {
  const { archivio, rapporto } = await apriArchivio(a.d, opz);
  const eventi: EventoArchivio[] = [];
  archivio.ascolta((e) => { eventi.push(e); });
  return { archivio, rapporto, eventi };
}

/** Legge uno store di un IDB finto senza passare dall'app. */
export async function leggiStore(idb: IDBFactory, store: 'kv' | 'snapshot' | 'legacy'): Promise<Record<string, unknown>> {
  const db = await new Promise<IDBDatabase>((ok, ko) => {
    const r = idb.open('ironhorse_barcellona40', 1);
    r.onupgradeneeded = () => {
      for (const s of ['kv', 'snapshot', 'legacy']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => { ok(r.result); };
    r.onerror = () => { ko(r.error ?? new Error('apertura')); };
  });
  const out: Record<string, unknown> = {};
  await new Promise<void>((ok, ko) => {
    const t = db.transaction(store, 'readonly');
    const o = t.objectStore(store);
    const c = o.openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (cur) { out[cur.key as string] = cur.value; cur.continue(); }
    };
    t.oncomplete = () => { ok(); };
    t.onabort = () => { ko(t.error ?? new Error('lettura')); };
  });
  db.close();
  return out;
}

/** Scrive a mano in uno store (per corrompere o seminare). */
export async function scriviStore(idb: IDBFactory, store: 'kv' | 'snapshot' | 'legacy', valori: Record<string, unknown>): Promise<void> {
  const db = await new Promise<IDBDatabase>((ok, ko) => {
    const r = idb.open('ironhorse_barcellona40', 1);
    r.onupgradeneeded = () => {
      for (const s of ['kv', 'snapshot', 'legacy']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => { ok(r.result); };
    r.onerror = () => { ko(r.error ?? new Error('apertura')); };
  });
  await new Promise<void>((ok, ko) => {
    const t = db.transaction(store, 'readwrite');
    for (const [k, v] of Object.entries(valori)) t.objectStore(store).put(v, k);
    t.oncomplete = () => { ok(); };
    t.onabort = () => { ko(t.error ?? new Error('scrittura')); };
  });
  db.close();
}

/**
 * Guasto simulato dei commit: le prossime `volte` transazioni readwrite che toccano 'kv' lanciano il DOMException dato
 * (QuotaExceededError → quota, InvalidStateError → connessione persa). Restituisce la spia (restoreMocks la toglie).
 */
export function guastaCommit(nome: 'QuotaExceededError' | 'InvalidStateError', volte = Infinity): { chiamate: () => number } {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const originale = FDBDatabase.prototype.transaction;
  let n = 0;
  vi.spyOn(FDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, stores, modo, opz) {
    const elenco = typeof stores === 'string' ? [stores] : [...stores];
    if (modo === 'readwrite' && elenco.includes('kv') && n < volte) {
      n++;
      throw new DOMException('guasto simulato', nome);
    }
    return originale.call(this, stores, modo, opz);
  });
  return { chiamate: () => n };
}

/** Spia su ogni transazione aperta (stores, modo, durability). */
export function spiaTransazioni(): { stores: string[]; modo: IDBTransactionMode | undefined; durability: string | undefined }[] {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const originale = FDBDatabase.prototype.transaction;
  const log: { stores: string[]; modo: IDBTransactionMode | undefined; durability: string | undefined }[] = [];
  vi.spyOn(FDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, stores, modo, opz) {
    log.push({ stores: typeof stores === 'string' ? [stores] : [...stores], modo, durability: opz?.durability });
    return originale.call(this, stores, modo, opz);
  });
  return log;
}

/** Aspetta che la coda dei commit e i task di fake-indexeddb si svuotino. */
export async function quiete(archivio: Archivio): Promise<void> {
  await archivio.flush();
  await new Promise((r) => setImmediate(r));
}
