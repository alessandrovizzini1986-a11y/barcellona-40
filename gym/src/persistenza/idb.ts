/* IndexedDB (bp-1 §8): database ironhorse_barcellona40 v1, store kv / snapshot / legacy. Ogni salvataggio è UNA
   transazione readwrite con controllo della revisione (meta.rev); il successo vale solo su `complete`. La fabbrica è
   iniettata (indexedDB nel browser, fake-indexeddb nei test). Nessuna logica dei dati qui: solo struttura e I/O. */
import type { DepositoKv, Meta, Snapshot, Stato, TipoErroreIDB, VoceLegacy } from '../types.ts';
import { IDB } from '../costanti.ts';
import { annota, tenta } from '../errori/diagnostica.ts';

export class ErroreIDB extends Error {
  readonly tipo: TipoErroreIDB;
  constructor(tipo: TipoErroreIDB, messaggio: string, causa?: unknown) {
    super(messaggio, causa === undefined ? undefined : { cause: causa });
    this.name = 'ErroreIDB';
    this.tipo = tipo;
  }
}

export class ErroreConflitto extends ErroreIDB {
  constructor() {
    super('conflitto', 'Un\'altra finestra di IronHorse ha salvato nel frattempo.');
    this.name = 'ErroreConflitto';
  }
}

export interface OpzioniApertura { fabbrica: IDBFactory; timeoutMs: number; suVersionchange: () => void; suBloccato: () => void }

const nomeErrore = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string'
  ? (e as { name: string }).name : '');
const messaggioErrore = (e: unknown): string => (e instanceof Error || (typeof e === 'object' && e !== null && typeof (e as { message?: unknown }).message === 'string')
  ? (e as { message: string }).message : String(e));

/** QuotaExceededError → quota; InvalidStateError o UnknownError «lost/server» (Safari) → connessione-persa. */
export function classificaErrore(e: unknown): TipoErroreIDB {
  if (e instanceof ErroreIDB) return e.tipo;
  const nome = nomeErrore(e);
  if (nome === 'QuotaExceededError') return 'quota';
  if (nome === 'InvalidStateError') return 'connessione-persa';
  if (nome === 'UnknownError' && /lost|server/i.test(messaggioErrore(e))) return 'connessione-persa';
  if (nome === 'TimeoutError') return 'timeout';
  return 'altro';
}

const daErrore = (e: unknown, cosa: string): ErroreIDB =>
  (e instanceof ErroreIDB ? e : new ErroreIDB(classificaErrore(e), cosa + ': ' + messaggioErrore(e), e));

/** bp-1 §8.2: struttura a cascata in onupgradeneeded, versionchange e blocked gestiti, timeout (WebKit 226547). */
export function apriDB(o: OpzioniApertura): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    let finito = false;
    let req: IDBOpenDBRequest;
    try {
      req = o.fabbrica.open(IDB.nome, IDB.versione);
    } catch (e) {
      ko(new ErroreIDB('non-disponibile', 'IndexedDB non si apre: ' + messaggioErrore(e), e));
      return;
    }
    const timer = setTimeout(() => {
      if (finito) return;
      finito = true;
      ko(new ErroreIDB('timeout', 'IndexedDB non ha risposto in ' + String(o.timeoutMs) + ' ms.'));
    }, o.timeoutMs);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      try {
        if (ev.oldVersion < 1) {
          db.createObjectStore(IDB.store.kv);
          db.createObjectStore(IDB.store.snapshot);
          db.createObjectStore(IDB.store.legacy);
        }
      } catch (e) {
        // La transazione di versione può essere già finita quando l'evento arriva: Chromium 113 (le WebView vecchie) la
        // annulla dopo 60 s senza risposta dalla pagina, e createObjectStore lancia InvalidStateError. Da qui non deve
        // uscire: sarebbe un errore non gestito, col toast d'errore globale a chi non ha fatto niente. L'apertura
        // fallisce con onerror (o col timeout) e l'archivio parte dalla copia locale. abort(): se la transazione è
        // ancora viva, mai un database di versione 1 senza i suoi store.
        annota('avviso', 'idb.struttura', e);
        tenta('idb.struttura', () => { req.transaction?.abort(); });
      }
    };
    req.onblocked = () => { o.suBloccato(); };
    req.onsuccess = () => {
      const db = req.result;
      if (finito) { db.close(); return; }          // connessione tardiva dopo il timeout: si chiude subito
      finito = true;
      clearTimeout(timer);
      db.onversionchange = () => { db.close(); o.suVersionchange(); };
      ok(db);
    };
    req.onerror = () => {
      if (finito) return;
      finito = true;
      clearTimeout(timer);
      ko(daErrore(req.error, 'Apertura di IndexedDB fallita'));
    };
  });
}

export interface PayloadCommit {
  revAttesa: number; stato: Stato; meta: Meta;
  /** C-07: al massimo 2 (pre e post nella STESSA transazione). */
  snapshot?: readonly { chiave: `bak_${0 | 1 | 2 | 3 | 4}`; valore: Snapshot }[];
  legacy?: VoceLegacy[]; durability: 'strict' | 'default';
}

const revSuDisco = (m: unknown): number =>
  (typeof m === 'object' && m !== null && typeof (m as { rev?: unknown }).rev === 'number' ? (m as { rev: number }).rev : 0);

