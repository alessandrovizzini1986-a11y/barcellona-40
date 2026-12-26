/* Logica del service worker (contratto §3.7, bp-2 §5) con dipendenze iniettate: si prova in Vitest con una cache finta.
   Solo tipi comuni a DOM e WebWorker (CacheStorage, Request, Response, URL, fetch): niente self, clients, eventi, che
   restano in sw.ts. Importa solo da sw/ e pwa/messaggi.ts, nemmeno tipi da altrove (C-02). Nessun log: gli URL delle
   navigazioni del trainer contengono la chiave nel frammento (bp-2 §2.11). */
import type { MessaggioAlSW } from '../pwa/messaggi.ts';

export const PREFISSO_PRECACHE = 'ironhorse-precache-';
/** Non versionata: sopravvive agli aggiornamenti. Contiene solo la busta cifrata (mai dati in chiaro). */
export const CACHE_DATI = 'ironhorse-dati';
/** 'gym-' = cache della 1.0 (gym-v34…). Mai le cache delle altre app dello stesso dominio (INV-244). */
export const PREFISSI_NOSTRI = ['gym-', 'ironhorse-'] as const;
/** C-23: la navigazione è cache-first e non ha attese; resta solo quella dei dati. */
export const ATTESA_RETE_DATI_MS = 6000;
export const FILE_DATI = ['storico.enc.json', 'storico.json'] as const;
/** Fuori dal service worker: lì stanno il file dell'app Android e versione.json (build/precache.ts li esclude). */
export const CARTELLA_APP = 'app/';
export const INTESTAZIONE_REV = 'X-IH-Rev';
/** 'rete' | 'cache': la pagina dice «copia salvata, non aggiornata» quando vale 'cache'. */
export const INTESTAZIONE_ORIGINE = 'X-IH-Origine';

export type ClasseRichiesta = 'navigazione' | 'precache' | 'dati';

export interface DipSW {
  caches: CacheStorage;
  fetch: typeof fetch;
  scope: URL;
  /** percorso relativo allo scope → rev */
  precache: ReadonlyMap<string, string>;
  /** nome della cache di questa versione (PREFISSO_PRECACHE + versione) */
  cachePrecache: string;
  online: () => boolean;
  sha16: (b: ArrayBuffer) => Promise<string>;
}

/** Percorso relativo allo scope ('' per la radice), senza query né frammento. */
const relativo = (url: URL, scope: URL): string => url.pathname.slice(scope.pathname.length);

export function classifica(url: URL, metodo: string, modo: RequestMode, scope: URL, precache: ReadonlySet<string>): ClasseRichiesta | null {
  if (metodo !== 'GET') return null;
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return null;   // fuori scope: passa
  const rel = relativo(url, scope);
  // app/: il file dell'app Android e versione.json. Mai dalla cache, nemmeno come navigazione: chi apre il link per
  // scaricare l'app riceverebbe la shell al posto del file
  if (rel.startsWith(CARTELLA_APP)) return null;
  if (modo === 'navigate') return 'navigazione';
  if ((FILE_DATI as readonly string[]).includes(rel)) return 'dati';
  if (precache.has(rel)) return 'precache';
  return null;                                                    // og-*.jpg, file sconosciuti: fa da sé il browser
}

/** ?trainer, #k=… e i percorsi sconosciuti finiscono sulla shell; trainer.html resta trainer.html. */
export function chiaveNavigazione(rel: string, precache: ReadonlySet<string>): string {
  if (rel === '' || rel === 'index.html') return 'index.html';
  return precache.has(rel) ? rel : 'index.html';
}

export function daCancellare(nome: string, correnti: { precache: string; dati: string }): boolean {
  if (nome === correnti.precache || nome === correnti.dati) return false;
  return PREFISSI_NOSTRI.some((p) => nome.startsWith(p));
}

