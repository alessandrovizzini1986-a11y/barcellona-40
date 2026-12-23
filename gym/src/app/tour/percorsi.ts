/* Spotlight Tour: i percorsi come dati (D-T1, D-T6). Ogni passo dice la tab, i bersagli in ordine di preferenza, l'icona,
   il titolo e il testo; il motore (motore.ts) li legge e non sa nulla del contenuto. Testi verificati sul codice
   (SPEC-TOUR §3, CRITICA M2): dove la missione descrive una funzione diversa da quella vera, il testo dice quella vera
   (differenze in DA_VERIFICARE.md). Un ripiego si tiene solo se mostra la stessa cosa che il testo nomina; altrimenti la
   card va al centro, senza buco (D-T8, CRITICA G4). \u00a0 = spazio indivisibile. Il trainer ha solo Storico e Report
   (la Scheda non c'è in vista trainer): i suoi passi stanno su quelle due viste. */
import type { IdVista } from '../../types.ts';
import { CHIAVI_LS } from '../../costanti.ts';

/** Un candidato bersaglio: il primo della lista che c'è ed è visibile vince. `unione`: il rettangolo è l'unione dei due.
 *  `margineV`: di quanto il buco gonfia il bersaglio in alto e in basso, se meno degli 8 px di GEOMETRIA.margine
 *  (bersagli attaccati a un testo che il buco taglierebbe a metà, o una barra fissa con la pagina che scorre sotto).
 *  `cima`: il testo parla della parte alta del bersaglio; se la card deve coprirne un pezzo, copre il fondo
 *  (posizionaCard). Non sulla mappa dei muscoli, dove in cima ci sono solo le teste. */
export interface Bersaglio { readonly sel: string; readonly unione?: string; readonly margineV?: number; readonly cima?: boolean }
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
  readonly id: 'atleta' | 'trainer' | 'novita-trainer';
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
      // 23/12: con «Oggi» (IronHorse 3) il benvenuto e «Inizia» stanno lì; senza, hero e card di sempre
      bersagli: [{ sel: '#oggi .og-titolo', unione: '#oggi .og-sotto', cima: true }, { sel: '#hero .top', unione: '#hero .sprog', cima: true }, { sel: '#hero', cima: true }],
      testo: 'L\'anello si riempie a ogni serie spuntata, con serie, volume e durata. Scheda e settimana le calcola l\'app dalla data.' },
    { v: 'allenamento', icona: '▶️', titolo: 'Avvio seduta, zero fantasmi',
      bersagli: [{ sel: '#oggi [data-a="inizia"]' }, { sel: '#prossimo [data-a="inizia"]' }, { sel: '#hero .top' }],
      testo: 'Guardare non salva niente: la seduta nasce con «▶\u00a0Inizia l\'allenamento» o al primo tocco che segna qualcosa.' },
    { v: 'allenamento', icona: '🔢', titolo: 'Il tastierino da sala',
      bersagli: [{ sel: APERTA + ' .serie.next', cima: true }, { sel: APERTA + ' .serie[data-i]', cima: true }],
      testo: 'Tocca il carico: virgola, rapidi come +1,25 / +2,5 e «±\u00a0Assist.» sugli assistiti. «Conferma & Recupera» spunta e avvia il recupero.' },
    { v: 'allenamento', icona: '🔥', titolo: 'Rampa e dischi',
      bersagli: [{ sel: APERTA + ' [data-testid^="rampa-"]', cima: true }],
      testo: 'La rampa propone serie di avvicinamento fuori da volume e record. Sugli attrezzi a dischi, 🧮\u00a0Dischi dice cosa caricare per lato.' },
    { v: 'allenamento', icona: '⏱️', titolo: 'Focus Bar e schermo acceso',
      bersagli: [{ sel: '#focus-bar .fb', margineV: 3 }],
      testo: 'In recupero la barra in basso conta il tempo: −15, +15, ✕ e prossima serie. ☀\u00a0Schermo decide se resta acceso (se il telefono può).' },
    { v: 'allenamento', icona: '🏆', titolo: 'Live PR e la volta scorsa',
      bersagli: [{ sel: APERTA + ' .serie.next .sotto' }, { sel: APERTA + ' .serie .sotto' }],
      testo: '«prima\u00a0…» è la volta scorsa. Batti un record: ★\u00a0NEW\u00a0PR, anche sull\'1RM stimato. Il record di carico spuntato fa festa.' },
    { v: 'storico', icona: '💪', titolo: 'Storico e mappa dei muscoli',
      bersagli: [{ sel: '#storicoHub [data-p="muscoli"]' }],
      testo: 'Lo Storico è un riepilogo: tocca una card per il dettaglio. In «Muscoli» la sagoma con le serie a settimana per muscolo.' },
    { v: 'storico', icona: '🔒', titolo: 'Backup blindato e Briefing AI',
      bersagli: [{ sel: '#storicoHub [data-p="dati"]' }],
      testo: 'Backup cifrato AES-256 e 5\u00a0copie automatiche in «Dati e backup»; il 🤖\u00a0Briefing AI in «Ultima seduta».' },
  ],
};

