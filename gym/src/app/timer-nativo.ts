/* Il doppio nativo del timer (app Android, capacità «timer» del ponte). A pagina nascosta il motore non conta e non
   segnala (INV-230): nell'app il guscio tiene lo stesso conto alla rovescia in una notifica e, se alla scadenza l'app non
   è in primo piano, avvisa lui con suono, vibrazione e la frase a voce.
   osserva() è il dopoStato del motore: arriva a ogni giro, e manda «timer» o «timer-ferma» solo quando cambia qualcosa
   di ciò che il guscio deve sapere (scadenza, durata, testi, frase, livello della voce). Così passano di qui, senza
   altri agganci, avvio, ±15, fermo, riconciliazione, il cambio della prossima serie a recupero in corso e il motore
   di sintesi del telefono che diventa pronto dopo l'avvio del timer.
   Titolo e testo sono quelli della Focus Bar; la frase è quella che la pagina direbbe alla scadenza viva.
   avvisato() è il giaAvvisato degli effetti: chiede al guscio se la fine di quel timer l'ha già segnalata lui. */
import { COSTANTI } from '../costanti.ts';
import { FRASI } from '../feedback/frasi.ts';
import type { MessaggioNativo, Ponte } from '../nativo/ponte.ts';
import { fraseScadenza } from '../timer/effetti.ts';
import { tipoDi } from '../timer/nucleo.ts';
import type { AllenamentoPerTimer, EpochMs, StatoTimer, Voce } from '../types.ts';
import { testiTimer } from '../ui/strumenti/focus-bar-stato.ts';

/** Testi della notifica di fine timer (il catalogo di ui/testi.ts non li ha). `plankTesto`: a pagina nascosta il recupero
 *  dopo la tenuta non parte (lo avvia la pagina, al rientro), quindi la notifica dice di riaprire l'app. */
export const T_FINE = {
  recupero: 'Recupero finito', plank: 'Plank finito', tempo: '{label}: tempo finito',
  plankTesto: FRASI.stopPlank + ' Riapri IronHorse per continuare.',
} as const;

/** ±15 cambia la scadenza e lascia l'id del motore: per il guscio ogni scadenza è un timer a sé, così «l'ho già
 *  avvisato» non passa da un conto a quello dopo. */
const idDi = (t: StatoTimer): string => (t.id ?? '') + '@' + String(t.fine);

export function creaTimerNativo(d: {
  ponte: Ponte; allenamento: () => AllenamentoPerTimer; voce: Pick<Voce, 'livello' | 'disponibile'>; ora: () => EpochMs;
}): { osserva: (t: StatoTimer | null) => void; avvisato: (t: StatoTimer) => boolean } {
  let ultimo: string | null = null;

  function messaggio(t: StatoTimer): MessaggioNativo {
    const tipo = tipoDi(t), al = d.allenamento();
    // la prossima serie come la leggono la Focus Bar e gli effetti: l'annuncio del timer, altrimenti l'allenamento (C-14, C-18)
    const testi = testiTimer(tipo, t.label, t.annuncio?.testo ?? al.testoProssima());
    const lvl = d.voce.livello();
    return {
      tipo: 'timer', id: idDi(t), fine: t.fine, tot: t.tot, ...testi,
      fineTitolo: tipo === 'plank' ? T_FINE.plank : tipo === 'riscaldamento' || tipo === 'stretching' ? T_FINE.tempo.replace('{label}', t.label) : T_FINE.recupero,
      fineTesto: tipo === 'plank' ? T_FINE.plankTesto : testi.testo,
      // la frase solo se sul telefono c'è chi la dice: senza motore di sintesi il guscio non deve contarla come avviso
      ...(lvl === 'off' || !d.voce.disponibile() ? {} : {
        frase: fraseScadenza(t, () => t.annuncio?.frase ?? al.fraseProssima()), volume: COSTANTI.voce[lvl], velocita: COSTANTI.voce.rate,
      }),
    };
  }

  return {
    osserva(t: StatoTimer | null): void {
      // scaduto a pagina nascosta e non ancora riconciliato (niente beep): se ne sta occupando il guscio, non lo si disturba
      if (t && t.beep !== 1 && t.fine <= d.ora()) return;
      const m: MessaggioNativo = t && t.beep !== 1 ? messaggio(t) : { tipo: 'timer-ferma' };
      const k = JSON.stringify(m);
      if (k === ultimo) return;
      ultimo = k;
      d.ponte.invia(m);
    },
    avvisato: (t: StatoTimer): boolean => d.ponte.invia({ tipo: 'timer-esito', id: idDi(t) })?.avvisato === true,
  };
}
