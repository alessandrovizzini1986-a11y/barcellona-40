/* Toast (r.3433–3438, INV-222): testo puro (textContent), stili good/warn/pr/goal, 2600 ms + 320 ms di uscita.
   L'host è #toasts (aria-live=polite, P12); la posizione col cassetto aperto la decide il CSS. */
import type { StileToast } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';

export function creaToast(host: HTMLElement, doc: Document = host.ownerDocument): (testo: string, stile?: StileToast) => void {
  return (testo, stile) => {
    const el = doc.createElement('div');
    el.className = 'toast' + (stile ? ' ' + stile : '');
    el.textContent = testo;
    host.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { el.remove(); }, COSTANTI.toastUscitaMs);
    }, COSTANTI.toastMs);
  };
}
