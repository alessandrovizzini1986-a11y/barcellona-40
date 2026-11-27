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

export function creaEsecutoreEffetti(d: {
  vista: () => VistaTimer; allenamento: () => AllenamentoPerTimer; celebra: () => Celebrazioni;
  voce: Voce; aptica: Aptica; avvisoPerso: AvvisoPerso; motore: () => MotoreTimer; ora: () => EpochMs;
  /** es. il banner d'aggiornamento può comparire */
  dopoChiusura?: () => void;
}): (e: EffettoTimer) => void {
  const testoProssima = (t: StatoTimer): string | null => t.annuncio?.testo ?? d.allenamento().testoProssima();
  const fraseProssima = (t: StatoTimer): string => t.annuncio?.frase ?? d.allenamento().fraseProssima();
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
  function plank(t: StatoTimer, viva: boolean): void {
    const al = d.allenamento();
    const esito = al.segnaPlank(t.exId ?? '', t.idx ?? 0, t.tot, t.fine, viva, t.sessId ?? null);
    const conRecupero = esito.segnata && esito.restano > 0 && esito.recSec > 0;
    // Vivo con recupero: basta avvia(), che sostituisce il plank (gen++, timeout annullato, chiave sovrascritta). Un
    // ferma() in mezzo darebbe un «chiudi» fra plank e recupero: Focus Bar a null, dopoChiusura con il banner
    // d'aggiornamento che compare durante il recupero (bp-2 §6.3) e il wake lock rilasciato e richiesto fuori dal gesto.
    if (viva && !conRecupero) d.motore().ferma();
    const base = { tipo: 'plank' as const, fineAlle: t.fine, label: t.label };
    if (!esito.segnata) {
      d.avvisoPerso.mostra({ ...base, prossima: testoProssima(t) }, d.ora());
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
    dati.prossima = testoProssima(t);
    d.avvisoPerso.mostra(dati, d.ora());
  }

  function viva(t: StatoTimer): void {
    const tipo = tipoDi(t);
    if (tipo === 'plank') {
      d.aptica.vibra('esercizio', 'sistema');
      d.voce.parla(FRASI.stopPlank);
      plank(t, true);
      return;
    }
    lampoDi = { fine: t.fine, dal: d.ora() };
    if (t.cavallo === true && tipo !== 'rampa') {
      d.celebra().cavallata();                       // galoppo incluso
      const f = fraseProssima(t);
      d.voce.parla(f ? FRASI.esercizioFinito + f : FRASI.fine);
    } else {
      d.aptica.vibra('recupero', 'sistema');         // recupero, riscaldamento, stretching, rampa: mai cavallo nella rampa
      d.voce.parla(FRASI.vai + fraseProssima(t));
    }
    mostra({ k: 'mostra', restanteMs: 0, frazione: 0, scaduto: true });   // la Focus Bar riceve il lampo, per ultima
  }

  function persa(t: StatoTimer): void {
    const tipo = tipoDi(t);
    if (tipo === 'plank') {
      plank(t, false);
      return;
    }
    d.avvisoPerso.mostra({ tipo, fineAlle: t.fine, label: t.label, prossima: testoProssima(t) }, d.ora());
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
