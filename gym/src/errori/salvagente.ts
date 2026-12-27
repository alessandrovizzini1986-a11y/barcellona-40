/* Salvagente (bp-5 §7.3): export grezzo d'emergenza quando l'app non parte o una vista non si disegna e anche l'export
   normale fallisce. Nessuna dipendenza dal resto dell'app (niente Archivio, niente dominio): legge solo le chiavi
   CHIAVI_SALVAGENTE di localStorage (MAI l'intero localStorage: l'origine è condivisa con altre app) e, in sola
   lettura e con un tempo massimo, stato, meta e snapshot di IndexedDB. MAI i segreti né la diagnostica.
   Il file lo riconosce la pipeline d'import (formato 'ironhorse-salvagente', bp-1 formati.ts). */
import { COSTANTI, IDB } from '../costanti.ts';
import { consegnaFile, creaPonte } from '../nativo/ponte.ts';
import { annota, tenta } from './diagnostica.ts';

export const CHIAVI_SALVAGENTE = ['gym_v1', 'gym_v1_bak', 'palestra_dati_v1', 'gym_timer_v1', 'gym_voce', 'gym_noauto', 'gym_tut_v1'] as const;

export interface Salvagente {
  formato: 'ironhorse-salvagente'; v: 1; creatoIl: string; app: string; motivo: string;
  localStorage: Record<string, string | null>;
  idb: { stato?: unknown; meta?: unknown; snapshot?: unknown[] } | { errore: string };
}

const ATTESA_IDB_MS = 3000;
/** La versione dell'app non è raggiungibile da qui senza dipendenze: si scrive chi ha prodotto il file. */
const APP = 'IronHorse 2';

const messaggio = (e: unknown): string => (e instanceof Error ? e.name + ': ' + e.message : String(e));
const comeErrore = (e: unknown): Error => (e instanceof Error ? e : new Error(messaggio(e)));

function richiesta<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, ko) => {
    r.onsuccess = () => { ok(r.result); };
    r.onerror = () => { ko(r.error ?? new Error('lettura IndexedDB non riuscita')); };
  });
}

/** Apre il database SENZA crearlo: se non esiste, onupgradeneeded annulla l'apertura. */
function leggiIdb(idb: IDBFactory): Promise<Salvagente['idb']> {
  return new Promise((ok, ko) => {
    let r: IDBOpenDBRequest;
    try {
      r = idb.open(IDB.nome);
    } catch (e) {
      ko(comeErrore(e));
      return;
    }
    r.onupgradeneeded = () => { r.transaction?.abort(); };
    r.onerror = () => { ok({ errore: 'database IronHorse assente o non apribile' }); };
    r.onblocked = () => { ok({ errore: 'database bloccato da un\'altra finestra' }); };
    r.onsuccess = () => {
      const db = r.result;
      const fuori = (): void => { tenta('salvagente.chiudi', () => { db.close(); }); };
      const stores = [IDB.store.kv, IDB.store.snapshot].filter((s) => db.objectStoreNames.contains(s));
      if (!stores.length) { fuori(); ok({}); return; }
      let t: IDBTransaction;
      try {
        t = db.transaction(stores, 'readonly');
      } catch (e) {
        fuori();
        ko(comeErrore(e));
        return;
      }
      const letture: Promise<void>[] = [];
      const out: { stato?: unknown; meta?: unknown; snapshot?: unknown[] } = {};
      if (stores.includes(IDB.store.kv)) {
        const kv = t.objectStore(IDB.store.kv);
        letture.push(richiesta(kv.get(IDB.kv.stato)).then((v) => { if (v !== undefined) out.stato = v; }));
        letture.push(richiesta(kv.get(IDB.kv.meta)).then((v) => { if (v !== undefined) out.meta = v; }));
      }
      if (stores.includes(IDB.store.snapshot)) {
        letture.push(richiesta(t.objectStore(IDB.store.snapshot).getAll()).then((v) => { out.snapshot = v; }));
      }
      Promise.all(letture).then(() => { fuori(); ok(out); }, (e: unknown) => { fuori(); ko(comeErrore(e)); });
    };
  });
}

export async function raccogliSalvagente(motivo: string, idb: IDBFactory | null, storage: Storage | null,
  timeoutMs: number = ATTESA_IDB_MS): Promise<Salvagente> {
  const ls: Record<string, string | null> = {};
  for (const k of CHIAVI_SALVAGENTE) {
    ls[k] = storage ? tenta('salvagente.localStorage', () => storage.getItem(k), 'avviso') ?? null : null;
  }
  let dati: Salvagente['idb'];
  if (!idb) dati = { errore: 'IndexedDB non disponibile' };
  else {
    let h: ReturnType<typeof setTimeout> | undefined;
    const scaduto = new Promise<Salvagente['idb']>((ok) => {
      h = setTimeout(() => { ok({ errore: 'IndexedDB non risponde (' + String(timeoutMs) + ' ms)' }); }, timeoutMs);
    });
    try {
      dati = await Promise.race([leggiIdb(idb), scaduto]);
    } catch (e) {
      annota('avviso', 'salvagente', e);
      dati = { errore: messaggio(e) };
    } finally {
      clearTimeout(h);
    }
  }
  return { formato: 'ironhorse-salvagente', v: 1, creatoIl: new Date().toISOString(), app: APP, motivo, localStorage: ls, idb: dati };
}

const due = (n: number): string => String(n).padStart(2, '0');

/** <a download> diretto, in chiaro (in emergenza conta recuperare), revoca dell'URL dopo 60 s. Nell'app Android (ponte
 *  presente), dove <a download> non funziona, il file passa dal ponte come ogni altro (cartella Download, poi foglio di
 *  condivisione) e la funzione dice com'è andata, per chi ha un messaggio da dare; se il guscio non lo consegna (o non
 *  dichiara la capacità «file») LANCIA, senza <a download> (chi chiama è sotto tentaAsync o s.esegui).
 *  null = è partito il download del browser. */
export function scaricaSalvagente(s: Salvagente, doc: Document = document): 'salvato' | 'proposto' | null {
  const d = new Date();
  const nome = 'ironhorse-salvagente-' + String(d.getFullYear()) + '-' + due(d.getMonth() + 1) + '-' + due(d.getDate()) + '.json';
  const testo = JSON.stringify(s, null, 1);
  const ponte = creaPonte(doc.defaultView ?? globalThis);
  if (ponte.presente) {
    const nativo = consegnaFile(ponte, nome, 'application/json', new TextEncoder().encode(testo));
    if (nativo === null) throw new Error('salvagente: consegna nativa non riuscita');
    return nativo;
  }
  const url = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = nome;
  a.hidden = true;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { URL.revokeObjectURL(url); }, COSTANTI.revocaUrlMs);
  return null;
}