/** Una transazione, controllo di meta.rev, successo solo su complete; una richiesta fallita annulla tutto.
 *  Le put partono SUBITO dopo il get di meta, nello stesso passo sincrono: le richieste di una transazione si eseguono
 *  in ordine (il get legge la meta di prima), la put clona il valore adesso (bp-1 §8.3: ciò che si scrive è quello
 *  preparato, non lo stato vivo di un task dopo) e su conflitto t.abort() le annulla tutte. */
export function commit(db: IDBDatabase, p: PayloadCommit): Promise<void> {
  return new Promise((ok, ko) => {
    const snapshot = p.snapshot ?? [], legacy = p.legacy ?? [];
    if (snapshot.length > 2) { ko(new ErroreIDB('altro', 'Al massimo due snapshot per commit.')); return; }
    const [primo, secondo] = snapshot;
    if (primo && secondo && primo.chiave === secondo.chiave) {
      ko(new ErroreIDB('altro', 'Due snapshot nella stessa chiave ' + primo.chiave + ': il secondo cancellerebbe il primo.'));
      return;
    }
    const stores: string[] = [IDB.store.kv];
    if (snapshot.length) stores.push(IDB.store.snapshot);
    if (legacy.length) stores.push(IDB.store.legacy);
    let t: IDBTransaction;
    try {
      t = db.transaction(stores, 'readwrite', { durability: p.durability });
    } catch (e) {
      ko(daErrore(e, 'Transazione non aperta'));
      return;
    }
    let conflitto = false;
    let errore: unknown = null;
    t.oncomplete = () => { ok(); };
    t.onabort = () => {
      if (conflitto) ko(new ErroreConflitto());
      else ko(daErrore(errore ?? t.error ?? new Error('transazione annullata'), 'Salvataggio non riuscito'));
    };
    try {
      const kv = t.objectStore(IDB.store.kv);
      const r = kv.get(IDB.kv.meta);
      r.onsuccess = () => {
        if (revSuDisco(r.result) !== p.revAttesa) { conflitto = true; t.abort(); }   // un'altra finestra ha scritto
      };
      kv.put(p.stato, IDB.kv.stato);
      kv.put(p.meta, IDB.kv.meta);
      for (const s of snapshot) t.objectStore(IDB.store.snapshot).put(s.valore, s.chiave);
      for (const l of legacy) {
        const lg = t.objectStore(IDB.store.legacy), g = lg.getKey(l.chiave);
        g.onsuccess = () => {                                     // write-once senza add(): niente abort su chiave esistente
          if (g.result !== undefined) return;
          try { lg.put(l, l.chiave); } catch (e) { errore = e; t.abort(); }
        };
      }
    } catch (e) {
      errore = e;
      t.abort();
    }
  });
}

function leggi<T>(db: IDBDatabase, store: string, chiavi: readonly string[]): Promise<T[]> {
  return new Promise((ok, ko) => {
    let t: IDBTransaction;
    try {
      t = db.transaction(store, 'readonly');
    } catch (e) {
      ko(daErrore(e, 'Lettura non aperta'));
      return;
    }
    const o = t.objectStore(store);
    const out: T[] = [];
    chiavi.forEach((k, i) => {
      const r = o.get(k);
      r.onsuccess = () => { out[i] = r.result as T; };
    });
    t.oncomplete = () => { ok(out); };
    t.onabort = () => { ko(daErrore(t.error ?? new Error('lettura annullata'), 'Lettura non riuscita')); };
  });
}

export async function leggiStatoEMeta(db: IDBDatabase): Promise<{ stato: unknown; meta: unknown }> {
  const [stato, meta] = await leggi<unknown>(db, IDB.store.kv, [IDB.kv.stato, IDB.kv.meta]);
  return { stato, meta };
}

export async function leggiSnapshot(db: IDBDatabase, slot: number): Promise<unknown> {
  const [v] = await leggi<unknown>(db, IDB.store.snapshot, ['bak_' + String(slot)]);
  return v;
}

export async function leggiLegacy(db: IDBDatabase, chiave: string): Promise<VoceLegacy | undefined> {
  const [v] = await leggi<VoceLegacy | undefined>(db, IDB.store.legacy, [chiave]);
  return v;
}

const CHIAVI_KV_LIBERE: readonly string[] = [IDB.kv.diagnostica, IDB.kv.segreti];

/** Accesso grezzo alle sole chiavi 'diagnostica' e 'segreti' dello store kv: mai stato, meta, snapshot. */
export function depositoKv(db: IDBDatabase): DepositoKv {
  const controlla = (chiave: string): void => {
    if (!CHIAVI_KV_LIBERE.includes(chiave)) throw new Error('depositoKv: chiave non ammessa «' + chiave + '»');
  };
  return {
    async leggi(chiave) {
      controlla(chiave);
      const [v] = await leggi<unknown>(db, IDB.store.kv, [chiave]);
      return v;
    },
    scrivi(chiave, valore) {
      return new Promise((ok, ko) => {
        controlla(chiave);
        let t: IDBTransaction;
        try {
          t = db.transaction(IDB.store.kv, 'readwrite');
          t.objectStore(IDB.store.kv).put(valore, chiave);
        } catch (e) {
          ko(daErrore(e, 'Scrittura non riuscita'));
          return;
        }
        t.oncomplete = () => { ok(); };
        t.onabort = () => { ko(daErrore(t.error ?? new Error('scrittura annullata'), 'Scrittura non riuscita')); };
      });
    },
  };
}