/** Ricostruisce la risposta se è redirected o se servono intestazioni in più (WebKit 190041); altrimenti la stessa. */
export async function pulisci(r: Response, extra?: Record<string, string>): Promise<Response> {
  if (!r.redirected && !extra) return r;
  const h = new Headers(r.headers);
  if (extra) for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: h });
}

export function conTimeout<T>(p: Promise<T>, ms: number,
  pianifica: (f: () => void, ms: number) => unknown = (f, t) => setTimeout(f, t)): Promise<T> {
  return new Promise<T>((ok, ko) => {
    pianifica(() => { ko(new Error('Rete troppo lenta')); }, ms);
    p.then(ok, ko);
  });
}

/** put() che non lancia: una quota piena in esercizio non deve far perdere la risposta di rete (bp-2 §5.7). */
async function metti(c: Cache, chiave: string, r: Response): Promise<boolean> {
  try {
    await c.put(chiave, r);
    return true;
  } catch {
    return false;
  }
}

export function eMessaggio(m: unknown): m is MessaggioAlSW {
  if (typeof m !== 'object' || m === null) return false;
  const tipo = (m as { tipo?: unknown }).tipo;
  return tipo === 'SKIP_WAITING' || tipo === 'versione';
}

/* ───────────────────── install: incrementale e verificato (bp-2 §5.2) ───────────────────── */

async function cercaInVecchie(d: DipSW, vecchie: readonly string[], url: string, rev: string): Promise<Response | null> {
  for (const nome of vecchie) {
    const r = await (await d.caches.open(nome)).match(url);
    if (r && r.headers.get(INTESTAZIONE_REV) === rev) return r;
  }
  return null;
}

/** Primo tentativo dalla cache HTTP solo al primo install (la pagina ha appena scaricato quei file); negli
 *  aggiornamenti 'reload'. Se il contenuto non torna con la rev, secondo tentativo con ?ih=rev senza cache. */
async function scaricaVerificato(d: DipSW, url: string, rev: string, primoInstall: boolean): Promise<Response> {
  const secondo = new URL(url);
  secondo.searchParams.set('ih', rev);
  const tentativi: [string, RequestCache][] = [[url, primoInstall ? 'default' : 'reload'], [secondo.href, 'no-store']];
  for (const [u, cache] of tentativi) {
    const r = await d.fetch(u, { cache, credentials: 'same-origin' });
    if (!r.ok) continue;
    const corpo = await r.arrayBuffer();
    if (await d.sha16(corpo) !== rev) continue;
    const h = new Headers({ [INTESTAZIONE_REV]: rev });
    const tipo = r.headers.get('Content-Type');
    if (tipo !== null) h.set('Content-Type', tipo);
    return new Response(corpo, { status: 200, statusText: 'OK', headers: h });
  }
  throw new Error('Precache: file con contenuto diverso dalla versione attesa');
}

async function aGruppi<T>(voci: readonly T[], n: number, fn: (v: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < voci.length; i += n) await Promise.all(voci.slice(i, i + n).map(fn));
}

/** Riempie la cache di questa versione. Lancia se un file non si verifica: il browser riproverà e si resta coerenti
 *  sulla versione precedente (bp-2 §5.7). */
export async function installa(d: DipSW, primoInstall: boolean): Promise<void> {
  const nuova = await d.caches.open(d.cachePrecache);
  const vecchie = (await d.caches.keys()).filter((k) => k.startsWith(PREFISSO_PRECACHE) && k !== d.cachePrecache);
  await aGruppi([...d.precache], 4, async ([rel, rev]) => {
    const url = new URL(rel, d.scope).href;
    const gia = await nuova.match(url);
    if (gia && gia.headers.get(INTESTAZIONE_REV) === rev) return;      // install ripreso dopo un'interruzione
    const r = (await cercaInVecchie(d, vecchie, url, rev)) ?? (await scaricaVerificato(d, url, rev, primoInstall));
    await nuova.put(url, r);
  });
}

