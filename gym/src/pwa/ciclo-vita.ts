/* Ciclo di vita della pagina (contratto §3.7, bp-2 §13.1): UNICO modulo che ascolta visibilitychange, pagehide,
   pageshow, freeze, resume e focus (C-15). Un rientro può dare visibilitychange + pageshow + focus: la prima notifica
   parte subito, le altre entro COSTANTI.antirimbalzoCicloVitaMs si scartano (C-04). L'ordine delle reazioni è di §4.4. */
import { COSTANTI } from '../costanti.ts';
import type { EpochMs } from '../types.ts';

export interface AscoltatoreCicloVita { nascosta?(): void; visibile?(daBfcache: boolean): void; uscita?(): void }

export function registraCicloVita(a: AscoltatoreCicloVita, doc: Document = document, win: Window = window,
  ora: () => EpochMs = () => Date.now()): () => void {
  let ultimoRientro: EpochMs | null = null;

  const rientro = (daBfcache: boolean): void => {
    const t = ora();
    if (ultimoRientro !== null && t - ultimoRientro < COSTANTI.antirimbalzoCicloVitaMs) return;
    ultimoRientro = t;
    a.visibile?.(daBfcache);
  };
  const via = (): void => {
    ultimoRientro = null;                          // il prossimo rientro parte subito
    a.nascosta?.();
  };

  const suVisibilita = (): void => { if (doc.visibilityState === 'hidden') via(); else rientro(false); };
  const suPageshow = (e: PageTransitionEvent): void => { if (e.persisted) rientro(true); };
  const suFocus = (): void => { if (doc.visibilityState === 'visible') rientro(false); };
  const suResume = (): void => { if (doc.visibilityState === 'visible') rientro(false); };   // da frozen si può tornare a hidden
  const suPagehide = (): void => { a.uscita?.(); };

  doc.addEventListener('visibilitychange', suVisibilita);
  doc.addEventListener('freeze', via);
  doc.addEventListener('resume', suResume);
  win.addEventListener('pageshow', suPageshow);
  win.addEventListener('focus', suFocus);
  win.addEventListener('pagehide', suPagehide);
  return () => {
    doc.removeEventListener('visibilitychange', suVisibilita);
    doc.removeEventListener('freeze', via);
    doc.removeEventListener('resume', suResume);
    win.removeEventListener('pageshow', suPageshow);
    win.removeEventListener('focus', suFocus);
    win.removeEventListener('pagehide', suPagehide);
  };
}
