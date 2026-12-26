/* Foglio dal basso (generalizza apriSheet r.3439–3459, INV-223): titolo, corpo, chiusura con un [data-close] o col tocco
   sullo sfondo (chiudiSfondo, predefinito sì); Esc chiude. Un foglio per host: aprirne un altro chiude il precedente. */
import { esc, type Grezzo } from '../dom.ts';

interface Aperto { chiudi(): void; el: HTMLElement }
const aperti = new WeakMap<HTMLElement, Aperto>();

/** Il foglio aperto su `host`, null se non ce n'è: per chi lo chiude da fuori (il tasto Indietro dell'app Android). */
export const foglioAperto = (host: HTMLElement): { chiudi(): void; el: HTMLElement } | null => aperti.get(host) ?? null;

/** corpo stringa = testo semplice (passa da esc); Grezzo = HTML già sicuro. el è il nodo .sheet. */
export function apriFoglio(host: HTMLElement, o: { titolo: string; corpo: Grezzo | string; classe?: string;
  chiudiSfondo?: boolean; onChiudi?: () => void }): { chiudi(): void; el: HTMLElement } {
  aperti.get(host)?.chiudi();
  const el = host.ownerDocument.createElement('div');
  el.className = 'sheet' + (o.classe ? ' ' + o.classe : '');
  const corpo = typeof o.corpo === 'string' ? esc(o.corpo) : o.corpo.grezzo;
  el.innerHTML = '<div class="pan" role="dialog" aria-modal="true" aria-label="' + esc(o.titolo) + '" tabindex="-1">' +
    '<div class="grab"></div><h3>' + esc(o.titolo) + '</h3>' + corpo + '</div>';

  let chiuso = false;
  const api: Aperto = {
    el,
    chiudi() {
      if (chiuso) return;
      chiuso = true;
      el.remove();
      if (aperti.get(host) === api) aperti.delete(host);
      o.onChiudi?.();
    },
  };
  el.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('[data-close]') || (o.chiudiSfondo !== false && !t.closest('.pan'))) api.chiudi();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.chiudi(); });
  host.appendChild(el);
  aperti.set(host, api);
  el.querySelector<HTMLElement>('.pan')?.focus({ preventScroll: true });
  return api;
}
