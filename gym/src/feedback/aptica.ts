/* Aptica astratta (contratto §3.7, bp-2 §10): firme HAP della 1.0 (INV-114), solo vibrazione, mai suoni (i suoni li
   aggiunge suono.ts con conSuono). Su Android navigator.vibrate(). Su iPhone la Vibration API non esiste: dalla
   decisione 6 di «Tactical Dark Forge» (SPEC §7) si usa il trucco dello switch, cioè un click su una <label> nascosta
   con dentro un <input type="checkbox" switch> (switch da Safari 17.4; l'aptica col click programmatico è da confermare
   sul telefono, collaudo M5, probabile da iOS 18; dove non vibra non succede nulla di visibile). Solo su iOS, solo per
   i tocchi e solo dentro un gesto (navigator.userActivation): a fine recupero (origine 'sistema') su iPhone nessuna
   aptica, restano lampo, suono in primo piano e voce. Il click non sposta il fuoco: se cambia l'elemento attivo, il
   fuoco torna dov'era.
   Nell'app Android (capacità «aptica» del ponte) le stesse firme vanno al vibratore del telefono; se il guscio dice di
   no si ripiega su navigator.vibrate(). */
import { HAP } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import type { Ponte } from '../nativo/ponte.ts';
import type { Aptica, FirmaAptica, OrigineAptica } from '../types.ts';

export const APTICA_SWITCH_IOS = true;

/** SPEC §7: quanti «tic» (click sulla label) per firma su iOS, a 90 ms l'uno dall'altro. */
export const TIC_IOS: Readonly<Record<FirmaAptica, number>> = {
  tap: 1, step: 1, serie: 1, esercizio: 2, annulla: 2, pr: 3, volume: 3, obiettivo: 3, sessione: 3, recupero: 0, galoppo: 0,
};
export const PASSO_TIC_MS = 90;

function switchSupportato(doc: Document): boolean {
  const i = doc.createElement('input');
  i.type = 'checkbox';
  return 'switch' in i;
}

/** WebKit su iPhone e iPad: navigator.standalone esiste solo lì (come in pwa/installazione.ts). */
const eIos = (nav: Navigator): boolean => 'standalone' in nav;

/** `switchIos` esiste solo per i test (default APTICA_SWITCH_IOS). */
export function creaAptica(d: { nav: Navigator; doc: Document; switchIos?: boolean; ponte?: Ponte }): Aptica {
  const nativa = d.ponte?.ha('aptica') === true;
  const vibrate = typeof (d.nav as Partial<Navigator>).vibrate === 'function';
  const tipo: Aptica['tipo'] = nativa || vibrate ? 'vibrate'
    : (d.switchIos ?? APTICA_SWITCH_IOS) && eIos(d.nav) && switchSupportato(d.doc) ? 'switch-ios' : 'nessuna';
  let etichetta: HTMLLabelElement | null = null;
  /** Dentro un gesto: senza userActivation (prima di Safari 16.4) niente tic. */
  const inGesto = (): boolean => (d.nav as Partial<Navigator>).userActivation?.isActive === true;

  const tic = (): void => {
    if (!etichetta) {
      etichetta = d.doc.createElement('label');
      etichetta.hidden = true;
      etichetta.setAttribute('aria-hidden', 'true');
      const i = d.doc.createElement('input');
      i.type = 'checkbox';
      i.setAttribute('switch', '');
      i.tabIndex = -1;
      etichetta.appendChild(i);
      d.doc.body.appendChild(etichetta);
    }
    const prima = d.doc.activeElement as HTMLElement | null;
    etichetta.click();
    if (d.doc.activeElement !== prima && typeof prima?.focus === 'function') prima.focus({ preventScroll: true });
  };

  return {
    tipo,
    vibra(f: FirmaAptica, o: OrigineAptica): boolean {
      if (tipo === 'nessuna') return false;
      if (tipo === 'switch-ios') {
        // senza attivazione nessuna aptica (WebKit 285120): mai a fine recupero, mai fuori da un gesto
        if (o !== 'tocco' || TIC_IOS[f] === 0 || !inGesto()) return false;
        tic();
        for (let k = 1; k < TIC_IOS[f]; k++) setTimeout(() => { if (inGesto()) tic(); }, k * PASSO_TIC_MS);
        return true;
      }
      if (d.doc.visibilityState !== 'visible') return false;               // la specifica la rifiuta comunque
      if (nativa && d.ponte?.invia({ tipo: 'vibra', schema: [...HAP[f]] })) return true;
      if (!vibrate) return false;
      try {
        return d.nav.vibrate([...HAP[f]]);
      } catch (e) {
        annota('debug', 'aptica', e);
        return false;
      }
    },
  };
}
