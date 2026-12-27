/* Esecutore degli effetti del timer (contratto §3.7, bp-2 §8.4): Focus Bar, avviso perso, voce, aptica, cavallo,
   plank. «Prossima» solo da allenamento() (C-14), oppure dall'annuncio del timer della rampa (C-18). Cavallo e festa
   arrivano iniettati (D-13); nessun import dalla UI. */
import { COSTANTI } from '../costanti.ts';
import { FRASI } from '../feedback/frasi.ts';
import type {
  AllenamentoPerTimer, Aptica, Celebrazioni, EpochMs, InfoTimerVisibile, MotoreTimer, StatoTimer, VistaTimer, Voce,
} from '../types.ts';
import type { AvvisoPerso, DatiAvvisoPerso } from './avviso-perso.ts';
import { LAMPO_MS } from './motore.ts';
import { tipoDi } from './nucleo.ts';
import type { EffettoTimer } from './nucleo.ts';

/** La frase della scadenza viva (INV-140): stop del plank, «Esercizio finito. Ora: …» col cavallo, altrimenti «Vai! …».
 *  `prossima` è la frase della prossima serie (o l'annuncio del timer); col plank non si legge. Nell'app Android è la
 *  stessa frase che il guscio dice al posto della pagina quando è nascosta. */
export function fraseScadenza(t: StatoTimer, prossima: () => string): string {
  const tipo = tipoDi(t);
  if (tipo === 'plank') return FRASI.stopPlank;
  const f = prossima();
  if (t.cavallo === true && tipo !== 'rampa') return f ? FRASI.esercizioFinito + f : FRASI.fine;
  return FRASI.vai + f;
}