/** Novità chiesta da Stefano il 29/11/2026: la tabella «Settimana per esercizio» in cima allo Storico (settimana.ts).
 *  È il passo 4 del tour del trainer e, da solo, il percorso PERCORSO_NOVITA_TRAINER per chi il tour l'aveva già visto. */
const PASSO_NOVITA_SETTIMANA: Passo = {
  v: 'storico', icona: '🆕', titolo: 'Novità, su tua richiesta',
  bersagli: [{ sel: '#storicoHub [data-p="scheda"]' }],
  testo: 'Come hai chiesto: tocca la card della scheda per le 6 settimane affiancate di ogni esercizio, o «Settimana» per una.',
  testoSenzaDati: 'Come hai chiesto: con le sedute pubblicate qui vedi una riga per esercizio, settimana per settimana.',
};

/** Vista trainer (D-T3…D-T6): 6 passi (il 4° è la novità «Settimana per esercizio») su Storico e Report, ultimo bottone «Chiudi Tour», solo la sua chiave; alla chiusura
 *  si torna dove si era (Storico, o Report con ?trainer=report). I testi «senza dati» valgono a zero sedute pubblicate e
 *  in errore (chiave mancante o errata, niente di pubblicato), quando l'archivio è vuoto (CRITICA M2d per il passo 5; il
 *  passo 1 non promette allenamenti che il buco, col riquadro dell'errore, non mostra). */
export const PERCORSO_TRAINER: Percorso = {
  id: 'trainer', ultimo: 'Chiudi Tour', chiaviFine: [CHIAVI_LS.tourTrainer, CHIAVI_LS.novitaTrainer], vistaFine: null, toastFine: false,
  passi: [
    { v: 'storico', icona: '🧑‍🏫', titolo: 'Vista trainer: sola lettura',
      bersagli: [{ sel: '[data-testid="banner-trainer"]' }, { sel: '#tbanner' }],
      testo: 'Qui guardi gli allenamenti che Alessandro ha pubblicato: niente si modifica né si cancella. Il tour lo riapri dal «?» in alto.',
      testoSenzaDati: 'Qui vedrai gli allenamenti che Alessandro pubblica: niente si modifica né si cancella. Il tour lo riapri dal «?» in alto.' },
    { v: 'storico', icona: '🔑', titolo: 'La chiave è nel link',
      bersagli: [{ sel: '[data-testid="errore-trainer"]' }, { sel: '[data-testid="banner-trainer"] > span', margineV: 4 }, { sel: '[data-testid="banner-trainer"]' }],
      testo: 'Niente password né file: lo storico arriva cifrato e lo apre la chiave in fondo al link (#k=…). Se non si apre, qui leggi perché.' },
    { v: 'storico', icona: '🎯', titolo: 'Colpo d\'occhio e stalli',
      bersagli: [{ sel: '#storicoHub [data-p="seduta"]' }],
      testo: 'L\'anello è la % di serie a target dell\'ultima seduta. Tocca la card: esito e RIR per esercizio, stallo e fatica.',
      testoSenzaDati: 'Qui comparirà l\'ultima seduta a colpo d\'occhio: % a target, serie e volume. Per ora non c\'è nulla di pubblicato.' },
    PASSO_NOVITA_SETTIMANA,
    { v: 'storico', icona: '💪', titolo: 'Muscoli e progressione',
      bersagli: [{ sel: '#storicoHub [data-p="muscoli"]' }],
      testo: 'Serie a settimana per muscolo. Tocca la card per la mappa: un muscolo mostra gli esercizi. In «Progressi» il grafico.',
      testoSenzaDati: 'Quando arrivano le serie, la figura si colora muscolo per muscolo: serie a settimana, 7\u00a0giorni o media 4\u00a0settimane.' },
    { v: 'report', icona: '🖨️', titolo: 'Report e PDF',
      bersagli: [{ sel: '#view-report .noprint' }, { sel: '#btnPrint' }],
      testo: 'Qui leggi la scheda: target contro eseguito, settimana per settimana. Scegli periodo o allenamento, poi «Salva PDF».',
      testoSenzaDati: 'Con le sedute pubblicate qui leggi target contro eseguito. Scegli periodo o singolo allenamento, poi «Salva PDF».' },
  ],
};

/** Novità del 01/12: lo Storico in riepilogo (card grandi, dettaglio al tocco). Solo nel percorso della novità. */
const PASSO_RIEPILOGO: Passo = {
  v: 'storico', icona: '🗂️', titolo: 'Storico in riepilogo',
  bersagli: [{ sel: '#storicoHub [data-p="seduta"]' }],
  testo: 'Niente più pagine lunghe: ogni card riassume, toccala per il dettaglio. «‹ Storico» o il tasto indietro per tornare.',
};

/** Le novità per chi aveva già visto il tour del trainer: parte da sola una volta (trainer.ts). */
export const PERCORSO_NOVITA_TRAINER: Percorso = {
  id: 'novita-trainer', ultimo: 'Chiudi', chiaviFine: [CHIAVI_LS.novitaTrainer], vistaFine: null, toastFine: false,
  passi: [PASSO_RIEPILOGO, PASSO_NOVITA_SETTIMANA],
};
