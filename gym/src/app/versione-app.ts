/* Aggiornamento dell'app Android. L'app non passa da uno store: nella cartella «ironhorse» accanto a gym/ c'è
   versione.json ({"codice","nome","url","note"}; può mancare), che dice qual è l'ultimo file pubblicato. All'avvio, con
   la rete, lo si legge; se il suo codice supera quello dell'app installata compare un avviso discreto sopra la barra
   delle schede, con «Scarica» che fa aprire il file al browser del telefono (messaggio «apri», solo https). La cartella
   sta FUORI dalla base del service worker (gym/): pagina di download, file dell'app e versione.json non passano mai
   dalla sua cache, nemmeno sul telefono dove comanda ancora un service worker vecchio (sw/logica.ts, classifica). */
import { esc } from '../ui/dom.ts';

export interface VersioneApp { readonly codice: number; readonly nome: string; readonly url: string; readonly note: string }

export const T_VERSIONE = {
  titolo: 'C\'è una versione nuova dell\'app',
  scarica: 'Scarica',
  chiudi: 'Chiudi l\'avviso',
  nonSiApre: 'Non riesco ad aprire il download: riprova fra poco.',
} as const;

/** Da versione.json alla versione da proporre; null se non è più nuova di quella installata, se il file non è fatto
 *  come deve, o se l'indirizzo da scaricare (assoluto, o relativo a `da`, l'indirizzo di versione.json) non è https. */
export function versioneNuova(json: unknown, installata: number, da: URL): VersioneApp | null {
  if (typeof json !== 'object' || json === null) return null;
  const { codice, nome, url, note } = json as Record<string, unknown>;
  if (typeof codice !== 'number' || !Number.isInteger(codice) || codice <= installata || typeof url !== 'string') return null;
  let file: URL;
  try {
    file = new URL(url, da);
  } catch {
    return null;
  }
  if (file.protocol !== 'https:') return null;
  return { codice, nome: typeof nome === 'string' ? nome : '', url: file.href, note: typeof note === 'string' ? note : '' };
}

/** Legge ../ironhorse/versione.json (accanto a gym/, non dentro), senza cache. 404 (o qualunque risposta non riuscita)
 *  = niente da proporre. */
export async function cercaVersioneApp(d: { fetch: typeof fetch; base: URL; installata: number }): Promise<VersioneApp | null> {
  const da = new URL('../ironhorse/versione.json', d.base);
  const r = await d.fetch(da, { cache: 'no-store' });
  return r.ok ? versioneNuova(await r.json() as unknown, d.installata, da) : null;
}

/** L'avviso: non modale, una riga e due bottoni; `apri` risponde false se il guscio non è riuscito ad aprire il browser. */
export function mostraAvvisoVersione(doc: Document, v: VersioneApp, d: { apri: (url: string) => boolean; nonSiApre: () => void }): void {
  doc.getElementById('avviso-app')?.remove();
  const el = doc.createElement('div');
  el.id = 'avviso-app';
  el.setAttribute('role', 'status');
  const sotto = [v.nome, v.note].filter(Boolean).join(' · ');
  el.innerHTML = '<p><b>' + esc(T_VERSIONE.titolo) + '</b>' + (sotto ? '<span>' + esc(sotto) + '</span>' : '') + '</p>' +
    '<button type="button" class="aa-via" data-a="app-scarica">' + esc(T_VERSIONE.scarica) + '</button>' +
    '<button type="button" class="aa-x" data-a="app-dopo" aria-label="' + esc(T_VERSIONE.chiudi) + '">✕</button>';
  el.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-a]')?.dataset['a'] : undefined;
    if (a === 'app-scarica' && !d.apri(v.url)) { d.nonSiApre(); return; }
    if (a) el.remove();
  });
  doc.body.appendChild(el);
}
