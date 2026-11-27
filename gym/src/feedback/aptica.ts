/* Aptica astratta (contratto §3.7, bp-2 §10): firme HAP della 1.0 (INV-114), solo vibrazione, mai suoni. Su iPhone
   la Vibration API non esiste e a fine recupero (evento senza tocco) nessuna aptica è possibile: chi riceve false usa
   il segnale visivo. Il trucco dello switch di iOS resta spento finché il collaudo M5 non lo promuove. */
import { HAP } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import type { Aptica, FirmaAptica, OrigineAptica } from '../types.ts';

export const APTICA_SWITCH_IOS = false;

function switchSupportato(doc: Document): boolean {
  const i = doc.createElement('input');
  i.type = 'checkbox';
  return 'switch' in i;
}

/** `switchIos` esiste solo per i test (default APTICA_SWITCH_IOS). */
export function creaAptica(d: { nav: Navigator; doc: Document; switchIos?: boolean }): Aptica {
  const vibrate = typeof (d.nav as Partial<Navigator>).vibrate === 'function';
  const tipo: Aptica['tipo'] = vibrate ? 'vibrate'
    : (d.switchIos ?? APTICA_SWITCH_IOS) && switchSupportato(d.doc) ? 'switch-ios' : 'nessuna';
  let etichetta: HTMLLabelElement | null = null;

  const tic = (): boolean => {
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
    etichetta.click();
    return true;
  };

  return {
    tipo,
    vibra(f: FirmaAptica, o: OrigineAptica): boolean {
      if (tipo === 'nessuna') return false;
      if (tipo === 'switch-ios') return o === 'tocco' ? tic() : false;     // senza attivazione nessuna aptica (WebKit 285120)
      if (d.doc.visibilityState !== 'visible') return false;               // la specifica la rifiuta comunque
      try {
        return d.nav.vibrate([...HAP[f]]);
      } catch (e) {
        annota('debug', 'aptica', e);
        return false;
      }
    },
  };
}
