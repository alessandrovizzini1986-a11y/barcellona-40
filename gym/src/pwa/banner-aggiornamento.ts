/* Banner d'aggiornamento (contratto §3.7, bp-2 §6.3): host #banner-aggiornamento, non modale, role=status. Visibile
   solo se la fase è 'pronto' e l'app non è occupata (recupero, plank, RT, modalità trainer): nessun reload a metà serie.
   Montato anche in vista trainer (C-23). Stile in ui/stile/pwa.css. */
import { tentaAsync } from '../errori/diagnostica.ts';
import type { GestoreAggiornamento } from './aggiornamento.ts';

export const TESTI_AGGIORNAMENTO = {
  pronto: 'Nuova versione di IronHorse pronta',
  aggiorna: 'Aggiorna',
  dopo: 'Dopo',
  applicando: 'Aggiorno…',
  bloccato: 'Chiudi e riapri IronHorse per finire l\'aggiornamento',
} as const;

export function creaBannerAggiornamento(host: HTMLElement, g: GestoreAggiornamento, occupato: () => boolean): { aggiorna(): void } {
  const doc = host.ownerDocument;
  let mostrato = '';
  host.setAttribute('role', 'status');
  host.hidden = true;

  const bottone = (a: string, testo: string, disabilitato = false): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.dataset.a = a;
    b.textContent = testo;
    b.disabled = disabilitato;
    return b;
  };
  const riga = (testo: string): HTMLParagraphElement => {
    const p = doc.createElement('p');
    p.className = 'ba-testo';
    p.textContent = testo;
    return p;
  };

  function aggiorna(): void {
    const f = g.fase();
    const vista = f === 'pronto' ? (occupato() ? '' : 'pronto') : f === 'applicando' || f === 'bloccato' ? f : '';
    if (vista === mostrato) return;                // niente ridisegni inutili: il fuoco resta sul bottone
    mostrato = vista;
    if (vista === '') {
      host.hidden = true;
      host.replaceChildren();
      return;
    }
    if (vista === 'pronto') {
      host.replaceChildren(riga(TESTI_AGGIORNAMENTO.pronto), bottone('aggiorna', TESTI_AGGIORNAMENTO.aggiorna),
        bottone('aggiorna-dopo', TESTI_AGGIORNAMENTO.dopo));
    } else if (vista === 'applicando') {
      host.replaceChildren(riga(TESTI_AGGIORNAMENTO.pronto), bottone('aggiorna', TESTI_AGGIORNAMENTO.applicando, true));
    } else {
      host.replaceChildren(riga(TESTI_AGGIORNAMENTO.bloccato));
    }
    host.hidden = false;
  }

  host.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-a]') : null;
    const a = el?.getAttribute('data-a');
    if (a === 'aggiorna') void tentaAsync('aggiornamento', g.applica(), 'avviso');
    else if (a === 'aggiorna-dopo') g.rimanda();
  });
  g.suCambio(aggiorna);
  aggiorna();
  return { aggiorna };
}
