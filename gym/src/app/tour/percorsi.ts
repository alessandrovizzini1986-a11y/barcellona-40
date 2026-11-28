/* Spotlight Tour: i percorsi come dati (D-T1, D-T6). Ogni passo dice la tab, i bersagli in ordine di preferenza, l'icona,
   il titolo e il testo; il motore (motore.ts) li legge e non sa nulla del contenuto. Testi verificati sul codice
   (SPEC-TOUR §3, CRITICA M2): dove la missione descrive una funzione diversa da quella vera, il testo dice quella vera
   (differenze in DA_VERIFICARE.md). Un ripiego si tiene solo se mostra la stessa cosa che il testo nomina; altrimenti la
   card va al centro, senza buco (D-T8, CRITICA G4). \u00a0 = spazio indivisibile. Il percorso del trainer si aggiunge
   qui con lo stesso tipo. */
import type { IdVista } from '../../types.ts';
import { CHIAVI_LS } from '../../costanti.ts';

/** Un candidato bersaglio: il primo della lista che c'è ed è visibile vince. `unione`: il rettangolo è l'unione dei due. */
export interface Bersaglio { readonly sel: string; readonly unione?: string }
export interface Passo {
  readonly v: IdVista;
  /** In ordine di preferenza: il primo è il bersaglio vero, gli altri i ripieghi. Nessuno visibile → card al centro, senza buco. */
  readonly bersagli: readonly Bersaglio[];
  readonly icona: string;
  readonly titolo: string;
  readonly testo: string;
  /** Si usa al posto di `testo` se chiuseConSerie(s.dominio) è vuoto (zero sedute chiuse con serie, archivio non caricato). */
  readonly testoSenzaDati?: string;
}
export interface Percorso {
  readonly id: 'atleta' | 'trainer';
  readonly passi: readonly Passo[];
  /** Etichetta di [data-a=tut-avanti] all'ultimo passo. */
  readonly ultimo: string;
  /** Chiavi che si scrivono a '1' alla chiusura con Salta, Esc o l'ultimo bottone (D-T2, D-T3). */
  readonly chiaviFine: readonly string[];
  /** Vista in cui si finisce con l'ultimo bottone (in cima); null = si torna dove si era. */
  readonly vistaFine: IdVista | null;
  /** true: con l'ultimo bottone il toast testo('tutorial.fine') «Pronto: buon allenamento 💪». */
  readonly toastFine: boolean;
}

/** La prima card aperta della lista (le chiuse non hanno righe). */
const APERTA = '#workoutList article.ex:not(.chiuso)';

export const PERCORSO_ATLETA: Percorso = {
  id: 'atleta', ultimo: 'Inizia a spingere', chiaviFine: [CHIAVI_LS.tourAtleta, CHIAVI_LS.tutorial],
  vistaFine: 'allenamento', toastFine: true,
  passi: [
    { v: 'allenamento', icona: '⚡', titolo: 'Benvenuto in IronHorse 2.0',
      bersagli: [{ sel: '#hero .top', unione: '#hero .sprog' }, { sel: '#hero' }],
      testo: 'L\'anello si riempie a ogni serie spuntata, con serie, volume e durata. Scheda e settimana le calcola l\'app dalla data.' },
    { v: 'allenamento', icona: '▶️', titolo: 'Avvio seduta, zero fantasmi',
      bersagli: [{ sel: '#prossimo [data-a="inizia"]' }, { sel: '#hero .top' }],
      testo: 'Guardare non salva niente: la seduta nasce con «▶\u00a0Inizia l\'allenamento» o al primo tocco che segna qualcosa.' },
    { v: 'allenamento', icona: '🔢', titolo: 'Il tastierino da sala',
      bersagli: [{ sel: APERTA + ' .serie.next' }, { sel: APERTA + ' .serie[data-i]' }],
      testo: 'Tocca il carico: virgola, rapidi come +1,25 / +2,5 e «±\u00a0Assist.» sugli assistiti. «Conferma & Recupera» spunta e avvia il recupero.' },
    { v: 'allenamento', icona: '🔥', titolo: 'Rampa e dischi',
      bersagli: [{ sel: APERTA + ' [data-testid^="rampa-"]' }],
      testo: 'La rampa propone serie di avvicinamento fuori da volume e record. Sugli attrezzi a dischi, 🧮\u00a0Dischi dice cosa caricare per lato.' },
    { v: 'allenamento', icona: '⏱️', titolo: 'Focus Bar e schermo acceso',
      bersagli: [{ sel: '#focus-bar .fb' }],
      testo: 'In recupero la barra in basso conta il tempo: −15, +15, ✕ e prossima serie. ☀\u00a0Schermo decide se resta acceso (se il telefono può).' },
    { v: 'allenamento', icona: '🏆', titolo: 'Live PR e la volta scorsa',
      bersagli: [{ sel: APERTA + ' .serie.next .sotto' }, { sel: APERTA + ' .serie .sotto' }],
      testo: '«prima\u00a0…» è la volta scorsa. Se batti un record compare ★\u00a0NEW\u00a0PR, anche sull\'1RM stimato; il record di carico, spuntato, fa festa.' },
    { v: 'storico', icona: '💪', titolo: 'Storico e mappa dei muscoli',
      bersagli: [{ sel: '#mappaMuscoli .mfig' }, { sel: '#mappaMuscoli' }],
      testo: 'La sagoma si colora con le serie a settimana: tocca un muscolo colorato per vedere da dove arrivano. Più giù MEV, MAV e MRV indicativi.' },
    { v: 'storico', icona: '🔒', titolo: 'Backup blindato e Briefing AI',
      bersagli: [{ sel: '#datiHost .dati-card' }, { sel: '#btnExport' }],
      testo: 'Backup cifrato AES-256 e 5\u00a0copie di sicurezza automatiche. Più su, 🤖\u00a0Briefing per coach AI: un riepilogo anonimo da copiare.' },
  ],
};
