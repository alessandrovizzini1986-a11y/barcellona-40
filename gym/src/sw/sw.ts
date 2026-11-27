/* Service worker di IronHorse (contratto §3.7, bp-2 §5): solo il collegamento degli eventi; la logica è in logica.ts.
   Compilato dal plugin build/sw-plugin.ts come IIFE con __IH_PRECACHE__, __IH_VERSIONE__ e __IH_FIRMA__ iniettate.
   Nessun import fuori da sw/ e pwa/messaggi.ts (C-02), nessun console.*, nessun navigationPreload (WebKit 236483). */
import type { InfoVersione } from '../pwa/messaggi.ts';
import {
  CACHE_DATI, PREFISSO_PRECACHE, classifica, daCancellare, dati, eMessaggio, installa, navigazione, primaLaCache,
} from './logica.ts';
import type { DipSW } from './logica.ts';

declare const __IH_PRECACHE__: readonly (readonly [string, string])[];
declare const __IH_VERSIONE__: string;
declare const __IH_FIRMA__: readonly string[];

const sw = self as unknown as ServiceWorkerGlobalScope;
const SCOPE = new URL(sw.registration.scope);
const CACHE_PRECACHE = PREFISSO_PRECACHE + __IH_VERSIONE__;
const REV: ReadonlyMap<string, string> = new Map(__IH_PRECACHE__);
const CHIAVI: ReadonlySet<string> = new Set(REV.keys());

async function sha16(b: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

const DIP: DipSW = {
  caches,
  fetch: (i, o) => fetch(i, o),                    // mai il fetch globale staccato: «Illegal invocation»
  scope: SCOPE,
  precache: REV,
  cachePrecache: CACHE_PRECACHE,
  online: () => sw.navigator.onLine,
  sha16,
};

sw.addEventListener('install', (e) => {
  const primo = sw.registration.active === null;   // primo install: nessuna versione da proteggere
  e.waitUntil(installa(DIP, primo).then(() => (primo ? sw.skipWaiting() : undefined)));
});

sw.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const nomi = await caches.keys();
    await Promise.all(nomi.filter((n) => daCancellare(n, { precache: CACHE_PRECACHE, dati: CACHE_DATI }))
      .map((n) => caches.delete(n)));
    await sw.clients.claim();
  })());
});

sw.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const c = classifica(url, e.request.method, e.request.mode, SCOPE, CHIAVI);
  if (c === 'navigazione') e.respondWith(navigazione(e.request, url, DIP));
  else if (c === 'precache') e.respondWith(primaLaCache(e.request, url, DIP));
  else if (c === 'dati') e.respondWith(dati(url, DIP));
});

sw.addEventListener('message', (e) => {
  const m: unknown = e.data;
  if (!eMessaggio(m)) return;
  if (m.tipo === 'SKIP_WAITING') {
    e.waitUntil(sw.skipWaiting());
    return;
  }
  const info: InfoVersione = { tipo: 'versione', versione: __IH_VERSIONE__, firmaShell: __IH_FIRMA__, file: REV.size };
  const porta = e.ports[0];
  if (porta) porta.postMessage(info);
  else (e.source as Client | null)?.postMessage(info);
});
