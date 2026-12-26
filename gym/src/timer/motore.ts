/* Motore del timer (contratto §3.7, bp-2 §8.3): guscio con effetti attorno al nucleo puro. Un solo timeout pendente,
   allineato al cambio del secondo mostrato; zero timeout da nascosta (INV-230); lo storage si scrive PRIMA degli
   effetti, così una seconda scheda o un crash non ripetono i segnali. */
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { tenta } from '../errori/diagnostica.ts';
import type { EpochMs, MotoreTimer, OpzioniAvvioTimer, StatoTimer } from '../types.ts';
import { aggiungi as aggiungiNucleo, avvia as avviaNucleo, canonico, leggiTimer, valuta } from './nucleo.ts';
import type { EffettoTimer } from './nucleo.ts';

/** Il lampo visivo della scadenza viva dura 600 ms (InfoTimerVisibile.lampo), contati da quando la scadenza viva si
 *  applica (anche al rientro con 1,5 s di ritardo, bp-2 §8.5): un giro in più per spegnerlo. */
export const LAMPO_MS = 600;

export function creaMotoreTimer(d: {
  ora: () => EpochMs; pianifica: (f: () => void, ms: number) => number; annulla: (h: number) => void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null; visibile: () => boolean;
  esegui: (e: EffettoTimer) => void; dopoCambio: () => void;
  /** C-14: dopo ogni avvia() (precaricamento del cavallo, chiusura dell'avviso perso: lo collega P12). */
  dopoAvvio?: (t: StatoTimer) => void;
  /** Lo stato rimasto in fondo a ogni giro (avvio, ±15, riconciliazione, ogni secondo a pagina visibile) e dopo
   *  ferma(); null = nessun timer. Arriva dopo gli effetti: chi tiene un doppio del timer fuori dalla pagina (il conto
   *  alla rovescia dell'app Android) lo aggiorna quando la scadenza è già stata gestita qui. */
  dopoStato?: (t: StatoTimer | null) => void;
  uid: () => string; ascoltaStorage?: (cb: () => void) => () => void;
}): MotoreTimer {
  const K = CHIAVI_LS.timer;
  let memoria: string | null = null;            // senza storage (test, vista trainer): il timer vive in memoria
  let h: number | null = null;
  /** Cresce a ogni avvia/ferma/aggiungi: un ciclo che vede cambiare la generazione si ferma (un effetto ha avviato o
   *  fermato un timer, per esempio il recupero dopo un plank). */
  let gen = 0;
  /** Ciò che questa scheda sa di mostrare: per avvisare chi ascolta quando un timer compare o sparisce. */
  let attivoNoto = false;
  /** Fine del lampo dell'ultima scadenza viva (LAMPO_MS dopo i suoi effetti). */
  let lampoFino: EpochMs | null = null;

  const leggiRaw = (): string | null => (d.storage ? tenta('timer', () => d.storage?.getItem(K) ?? null) ?? null : memoria);
  const scriviRaw = (s: string): void => {
    if (d.storage) tenta('timer', () => { d.storage?.setItem(K, s); }, 'avviso');
    else memoria = s;
  };
  const rimuovi = (): void => {
    if (d.storage) tenta('timer', () => { d.storage?.removeItem(K); }, 'avviso');
    else memoria = null;
  };
  const annullaH = (): void => {
    if (h !== null) d.annulla(h);
    h = null;
  };
  const segnaAttivo = (v: boolean): void => {
    if (v === attivoNoto) return;
    attivoNoto = v;
    d.dopoCambio();
  };
  /** Un effetto che lancia (Focus Bar, plank, voce, festa) si annota e non ferma il conto: come il setInterval della
   *  1.0 (r.2797), il giro dopo arriva comunque. */
  const esegui = (e: EffettoTimer): void => { tenta('timer', () => { d.esegui(e); }, 'errore'); };
  const osserva = (t: StatoTimer | null): void => { tenta('timer', () => { d.dopoStato?.(t); }, 'errore'); };

  function ciclo(): void {
    annullaH();
    const g = gen;
    const raw = leggiRaw();
    const t = leggiTimer(raw, d.ora());
    if (!t) {
      if (raw !== null) rimuovi();              // JSON rotto o timer di oltre 12 h (C-13, r.2801): nessun effetto
      if (attivoNoto) {
        esegui({ k: 'chiudi' });
        segnaAttivo(false);
      }
      osserva(null);
      return;
    }
    const visibile = d.visibile();
    const { stato, effetti } = valuta(t, { ora: d.ora(), visibile });
    if (stato) {
      const s = JSON.stringify(canonico(stato));
      if (s !== raw) scriviRaw(s);
    } else {
      rimuovi();
    }
    let viva = false;
    for (const e of effetti) {
      esegui(e);
      if (gen !== g) return;
      if (e.k === 'scadenza-viva') viva = true;
    }
    osserva(stato);
    if (stato && visibile) {
      const adesso = d.ora();
      if (viva) lampoFino = adesso + LAMPO_MS;
      const rest = stato.fine - adesso;
      let attesa: number;
      if (rest > 0) attesa = Math.max(16, rest % 1000 || 1000);
      else if (lampoFino !== null && lampoFino > adesso) attesa = lampoFino - adesso;
      else attesa = Math.max(16, COSTANTI.timer.chiusuraDopoMs - (adesso - stato.fine) + 1);
      h = d.pianifica(ciclo, attesa);
    }
    segnaAttivo(stato !== null);                // dopo la pianificazione: un dopoCambio che lancia non ferma il conto
  }

  const motore: MotoreTimer = {
    avvia(o: OpzioniAvvioTimer): void {
      gen++;
      annullaH();
      const t = avviaNucleo({ ...o, ora: d.ora(), id: d.uid() });
      scriviRaw(JSON.stringify(t));
      attivoNoto = true;
      ciclo();
      tenta('timer', () => { d.dopoAvvio?.(t); }, 'errore');   // se lancia, il wake lock si chiede lo stesso nel gesto
      d.dopoCambio();
    },
    ferma(): void {
      gen++;
      annullaH();
      rimuovi();
      esegui({ k: 'chiudi' });
      attivoNoto = false;
      osserva(null);
      d.dopoCambio();
    },
    aggiungi(delta: 15 | -15): void {
      const t = leggiTimer(leggiRaw(), d.ora());
      if (!t) return;
      gen++;
      annullaH();
      scriviRaw(JSON.stringify(canonico(aggiungiNucleo(t, delta, d.ora()))));
      ciclo();
      d.dopoCambio();
    },
    stato(): StatoTimer | null {
      return leggiTimer(leggiRaw(), d.ora());
    },
    attivo(): boolean {
      return motore.stato() !== null;
    },
    riconcilia(): void {
      ciclo();
    },
    sospendi(): void {
      annullaH();
    },
  };
  d.ascoltaStorage?.(() => { motore.riconcilia(); });
  return motore;
}
