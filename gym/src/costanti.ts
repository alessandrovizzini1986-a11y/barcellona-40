/* Costanti della 1.0 (inventario §25) e nomi di storage. Un valore cambiato rispetto alla 1.0 ha il commento «2.0». */
import type { FirmaAptica } from './types.ts';

/** Chiavi localStorage (INV-004): la 2.0 non ne cancella nessuna (eccezione: gym_timer_v1 a timer finito, r.2801). */
export const CHIAVI_LS = {
  dati: 'gym_v1', bak: 'gym_v1_bak', timer: 'gym_timer_v1', noAuto: 'gym_noauto', voce: 'gym_voce',
  tutorial: 'gym_tut_v1', bozzaV1: 'palestra_dati_v1',
  schermo: 'gym_schermo_v1',            // 2.0: modalità schermo acceso (bp-2 §7.1)
  tourAtleta: 'tour_athlete_v2_done',   // 2.0: Spotlight Tour atleta visto (D-T2)
  tourTrainer: 'tour_trainer_v2_done',  // 2.0: tour del trainer visto; l'unica scrittura locale della vista trainer (D-T3)
  elenco: 'gym_elenco',                   // 3.0: '1' = «Inizia» apre l'elenco di sempre invece di «una serie alla volta»
  blocco: 'gym_blocco_v1',               // 2.0: cronometro EMOM/AMRAP in corso (dominio/blocco.ts); si toglie a fine blocco
  novitaTrainer: 'tour_trainer_novita_hub_done',  // 2.0: passo «Novità» (Settimana per esercizio, Tutta la scheda) visto; flag come D-T3
  benvenutoApp: 'gym_app_benvenuto',     // 3.0, app Android: '1' = al primo avvio si è scelto «Comincio da zero»
  notificheApp: 'gym_app_notifiche',     // 3.0, app Android: quando si è proposto l'ultima volta il permesso delle notifiche (epoch ms)
} as const;

/** IndexedDB (bp-1 §8.1): nome unico perché l'origine *.github.io è condivisa con altre app. */
export const IDB = {
  nome: 'ironhorse_barcellona40',
  versione: 1,
  store: { kv: 'kv', snapshot: 'snapshot', legacy: 'legacy' },
  kv: { stato: 'stato', meta: 'meta', diagnostica: 'diagnostica', segreti: 'segreti' },
  slot: ['bak_0', 'bak_1', 'bak_2', 'bak_3', 'bak_4'],
  timeoutAperturaMs: 4000,
} as const;

/** Firme aptiche r.1062–1071 e galoppo r.1728 (INV-114): solo vibrazione, mai suoni. */
export const HAP: Readonly<Record<FirmaAptica, readonly number[]>> = {
  tap: [8], step: [6], serie: [22], esercizio: [26, 55, 26], pr: [35, 45, 35, 45, 150],
  volume: [20, 40, 20, 40, 20, 40, 140], obiettivo: [45, 70, 45, 70, 200],
  sessione: [60, 80, 40, 80, 40, 80, 240], recupero: [220, 110, 220], annulla: [10, 40, 10],
  galoppo: [70, 60, 40, 50, 180, 90, 230],
};

