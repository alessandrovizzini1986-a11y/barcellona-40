/* Confini d'errore (bp-5 §8.3). proteggiVista: una vista che lancia mostra un riquadro con «Riprova» ed «Esporta
   backup» invece di restare a metà (cfr. INV-210); il riquadro ha un ascoltatore proprio sull'host, indipendente dal
   codice della vista rotta. azioneProtetta: la usa SOLO app/servizi.ts per Servizi.esegui (C-03): intercetta eccezioni
   sincrone e promesse rifiutate. avviaProtetto: avvio di main.ts. errori/ non importa ui/testi.ts (§3.0): i testi sono
   quelli di ui/testi.ts (errore.*, azione.occupato, backup.esporta), ripetuti qui alla lettera. Stile in dati.css. */
import type { IdVista, StileToast, Vista } from '../types.ts';
import { esc } from '../ui/dom.ts';
import { annota, ripulisci, tenta, tentaAsync } from './diagnostica.ts';
import { raccogliSalvagente, scaricaSalvagente } from './salvagente.ts';

const T = {
  titolo: 'Questa schermata non si è caricata',
  testo: 'I tuoi dati sono salvati. Puoi riprovare o scaricare un backup.',
  riprova: 'Riprova',
  backup: '⬇️ Esporta backup',
  dettagli: 'Dettagli tecnici',
  ricarica: 'Ricarica l\'app',
  azione: 'Azione non riuscita: riprova.',
  occupato: 'Un attimo: sto finendo di salvare.',
} as const;

/** Dal terzo fallimento di fila compare anche «Ricarica l'app». */
const RIPETUTO = 3;

const nomeErrore = (e: unknown): string =>
  typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string' ? (e as { name: string }).name : '';
const messaggio = (e: unknown): string => ripulisci(e instanceof Error ? e.message : String(e));

/** HTML già con esc(): il messaggio (mai la pila) è testo, anche se contiene markup. */
export function riquadroErrore(o: { idVista: IdVista; messaggio: string; ripetuto: boolean }): string {
  return '<div class="riquadro-errore" role="alert" data-vista="' + esc(o.idVista) + '">'
    + '<h3>' + esc(T.titolo) + '</h3><p>' + esc(T.testo) + '</p>'
    + '<div class="riquadro-errore__azioni">'
    + '<button type="button" class="btn" data-a="errore-riprova">' + esc(T.riprova) + '</button>'
    + '<button type="button" class="btn" data-a="errore-backup">' + esc(T.backup) + '</button>'
    + (o.ripetuto ? '<button type="button" class="btn" data-a="errore-ricarica">' + esc(T.ricarica) + '</button>' : '')
    + '</div>'
    + '<details><summary>' + esc(T.dettagli) + '</summary><pre>' + esc(o.messaggio) + '</pre></details>'
    + '</div>';
}

/** Ultima via se anche l'export normale lancia: le sole chiavi gym_* e IndexedDB in sola lettura. */
function salvagenteDiEmergenza(motivo: string): void {
  const idb = tenta('salvagente', () => globalThis.indexedDB) ?? null;
  const storage = tenta('salvagente', () => globalThis.localStorage) ?? null;
  void tentaAsync('salvagente', raccogliSalvagente(motivo, idb, storage).then((s) => { scaricaSalvagente(s); }), 'errore');
}

export function proteggiVista(v: Vista, o: { apriExport: () => void; ricarica?: () => void }): Vista {
  let fallimenti = 0;
  let ascoltato = false;

  const disegna = (): void => {
    try {
      v.disegna();
      fallimenti = 0;
    } catch (e) {
      fallimenti++;
      annota('errore', 'vista:' + v.id, e, { volte: fallimenti });
      v.host.innerHTML = riquadroErrore({ idVista: v.id, messaggio: messaggio(e), ripetuto: fallimenti >= RIPETUTO });
      ascolta();
    }
  };

  const ascolta = (): void => {
    if (ascoltato) return;
    ascoltato = true;
    v.host.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-a^="errore-"]') : null;
      if (!t || !v.host.contains(t)) return;
      const a = t.dataset['a'];
      if (a === 'errore-riprova') disegna();
      else if (a === 'errore-backup') {
        try {
          o.apriExport();
        } catch (err) {
          annota('errore', 'vista:' + v.id + ':export', err);
          salvagenteDiEmergenza('vista ' + v.id);
        }
      } else if (a === 'errore-ricarica') {
        if (o.ricarica) o.ricarica();
        else globalThis.location.reload();
      }
    });
  };

  const protetta: Vista = {
    id: v.id,
    host: v.host,
    get genDisegnata() { return v.genDisegnata; },
    set genDisegnata(g: number) { v.genDisegnata = g; },
    disegna,
  };
  if (v.aggiorna) {
    protetta.aggiorna = (motivo) => {
      // l'aggiornamento mirato di una vista in errore non ha nulla da aggiornare: ridisegno (protetto)
      if (fallimenti > 0 || !v.aggiorna) return false;
      return v.aggiorna(motivo);
    };
  }
  return protetta;
}

/** Per Servizi.esegui (P12, C-03): chiama fn SUBITO, nel gesto. Eccezione sincrona o promessa rifiutata →
 *  annota('errore'); ErroreSolaLettura (vista trainer) → solo annota; ErroreOccupato (un sostituisci in volo, C-07) →
 *  toast warn «Un attimo: sto finendo di salvare.»; il resto → toast warn «Azione non riuscita: riprova.». Poi dopo()
 *  (router.invalida('ui'): lo schermo torna allo stato salvato). Non lancia e non rifiuta mai. */
export function azioneProtetta<A extends unknown[]>(nome: string, fn: (...a: A) => void | Promise<void>,
  o: { toast: (t: string, s?: StileToast) => void; dopo: () => void }): (...a: A) => void {
  const gestisci = (e: unknown): void => {
    annota('errore', 'azione:' + nome, e);
    const n = nomeErrore(e);
    if (n === 'ErroreSolaLettura') return;
    tenta('azione:' + nome, () => { o.toast(n === 'ErroreOccupato' ? T.occupato : T.azione, 'warn'); }, 'errore');
    tenta('azione:' + nome, o.dopo, 'errore');
  };
  return (...a: A): void => {
    let r: void | Promise<void>;
    try {
      r = fn(...a);
    } catch (e) {
      gestisci(e);
      return;
    }
    if (r instanceof Promise) void r.then(undefined, gestisci);
  };
}

/** main.ts: un'eccezione prima del primo disegno → schermataErrore (di P12). In ogni caso
 *  documentElement.dataset.ihAvvio = 'ok' | 'errore' e il riquadro della sentinella (#ih-sentinella) si toglie. */
export async function avviaProtetto(avvia: () => Promise<void>, o: { schermataErrore: (e: unknown) => void }): Promise<void> {
  const doc = globalThis.document as Document | undefined;
  const spegniSentinella = (): void => {
    const s = doc?.getElementById('ih-sentinella');
    if (s) { s.innerHTML = ''; s.hidden = true; }
  };
  try {
    await avvia();
    if (doc) doc.documentElement.dataset['ihAvvio'] = 'ok';
    tenta('avvio', spegniSentinella);
  } catch (e) {
    annota('errore', 'avvio', e);
    if (doc) doc.documentElement.dataset['ihAvvio'] = 'errore';
    tenta('avvio', spegniSentinella);
    tenta('avvio', () => { o.schermataErrore(e); }, 'errore');
  }
}