/* ───────────────────── fetch (bp-2 §5.4, C-23, C-44) ───────────────────── */

export function paginaOffline(): Response {
  const html = '<!doctype html><html lang="it"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>IronHorse</title></head>'
    + '<body><p>IronHorse non è ancora disponibile offline: aprila una volta con la rete.</p></body></html>';
  return new Response(html, { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/** Cache-first, senza attese di rete (C-23): la coppia HTML + asset di una versione è coerente; la freschezza la danno
 *  il controllo d'aggiornamento del browser e il banner. Chiavi senza query né frammento (#k=… non entra mai). */
export async function navigazione(req: Request, url: URL, d: DipSW): Promise<Response> {
  const chiavi = new Set(d.precache.keys());
  const cache = await d.caches.open(d.cachePrecache);
  const hit = await cache.match(new URL(chiaveNavigazione(relativo(url, d.scope), chiavi), d.scope).href);
  if (hit) return hit;
  const shell = async (): Promise<Response> => (await cache.match(new URL('index.html', d.scope).href)) ?? paginaOffline();
  if (!d.online()) return shell();
  try {
    const r = await d.fetch(req);
    if (r.type === 'opaqueredirect') return r;                    // il browser segue il redirect
    if (r.ok) return r.redirected ? pulisci(r) : r;
    if (r.status >= 500 || r.status === 404) return (await cache.match(new URL('index.html', d.scope).href)) ?? r;
    return r;
  } catch {
    return shell();
  }
}

/** Asset del precache: cache-first; se manca (cache svuotata da altri) la rete, e si ripara se la rev torna. */
export async function primaLaCache(req: Request, url: URL, d: DipSW): Promise<Response> {
  const rel = relativo(url, d.scope);
  const chiave = new URL(rel, d.scope).href;
  const cache = await d.caches.open(d.cachePrecache);
  const hit = await cache.match(chiave);
  if (hit) return hit;
  const r = await d.fetch(req);
  const rev = d.precache.get(rel);
  if (r.ok && !r.redirected && rev !== undefined) {
    const corpo = await r.clone().arrayBuffer();
    if (await d.sha16(corpo) === rev) {
      const h = new Headers({ [INTESTAZIONE_REV]: rev });
      const tipo = r.headers.get('Content-Type');
      if (tipo !== null) h.set('Content-Type', tipo);
      await metti(cache, chiave, new Response(corpo, { status: 200, statusText: 'OK', headers: h }));
    }
  }
  return r;
}

const conOrigine = (r: Response, o: 'rete' | 'cache'): Promise<Response> => pulisci(r, { [INTESTAZIONE_ORIGINE]: o });

/** storico.enc.json (e storico.json per le pagine 1.0 ancora aperte): rete senza cache HTTP, una sola voce di cache
 *  con chiave e richiesta SENZA query (?t=…, ?nc=…) né frammento (C-44, D-48). 404 → copia cancellata. */
export async function dati(url: URL, d: DipSW): Promise<Response> {
  const chiave = new URL(relativo(url, d.scope), d.scope).href;
  const cache = await d.caches.open(CACHE_DATI);
  const copia = async (r: Response | null): Promise<Response> => {
    const c = await cache.match(chiave);
    if (c) return conOrigine(c, 'cache');
    return r ?? new Response('{"errore":"offline"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  };
  let r: Response;
  try {
    r = await conTimeout(d.fetch(chiave, { cache: 'no-store', credentials: 'same-origin' }), ATTESA_RETE_DATI_MS);
  } catch {
    return copia(null);
  }
  if (r.ok) {
    await metti(cache, chiave, await conOrigine(r.clone(), 'rete'));
    return r.redirected ? pulisci(r) : r;
  }
  if (r.status === 404) {
    await cache.delete(chiave);                                    // archivio tolto: non resuscitare dati vecchi
    return r;
  }
  return copia(r);
}
