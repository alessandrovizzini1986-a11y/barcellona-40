/* Semina e lettura dei dati nel browser senza codice dell'app (contratto §7.4, bp-5 §9.6). Dati solo sintetici. */
import type { Page } from '@playwright/test';
import { CHIAVI_LS, IDB } from '../../src/costanti.ts';
import type { Meta } from '../../src/types.ts';

/** Le chiavi di «guida già vista» (D-T1, D-T2): gym_tut_v1 della 1.0 e quelle dello Spotlight Tour, atleta e trainer.
 *  Scritte a '1' prima di aprire l'app, il tour non parte da solo negli E2E che non lo riguardano. */
export const CHIAVI_TOUR = [CHIAVI_LS.tutorial, CHIAVI_LS.tourAtleta, CHIAVI_LS.tourTrainer, CHIAVI_LS.novitaTrainer,
  // 3.0: negli E2E che non la riguardano «Inizia» apre l'elenco di sempre, non «una serie alla volta»
  CHIAVI_LS.elenco] as const;

const GUARDIA = 'ih-e2e-mirror-seminato';

/** Prima navigazione: scrive gym_v1 (formato 1.0) una sola volta per scheda del browser (guardia in sessionStorage),
 *  così l'app esercita la migrazione vera e le ricariche successive vedono ciò che l'app ha scritto. */
export async function seminaMirror(page: Page, statoV3: object): Promise<void> {
  await page.addInitScript(([chiave, testo, guardia]) => {
    if (sessionStorage.getItem(guardia) === null) {
      localStorage.setItem(chiave, testo);
      sessionStorage.setItem(guardia, '1');
    }
  }, [CHIAVI_LS.dati, JSON.stringify(statoV3), GUARDIA] as const);
}

/** Meta v4 minimo e coerente per uno stato seminato. */
export function metaDiProva(adesso: number, patch: Partial<Meta> = {}): Meta {
  return {
    schema: 4, rev: 1, creatoIl: adesso, aggiornatoIl: adesso, origine: 'nuovo', noAutoRipristino: false,
    anelli: [null, null, null, null, null], registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [],
    firmaMirrorAdottato: null, ...patch,
  };
}

/**
 * Scrive Stato e Meta v4 (e i segreti, se dati) in IDB da una pagina statica della stessa origine (manifest.json),
 * senza codice dell'app. Meta mancante → metaDiProva(Date.now()) con le chiavi di `meta` sopra.
 */
export async function seminaIDB(page: Page, stato: unknown, meta?: object, segreti?: object): Promise<void> {
  await page.goto('manifest.json');
  const m = { ...metaDiProva(Date.now()), ...meta };
  await page.evaluate(async ([nome, versione, store, kv, valori]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open(nome, versione);
      r.onupgradeneeded = () => { for (const s of store) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => { ok(r.result); };
      r.onerror = () => { ko(r.error ?? new Error('apertura IDB fallita')); };
    });
    await new Promise<void>((ok, ko) => {
      const t = db.transaction('kv', 'readwrite');
      const o = t.objectStore('kv');
      o.put(valori.stato, kv.stato);
      o.put(valori.meta, kv.meta);
      if (valori.segreti !== null) o.put(valori.segreti, kv.segreti);
      t.oncomplete = () => { ok(); };
      t.onabort = () => { ko(t.error ?? new Error('scrittura IDB annullata')); };
    });
    db.close();
  }, [IDB.nome, IDB.versione, Object.values(IDB.store), IDB.kv, { stato, meta: m, segreti: segreti ?? null }] as const);
}

/** Legge il contenuto di kv. Se il database non esiste non lo crea (l'apertura viene annullata) e dà tutto null. */
export async function leggiIDB(page: Page): Promise<{ stato: unknown; meta: unknown; segreti: unknown; diagnostica: unknown }> {
  return page.evaluate(async ([nome, versione, kv]) => {
    const vuoto = { stato: null, meta: null, segreti: null, diagnostica: null };
    const db = await new Promise<IDBDatabase | null>((ok) => {
      const r = indexedDB.open(nome, versione);
      r.onupgradeneeded = () => { r.transaction?.abort(); };
      r.onsuccess = () => { ok(r.result); };
      r.onerror = () => { ok(null); };
    });
    if (db === null) return vuoto;
    if (!db.objectStoreNames.contains('kv')) { db.close(); return vuoto; }
    const leggi = (o: IDBObjectStore, k: string): Promise<unknown> => new Promise((ok, ko) => {
      const r = o.get(k);
      r.onsuccess = () => { ok(r.result ?? null); };
      r.onerror = () => { ko(r.error ?? new Error('lettura IDB fallita')); };
    });
    const o = db.transaction('kv', 'readonly').objectStore('kv');
    const [stato, meta, segreti, diagnostica] = await Promise.all([kv.stato, kv.meta, kv.segreti, kv.diagnostica].map((k) => leggi(o, k)));
    db.close();
    return { stato, meta, segreti, diagnostica };
  }, [IDB.nome, IDB.versione, IDB.kv] as const);
}

/** Nomi dei database IndexedDB dell'origine (indexedDB.databases()). */
export async function databasi(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name ?? ''));
}

/** URL di tutte le richieste in tutte le cache dell'origine. */
export async function chiaviCache(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const out: string[] = [];
    for (const nome of await caches.keys()) for (const r of await (await caches.open(nome)).keys()) out.push(r.url);
    return out;
  });
}
