/* Il tasto Indietro dell'app Android (contratto del ponte: window.__ihIndietro). Il guscio lo chiede a ogni pressione:
   la pagina chiude la cosa più in alto e risponde true; se non c'è niente da chiudere risponde false e il guscio manda
   l'app in secondo piano. L'ordine è quello di livelliIndietro, dall'alto in basso, e ogni livello passa dall'API che
   il suo modulo ha già: chiudere così è come chiudere a mano (Esc sul tour e sui fogli, «Riduci» sul cronometro,
   «Elenco» nella guida, ✕ in modalità trainer, «‹ Storico», la scheda Allenamento). */
import type { Servizi } from '../types.ts';
import { chiudiFocus } from '../ui/allenamento/focus.ts';
import { foglioAperto } from '../ui/componenti/foglio.ts';
import { EVENTO_RIEPILOGO } from '../ui/storico/riepilogo.ts';

export interface Livello { readonly nome: string; aperto(): boolean; chiudi(): void }

/** Chiude il primo livello aperto; false se sono tutti chiusi. */
export function indietro(livelli: readonly Livello[]): boolean {
  const l = livelli.find((x) => x.aperto());
  if (!l) return false;
  l.chiudi();
  return true;
}

export function livelliIndietro(s: Servizi, d: {
  doc: Document;
  tour: { aperto(): boolean; chiudi(motivo: 'salta'): void };
  guida: { aperta(): boolean; chiudi(): void } | null;
}): Livello[] {
  const foglio = (): ReturnType<typeof foglioAperto> => {
    const host = d.doc.getElementById('sheetHost');
    return host ? foglioAperto(host) : null;
  };
  /** Il cronometro EMOM/AMRAP è un foglio anche lui (ui/allenamento/blocco.ts): chiuderlo è «Riduci», il blocco continua. */
  const cronometro = (): boolean => foglio()?.el.classList.contains('blocco') === true;
  return [
    { nome: 'tour', aperto: () => d.tour.aperto(), chiudi: () => { d.tour.chiudi('salta'); } },
    { nome: 'foglio', aperto: () => foglio() !== null && !cronometro(), chiudi: () => { foglio()?.chiudi(); } },
    { nome: 'cassetto', aperto: () => s.cassetto.aperto() !== null, chiudi: () => { s.cassetto.chiudi(); } },
    { nome: 'cronometro', aperto: cronometro, chiudi: () => { foglio()?.chiudi(); } },
    { nome: 'guida', aperto: () => d.guida?.aperta() === true, chiudi: () => { d.guida?.chiudi(); } },
    { nome: 'focus', aperto: () => s.ui.focus.aperto, chiudi: () => { chiudiFocus(s); s.router.invalida('ui'); } },
    {
      nome: 'storico',
      aperto: () => s.router.visibile() === 'storico' && d.doc.querySelector('#storicoPag:not([hidden])') !== null,
      chiudi: () => { d.doc.dispatchEvent(new Event(EVENTO_RIEPILOGO)); },
    },
    { nome: 'scheda', aperto: () => s.router.visibile() !== 'allenamento', chiudi: () => { s.router.mostra('allenamento', { scrollTop: true }); } },
  ];
}