export function creaEsecutoreEffetti(d: {
  vista: () => VistaTimer; allenamento: () => AllenamentoPerTimer; celebra: () => Celebrazioni;
  voce: Voce; aptica: Aptica; avvisoPerso: AvvisoPerso; motore: () => MotoreTimer; ora: () => EpochMs;
  /** es. il banner d'aggiornamento può comparire */
  dopoChiusura?: () => void;
  /** App Android: true se il guscio ha già avvisato la fine di questo timer (notifica, suono, voce) mentre l'app non
   *  era in primo piano. Allora qui niente segnali in ritardo (vibrazione, suono, voce, cavallo) e niente avviso perso;
   *  tutto il resto come sempre: la barra col lampo, il plank che segna la serie, il recupero che parte ancorato. */
  giaAvvisato?: (t: StatoTimer) => boolean;
  /** App Android: true se la pagina è rimasta visibile senza interruzioni da prima di t.fine: alla scadenza l'app era
   *  davanti, il guscio ha taciuto perché toccava alla pagina. Se la pagina arriva oltre la tolleranza (timer bloccati
   *  da una finestra di conferma, pagina lenta) nessuno ha ancora avvisato: i segnali della scadenza partono in ritardo,
   *  insieme all'avviso perso. Nel browser non c'è, e al rientro vale «niente segnali in ritardo» (N-02). */
  davanti?: (t: StatoTimer) => boolean;
}): (e: EffettoTimer) => void {
  const testoProssima = (t: StatoTimer): string | null => t.annuncio?.testo ?? d.allenamento().testoProssima();
  const frase = (t: StatoTimer): string => fraseScadenza(t, () => t.annuncio?.frase ?? d.allenamento().fraseProssima());
  const giaAvvisato = (t: StatoTimer): boolean => d.giaAvvisato?.(t) === true;
  /** Lampo dell'ultima scadenza viva: LAMPO_MS da quando la si applica qui, non da t.fine (bp-2 §8.5: un rientro con
   *  1,5 s di ritardo è una scadenza viva e il lampo, unico segnale visivo su iPhone, gli spetta intero). */
  let lampoDi: { fine: EpochMs; dal: EpochMs } | null = null;

  function mostra(e: Extract<EffettoTimer, { k: 'mostra' }>): void {
    const t = d.motore().stato();                  // già scritto: lo storage precede gli effetti
    if (!t) return;
    const tipo = tipoDi(t);
    const inizio = t.inizio ?? t.fine - t.tot * 1000;
    const info: InfoTimerVisibile = {
      tipo, label: t.label, restanteMs: e.restanteMs, totMs: Math.max(0, t.fine - inizio), frazione: e.frazione,
      scaduto: e.scaduto, cavallo: t.cavallo === true && tipo !== 'rampa' && tipo !== 'plank',
      lampo: e.scaduto && t.esito === 'festeggiato' && lampoDi?.fine === t.fine && d.ora() - lampoDi.dal < LAMPO_MS,
    };
    d.vista().timer(info);
  }

  /** Il plank finito segna la serie da solo (INV-128) passando da P08; C-13: senza seduta valida non scrive nulla. */
  function plank(t: StatoTimer, viva: boolean, muto: boolean): void {
    const al = d.allenamento();
    const esito = al.segnaPlank(t.exId ?? '', t.idx ?? 0, t.tot, t.fine, viva, t.sessId ?? null);
    const conRecupero = esito.segnata && esito.restano > 0 && esito.recSec > 0;
    // Vivo con recupero: basta avvia(), che sostituisce il plank (gen++, timeout annullato, chiave sovrascritta). Un
    // ferma() in mezzo darebbe un «chiudi» fra plank e recupero: Focus Bar a null, dopoChiusura con il banner
    // d'aggiornamento che compare durante il recupero (bp-2 §6.3) e il wake lock rilasciato e richiesto fuori dal gesto.
    if (viva && !conRecupero) d.motore().ferma();
    const base = { tipo: 'plank' as const, fineAlle: t.fine, label: t.label };
    if (!esito.segnata) {
      if (!muto) d.avvisoPerso.mostra({ ...base, prossima: testoProssima(t) }, d.ora());
      return;
    }
    const fineRec = t.fine + esito.recSec * 1000;
    const avvia = (): void => {
      d.motore().avvia({
        sec: esito.recSec, label: esito.nome, tipo: 'recupero', inizio: t.fine,          // ancorato alla fine del plank
        ...(t.sessId !== undefined ? { sessId: t.sessId } : {}),
      });
    };
    if (viva) {
      if (conRecupero) avvia();
      else if (esito.ultimo) d.celebra().cavallata();                                    // ultimo plank: il cavallo
      return;
    }
    // persa: in silenzio. Prima il recupero (il suo avvio chiude l'avviso), poi l'avviso.
    const dati: DatiAvvisoPerso = { ...base, plankSerie: (t.idx ?? 0) + 1, prossima: null };
    if (conRecupero) {
      if (fineRec - d.ora() > COSTANTI.timer.tolleranzaRitardoMs) avvia();
      else dati.fineRecuperoAlle = fineRec;
    }
    if (muto) return;
    dati.prossima = testoProssima(t);
    d.avvisoPerso.mostra(dati, d.ora());
  }

  function viva(t: StatoTimer): void {
    const tipo = tipoDi(t), muto = giaAvvisato(t);
    if (tipo === 'plank') {
      if (!muto) {
        d.aptica.vibra('esercizio', 'sistema');
        d.voce.parla(frase(t));
      }
      plank(t, true, muto);
      return;
    }
    lampoDi = { fine: t.fine, dal: d.ora() };
    if (!muto) {
      if (t.cavallo === true && tipo !== 'rampa') d.celebra().cavallata();   // galoppo incluso
      else d.aptica.vibra('recupero', 'sistema');    // recupero, riscaldamento, stretching, rampa: mai cavallo nella rampa
      d.voce.parla(frase(t));
    }
    mostra({ k: 'mostra', restanteMs: 0, frazione: 0, scaduto: true });   // la Focus Bar riceve il lampo, per ultima
  }

  function persa(t: StatoTimer): void {
    const tipo = tipoDi(t), muto = giaAvvisato(t);
    const inRitardo = !muto && d.davanti?.(t) === true;      // gli stessi segnali di viva(), adesso
    if (tipo === 'plank') {
      if (inRitardo) {
        d.aptica.vibra('esercizio', 'sistema');
        d.voce.parla(frase(t));
      }
      plank(t, false, muto);
      return;
    }
    if (inRitardo) {
      if (t.cavallo === true && tipo !== 'rampa') d.celebra().cavallata();
      else d.aptica.vibra('recupero', 'sistema');
      d.voce.parla(frase(t));
    }
    if (!muto) d.avvisoPerso.mostra({ tipo, fineAlle: t.fine, label: t.label, prossima: testoProssima(t) }, d.ora());
  }

  return (e: EffettoTimer): void => {
    switch (e.k) {
      case 'mostra': mostra(e); break;
      case 'avviso-dieci': d.voce.parla(e.plank ? FRASI.dieciPlank : FRASI.dieci); break;
      case 'scadenza-viva': viva(e.t); break;
      case 'scadenza-persa': persa(e.t); break;
      case 'chiudi':
        d.vista().timer(null);
        d.dopoChiusura?.();
        break;
    }
  };
}