export const COSTANTI = {
  raggioPalestraM: 150,                                                    // r.1875
  raggioTerraM: 6_371_000,                                                 // r.1910
  pesoMediaCoordinate: 3,                                                  // (vecchia·3 + nuova)/4, r.1932
  geolocalizzazione: { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },   // r.1949
  toastMs: 2600, toastUscitaMs: 320,                                       // r.3437
  festa: { coriandoli: 34, rimozioneMs: 2400, cadutaMinS: 1.4, cadutaMaxS: 2.7, ritardoMaxS: 0.45 },  // r.1759–1768
  coriandoli: { record: 44, completato: 60, perfetta: 56, settimana: 50, volume: 50, traguardo: 52, ritmo: 46, rtVeloce: 40 },
  cavallo: { schegge: 14, distanzaMin: 140, distanzaMax: 260, rimozioneMs: 2000, animazioneS: 1.9 },  // r.1743–1750, r.304
  timer: {
    chiusuraDopoMs: 10_000,                                                // r.2838
    avvisoDieci: { daMs: 8000, aMs: 10_500, totMinSec: 30 },               // r.2842
    tolleranzaRitardoMs: 3000,                                             // 2.0: oltre, scadenza "persa" (bp-2 §8.1)
    passoFocusBarS: 15,                                                    // 2.0: −15/+15 al posto di +30 (r.2851)
  },
  rt: { tickMs: 1000, limiteS: 480, base: 30, passo: 5 },                  // r.2350, r.1157, r.2391
  contestoMs: 30_000,                                                      // r.3545
  finestraRipresaMs: 12 * 3600e3,                                          // r.2163, r.2177
  stepper: { passoKg: 2.5, arrotondamento: 0.25, minKgAssistiti: -200, passoReps: 1, passoTempo: 5 },  // r.1579, r.2423
  stimaDurata: { recDefaultS: 60, extraS: 40 },                            // r.2111
  aderenza: { verde: 95, arancio: 75, scarico: 80 },                       // r.3054, r.3116, r.2997
  stallo: { valori: 4, ultimi: 3 },                                        // r.2991
  epleyMaxRip: 15,                                                         // r.2938
  traguardi: [1, 5, 10, 25, 50, 100], ritmoSettimana: 3,                   // r.2538, r.2541
  volumeGruppiGiorni: 28, sogliaGruppoDebole: 0.5,                         // r.3140, r.3174
  report: { periodi: [28, 56, 84, 0], predefinito: 56, stampaDopoMs: 80 }, // r.3235–3245, r.3358
  grafico: { w: 560, h: 180, margine: 30 }, spark: { w: 96, h: 30 },       // r.3197, r.3001
  radar: { r: 74, cx: 150, cy: 112, w: 300, h: 236 },                      // r.3152
  scrollSuccessivoMs: 380, headerCompattoPx: 60,                           // r.2356, r.3473
  tutorial: { avvioMs: 900, scrollMs: 160, disegnoMs: 120, margine: 8, spazio: 240 },   // r.3569, r.3396–3410
  toastRipresaMs: 700, toastCopiaSicurezzaMs: 900,                         // r.3519, r.1595
  revocaUrlMs: 60_000,                                                     // 2.0: la 1.0 revocava subito o dopo 4 s (A7)
  voce: { bassa: 0.35, media: 0.8, rate: 1.05 },                           // r.2741, r.2767
  inattivitaSchermoMs: 20 * 60_000,                                        // 2.0: bp-2 §7.1
  /** 22/12: repository dedicato con l'archivio cifrato per Stefano (condivisione/online.ts). */
  online: { proprietario: 'alessandrovizzini1986-a11y', repo: 'ironhorse-dati', file: 'storico.enc.json', attesaLetturaMs: 4000 },
  limiteFileByte: 10 * 1024 * 1024,                                        // 2.0: bp-1 §13.2
  antirimbalzoCicloVitaMs: 250,                                            // 2.0: visibilitychange+pageshow+focus = un rientro (C-04)
} as const;

/** 2.0 (D-32, C-27): colori fuori dal CSS (meta theme-color, manifest, trainer.html). Una sola fonte per i test
 *  (P05 manifest, P12 meta.spec): se l'utente cambia idea (§10, domanda 8) si cambia qui e in token.css.
 *  Valori «Tactical Dark Forge» (P14, SPEC §4.15); chiavi invariate, i nomi restano quelli storici della 1.0. */
export const COLORI_META = {
  tema: '#0B0E13',          // theme-color e background_color: segue il canvas --e0 (la 1.0 aveva #08090B)
  limeIdentita: '#F59E0B',  // identità piena = --lime-id, ambra: inizio dell'anello (#rg), «VAI!», cavallo
  accento: '#F59E0B',       // --acc, ambra del marchio: testo e accenti piccoli
  testo: '#F1F5F9',         // --testo
} as const;
