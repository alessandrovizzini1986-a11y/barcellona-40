/* Gestore dello schermo (contratto §3.7, bp-2 §7.3): combina politica, controllo del lock e inattività di 20 minuti.
   aggiorna() è SINCRONO e va chiamato nel gestore del tocco prima di ogni await (iOS: il primo lock vuole un gesto). */
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import type { AllenamentoPerTimer, EpochMs, GestoreSchermo, ModalitaSchermo, MotoreTimer, StatoSchermo } from '../types.ts';
import { leggiModalitaSchermo, serveSchermo } from './politica.ts';
import type { ControlloSchermo } from './wakelock.ts';

export function creaGestoreSchermo(d: {
  controllo: ControlloSchermo; storage: Pick<Storage, 'getItem' | 'setItem'> | null; trainer: boolean;
  motore: () => MotoreTimer; allenamento: () => AllenamentoPerTimer;
  ora: () => EpochMs; pianifica: (f: () => void, ms: number) => number; annulla: (h: number) => void;
}): GestoreSchermo {
  let modalita: ModalitaSchermo = 'seduta';
  try {
    modalita = leggiModalitaSchermo(d.storage?.getItem(CHIAVI_LS.schermo) ?? null);
  } catch (e) {
    annota('debug', 'schermo', e);
  }
  let ultimoTocco = d.ora();
  let h: number | null = null;

  /** Un solo controllo pendente, alla scadenza dei 20 minuti dall'ultimo tocco (solo dove l'inattività conta). */
  function pianificaInattivita(): void {
    if (h !== null) d.annulla(h);
    h = null;
    if (d.trainer || modalita !== 'seduta') return;
    const resta = ultimoTocco + COSTANTI.inattivitaSchermoMs - d.ora();
    if (resta > 0) h = d.pianifica(() => { h = null; gestore.aggiorna(); }, resta);
  }

  const gestore: GestoreSchermo = {
    aggiorna(): void {
      const al = d.allenamento();
      d.controllo.imposta(serveSchermo({
        modalita, trainer: d.trainer, timerAttivo: d.motore().attivo(), rtInCorsa: al.rtInCorsa(),
        sedutaInCorso: al.sedutaInCorso() !== null, msDaUltimoTocco: d.ora() - ultimoTocco,
      }));
      pianificaInattivita();
    },
    tocco(): void {
      const scaduta = d.ora() - ultimoTocco >= COSTANTI.inattivitaSchermoMs;
      ultimoTocco = d.ora();
      if (scaduta) gestore.aggiorna();             // il lock lasciato per inattività torna al primo tocco
    },
    stato: (): StatoSchermo => d.controllo.stato(),
    modalita: () => modalita,
    impostaModalita(m: ModalitaSchermo): void {
      modalita = m;
      try {
        d.storage?.setItem(CHIAVI_LS.schermo, m);
      } catch (e) {
        annota('avviso', 'schermo', e);
      }
      gestore.aggiorna();
    },
    suCambio: (cb) => d.controllo.suCambio(cb),
  };
  return gestore;
}
