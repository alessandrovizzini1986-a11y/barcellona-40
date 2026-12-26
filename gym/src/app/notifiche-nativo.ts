/* Il permesso delle notifiche nell'app Android. A telefono bloccato la fine del recupero la segnala il guscio con una
   notifica (app/timer-nativo.ts): senza permesso non arriva niente. La prima volta che parte un recupero e il permesso
   manca, un foglio breve dice a cosa serve, con «Attiva» (il guscio chiede il permesso; l'esito torna come evento
   «permessi») e «Non ora». Arriva a recupero avviato, mai durante una serie e mai sopra un'altra cosa aperta; dopo una
   proposta, qualunque sia la risposta, per RIPROPONI_MS non se ne riparla (la data resta sul telefono).
   Lo stato del permesso serve anche al pannello «Schermo» (ui/allenamento/pannello-voce.ts), che a notifiche spente lo
   dice e offre «Attiva le notifiche»: attive() è l'ultimo stato saputo (chiesto la prima volta che serve, poi al
   rientro, a ogni recupero e a ogni evento «permessi»), chiedi() è la stessa richiesta del foglio. */
import { CHIAVI_LS } from '../costanti.ts';
import { tenta } from '../errori/diagnostica.ts';
import type { Ponte } from '../nativo/ponte.ts';
import type { EpochMs, StileToast } from '../types.ts';
import { apriFoglio } from '../ui/componenti/foglio.ts';
import { delega, html } from '../ui/dom.ts';

export const T_NOTIFICHE = {
  titolo: 'Ti avviso quando finisce il recupero',
  testo: 'Anche a schermo spento, o mentre guardi un\'altra app. Mi serve il permesso delle notifiche: lo uso solo per questo.',
  attiva: 'Attiva',
  nonOra: 'Non ora',
  attive: 'Notifiche attive: a fine recupero ti avviso io',
  negate: 'Notifiche non attive: le trovi nelle impostazioni di Android, alla voce IronHorse.',
} as const;

export const RIPROPONI_MS = 14 * 86_400_000;
/** Il foglio arriva un attimo dopo la spunta: non sotto il dito che ha appena toccato «Fatta». */
export const ATTESA_MS = 1200;

export function creaNotificheNative(d: {
  ponte: Ponte; host: HTMLElement; storage: Pick<Storage, 'getItem' | 'setItem'> | null; ora: () => EpochMs;
  pianifica: (f: () => void, ms: number) => unknown; toast: (t: string, s?: StileToast) => void;
  /** true se il recupero c'è ancora e sullo schermo non c'è altro di aperto (foglio, cassetto, tour). */
  libero: () => boolean;
  /** Il permesso è cambiato: chi lo mostra si ridisegna. */
  suCambio?: () => void;
}): { suRecupero(): void; attive(): boolean; rileggi(): void; chiedi(): void } {
  /** Permesso già dato, foglio già proposto o in arrivo: per questa apertura dell'app non si richiede più nulla. */
  let chiuso = false;
  /** L'ultimo stato saputo del permesso; null finché nessuno l'ha chiesto. */
  let attive: boolean | null = null;
  /** «Attiva» toccato: l'evento «permessi» che segue porta l'esito da dire. */
  let richiesta = false;

  function imposta(v: boolean): void {
    const cambia = attive !== null && v !== attive;
    attive = v;
    if (cambia) d.suCambio?.();
  }
  /** Chiede il permesso al guscio; undefined se non lo sa dire. */
  function leggi(): boolean | undefined {
    const p = d.ponte.invia({ tipo: 'permessi' })?.notifiche;
    if (p !== undefined) imposta(p);
    return p;
  }
  function chiedi(): void {
    richiesta = d.ponte.invia({ tipo: 'chiedi-notifiche' }) !== null;
  }
  d.ponte.ascolta((e) => {
    if (e.tipo !== 'permessi') return;
    imposta(e.notifiche);
    if (richiesta) d.toast(e.notifiche ? T_NOTIFICHE.attive : T_NOTIFICHE.negate, e.notifiche ? 'good' : 'warn');
    richiesta = false;
  });

  function proponi(): void {
    if (!d.libero()) { chiuso = false; return; }                    // si riprova al prossimo recupero
    tenta('notifiche', () => { d.storage?.setItem(CHIAVI_LS.notificheApp, String(d.ora())); }, 'avviso');
    const f = apriFoglio(d.host, {
      titolo: T_NOTIFICHE.titolo, classe: 'f3 f3-recupero',
      corpo: html`<p class="f3-testo">${T_NOTIFICHE.testo}</p>
        <button type="button" class="f3-via" data-a="notifiche-attiva">${T_NOTIFICHE.attiva}</button>
        <button type="button" class="f3-lieve" data-close>${T_NOTIFICHE.nonOra}</button>`,
    });
    delega(f.el, 'click', (azione) => {
      if (azione !== 'notifiche-attiva') return;
      f.chiudi();
      chiedi();
    });
  }

  return {
    suRecupero(): void {
      if (chiuso) return;
      const ultima = Number(tenta('notifiche', () => d.storage?.getItem(CHIAVI_LS.notificheApp) ?? null) ?? 0) || 0;
      if (ultima > 0 && d.ora() - ultima < RIPROPONI_MS) { chiuso = true; return; }
      const permesso = leggi();
      if (permesso === undefined) return;                           // il guscio non lo sa dire: niente foglio, si richiede
      chiuso = true;
      if (!permesso) d.pianifica(proponi, ATTESA_MS);
    },
    // finché il guscio non lo sa dire vale «attive»: niente allarmi a vuoto
    attive: () => (attive ??= leggi() ?? true),
    rileggi: () => { if (attive !== null) leggi(); },
    chiedi,
  };
}
