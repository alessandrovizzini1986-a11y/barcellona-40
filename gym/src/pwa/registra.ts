/* Registrazione del service worker (contratto §3.7, bp-2 §6.1, INV-242): stesso URL della 1.0 (sw.js nello scope della
   palestra), quindi è un aggiornamento della registrazione esistente. Su load, per non competere col primo disegno;
   errori annotati e ignorati. Il controllo orario reg.update() al rientro lo fa chi ascolta il ciclo di vita (§4.4). */
import { annota } from '../errori/diagnostica.ts';
import { chiediAlSW } from './aggiornamento.ts';
import type { GestoreAggiornamento } from './aggiornamento.ts';
import type { InfoVersione } from './messaggi.ts';

/** Stessa regola di firmaShell() in build/precache.ts: relativo alla base, esterni scartati, ordinato, senza doppioni. */
export function firmaDocumento(doc: Document, base: string): string[] {
  const trovati = new Set<string>();
  const aggiungi = (u: string | null): void => {
    if (u === null || u === '' || /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith('//')) return;
    const r = u.startsWith(base) ? u.slice(base.length) : u.replace(/^\.\//, '');
    if (r !== '') trovati.add(r);
  };
  for (const s of doc.querySelectorAll('script[src]')) {
    if ((s.getAttribute('type') ?? '').trim().toLowerCase() === 'module') aggiungi(s.getAttribute('src'));
  }
  for (const l of doc.querySelectorAll('link[rel][href]')) {
    const rel = (l.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('stylesheet') || rel.includes('modulepreload')) aggiungi(l.getAttribute('href'));
  }
  return [...trovati].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

const dopoLoad = (): Promise<void> => new Promise((ok) => {
  if (document.readyState === 'complete') ok();
  else window.addEventListener('load', () => { ok(); }, { once: true });
});

/** `firmaPagina` resta nella firma del contratto: il confronto lo fa il gestore, che l'ha ricevuta alla creazione. */
export async function registraSW(o: { base: string; firmaPagina: readonly string[]; aggiornamento: GestoreAggiornamento }):
  Promise<ServiceWorkerRegistration | null> {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return null;
  await dopoLoad();
  try {
    const reg = await navigator.serviceWorker.register(o.base + 'sw.js', { scope: o.base, updateViaCache: 'none' });
    o.aggiornamento.osserva(reg);
    return reg;
  } catch (e) {
    annota('avviso', 'sw', e);
    return null;
  }
}

/** Per «Versione app» (bp-2 §6.4); null senza SW o se non risponde. */
export async function versioneSW(): Promise<string | null> {
  const c = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  if (!c) return null;
  try {
    return (await chiediAlSW<InfoVersione>(c, { tipo: 'versione' })).versione;
  } catch (e) {
    annota('debug', 'sw', e);
    return null;
  }
}
