/* =====================================================================================================
   IronHorse 2.0 · tipi condivisi (contratto §2). SOLO TIPI. Chi ha bisogno di un tipo nuovo condiviso lo
   segnala: questo file non si modifica dopo il pacchetto P01.
   Riferimenti: r.N = riga di public/gym/index.html della 1.0 (commit 8bb76de).
   ===================================================================================================== */

/* ───────────────────────────── 0. Base ───────────────────────────── */

/** 'AAAA-MM-GG' nel fuso del telefono (mai toISOString, r.1057). */
export type DataISO = string;
/** Millisecondi da epoch (Date.now()). */
export type EpochMs = number;
export type IdGruppo = 'gambe' | 'dorso' | 'petto' | 'spalle' | 'braccia' | 'core';
export type TipoEsercizio = 'carico' | 'tempo' | 'rt';
export type ModoApp = 'proprietario' | 'trainer';

/* ───────────────────── 1. Catalogo (dati del trainer, r.1076–1081, 1176–1185, 1326–1330) ───────────────────── */

/** [carico, rip] · [carico, ripMin, ripMax] · [carico, 'max']. carico null = corpo/elastico, negativo = assistenza. */
export type RigaSerie =
  | readonly [carico: number | null, rip: number]
  | readonly [carico: number | null, ripMin: number, ripMax: number]
  | readonly [carico: number | null, max: 'max'];
/** Una riga per settimana: Settimane[w-1] = serie della settimana w. */
export type Settimane = readonly (readonly RigaSerie[])[];

export interface ProgKgMax {
  readonly tipo: 'kgMax'; readonly base: number; readonly passo: number;
  readonly soglia: number; readonly serie: number; readonly rip: number;
}
export interface ProgDip {
  readonly tipo: 'dip'; readonly base: number; readonly rip: number; readonly serie: number;
  readonly passoKg: number; readonly ripScala: number; readonly settScala: number;
}
export type Prog = ProgKgMax | ProgDip;

/** Blocco a tempo (Scheda 3): EMOM = una serie a ogni inizio minuto per `min` minuti (con `alterna` il superset di cui
 *  l'esercizio è il primo: minuti dispari lui, pari il partner); AMRAP = conto alla rovescia di `min` minuti in cui si
 *  contano le ripetizioni, `ripRound` per ogni round. Un valore per settimana della scheda. Lo usa il cronometro dei
 *  blocchi (dominio/blocco.ts); le serie restano quelle di `w`. */
export interface BloccoDef {
  readonly tipo: 'emom' | 'amrap';
  readonly min: readonly number[];
  readonly ripRound?: readonly number[];
  readonly alterna?: true;
}

export interface EsercizioComune {
  readonly id: string; readonly n: string; readonly gruppo: IdGruppo;
  readonly rec: number; readonly recTxt: string;
  readonly nota?: string; readonly attrezzo?: string; readonly modo?: string; readonly regola?: string;
  readonly perMano?: true; readonly assist?: true;
  readonly doppio?: 'lato' | 'mano'; readonly uni?: 'gamba' | 'braccio'; readonly passo?: number;
  readonly corpo?: string; readonly corpoBreve?: string;
  readonly ss?: string; readonly ssPos?: 1 | 2; readonly giri?: number;
  readonly ssRec?: number; readonly ssRecTxt?: string;
  readonly blocco?: BloccoDef;
  /** Esercizio a tempo fatto un lato per volta (side plank, Scheda 3): le serie di `w` si alternano sinistro, destro,
   *  sinistro… (serie pari = sinistro), quindi sono il doppio delle serie per lato. */
  readonly lati?: true;
}
export interface EsCarico extends EsercizioComune { readonly tipo: 'carico'; readonly w?: Settimane; readonly prog?: Prog }
export interface EsTempo extends EsercizioComune { readonly tipo: 'tempo'; readonly w: Settimane }
export interface EsRT extends EsercizioComune {
  readonly tipo: 'rt'; readonly rtBase: number; readonly rtStep: number; readonly rtLimite: number;
}
export type EsercizioDef = EsCarico | EsTempo | EsRT;
export type EsConProg = EsCarico & { readonly prog: Prog };

export interface GiornoDef { readonly id: string; readonly nome: string; readonly esercizi: readonly EsercizioDef[] }
export interface VoceRiscaldamento { readonly n: string; readonly min: number; readonly d: string }
export interface SchedaDef {
  readonly id: number; readonly nome: string; readonly obiettivo: string; readonly sedute: number;
  readonly inizio: DataISO; readonly fine: DataISO; readonly settimane: number;
  readonly riscaldamento: readonly VoceRiscaldamento[];
  readonly stretching: { readonly min: number; readonly d: string };
  readonly consigli?: readonly string[];
  readonly giorni: readonly GiornoDef[];
}

/** Pittogrammi FIG (r.1326–1402). */
export type Pt = readonly [number, number];
export type ParteEvidenziata = 'arm' | 'arm2' | 'leg' | 'leg2' | 'torso';
export type AttrezzoFig =
  | readonly ['l', number, number, number, number]
  | readonly ['r', number, number, number, number]
  | readonly ['d', number, number]
  | readonly ['b', number, number, number]
  | readonly ['e', number, number, number, number];
export interface Posa {
  readonly h: Pt; readonly sh: Pt; readonly hip: Pt;
  readonly arm: readonly [Pt, Pt]; readonly arm2?: readonly [Pt, Pt];
  readonly leg: readonly [Pt, Pt, Pt]; readonly leg2?: readonly [Pt, Pt, Pt];
  readonly hi?: readonly ParteEvidenziata[]; readonly eq?: readonly AttrezzoFig[];
}
export type Figure = Readonly<Record<string, readonly [Posa, Posa]>>;
export interface Guida { readonly come: readonly string[]; readonly occhio: readonly string[] }
export type Guide = Readonly<Record<string, Guida>>;

/** Interfaccia minima che la persistenza chiede al catalogo (bp-1 §3). */
export interface SchedaMinima { readonly id: number; readonly inizio: DataISO; readonly settimane: number }
export interface CatalogoMinimo {
  schedaPerId(id: number): SchedaMinima | undefined;
  /** Gli id esercizio non si ripetono tra schede (r.1469): test dedicato in P01. */
  schedaDiEsercizio(exId: string): SchedaMinima | undefined;
  /** = schedaAttiva() di r.1475–1479 su una data qualsiasi: l'ultima con data >= inizio, altrimenti la prima. */
  schedaPerData(iso: DataISO): SchedaMinima;
}
export interface VoceDef { readonly e: EsercizioDef; readonly sc: SchedaDef; readonly g: GiornoDef }
export interface Catalogo extends CatalogoMinimo {
  readonly schede: readonly SchedaDef[];
  readonly fig: Figure;
  readonly guida: Guide;
  schedaPerId(id: number): SchedaDef | undefined;
  schedaDiEsercizio(exId: string): SchedaDef | undefined;
  schedaPerData(iso: DataISO): SchedaDef;
  /** r.1470–1473 */
  voce(exId: string): VoceDef | null;
  defById(exId: string): EsercizioDef | null;
}

/* ───────────────────── 2. Target e scheda "piatta" (r.1547–1588) ───────────────────── */

export interface TargetCarico { readonly kg: number | null; readonly rip: number | null; readonly ripMax: number | null; readonly max: boolean }
export interface TargetRT { readonly rt: number }
/** Forma IDENTICA alla 1.0: {rt} per gli esercizi RT, altrimenti {kg, rip, ripMax, max}. Distinguere con 'rt' in t. */
export type TargetSerie = TargetCarico | TargetRT;

/** appiattisci() r.1572–1584: forma identica (stessi campi, stessi default). */
export interface EsercizioPiatto {
  readonly id: string; readonly nome: string; readonly gruppo: IdGruppo; readonly rec: number; readonly recTxt: string;
  readonly note: string; readonly desc: string; readonly tipo: TipoEsercizio;
  readonly perMano: boolean; readonly assist: boolean;
  readonly attrezzo: string; readonly modo: string; readonly regola: string;
  readonly doppio: '' | 'lato' | 'mano'; readonly uni: '' | 'gamba' | 'braccio';
  readonly fig: boolean; readonly come: readonly string[]; readonly occhio: readonly string[];
  readonly corpo: string; readonly corpoBreve: string; readonly passo: number;
  readonly ss: string; readonly ssPos: 0 | 1 | 2; readonly giri: number; readonly ssRec: number; readonly ssRecTxt: string;
  readonly serie: number; readonly target: readonly TargetSerie[];
  readonly repMin: number; readonly repMax: number;
}
export interface GiornoPiatto { readonly id: string; readonly nome: string; readonly esercizi: readonly EsercizioPiatto[] }
export interface SchedaPiatta { readonly id: number; readonly giorni: readonly GiornoPiatto[] }

/** Storia delle progressioni (r.1520, 1526, 1534): kg/rip registrati PRIMA dell'aumento. */
export type VoceStoria =
  | { readonly w: number; readonly nulla: true; readonly kg: number; readonly rip: number }
  | { readonly w: number; readonly kg: number; readonly rip: number; readonly max: number; readonly su?: string };
export interface StatoProg { readonly kg: number; readonly rip: number; readonly storia: readonly VoceStoria[] }

/* ───────────────────── 3. Stato salvato v4 (bp-1 §3) ───────────────────── */

export interface Serie {
  /** Negativo = assistenza; null = non scritto o corpo libero. */
  kg: number | null;
  /** Ripetizioni, o secondi per tipo 'tempo'. */
  reps: number | null;
  fatta: boolean;
}
export interface DatoRT { reps: number | null; sec: number | null; start: EpochMs | null }
export type ChiaveRiscaldamento = `w${number}` | 'stretch';
export type Riscaldamento = Partial<Record<ChiaveRiscaldamento, boolean>>;
export type Rir = 0 | 1 | 2 | 3;
/** Passo di rampa di riscaldamento fatto (bp-4 §7.4): FUORI da esercizi, non conta mai. */
export interface PassoRampaFatto { kg: number; rip: number; fatta: boolean }

export interface Sessione {
  /** Opaco e immutabile: chiave del merge. Il prefisso data non è fonte di verità. */
  id: string;
  data: DataISO;
  giorno: string;
  /** v4: obbligatorio (dedotto in migrazione come r.1483–1493, poi congelato). */
  scheda: number;
  /** 1..N; per le aperte segue l'ancora (bp-1 §7); per le chiuse non si ricalcola mai. */
  settimana: number;
  chiusa: boolean;
  inizio: EpochMs | null;
  fine: EpochMs | null;
  esercizi: Record<string, Serie[]>;
  rt?: Record<string, DatoRT>;
  warm?: Riscaldamento;
  warmOpen?: boolean;
  luogoId?: string;
  luogoNome?: string;
  pt?: boolean;
  ptEx?: Record<string, boolean>;
  /** Esercizi dichiarati saltati («⏭ Salto questo esercizio», 11/12): la voce e la Focus Bar li passano. */
  saltati?: Record<string, boolean>;
  rir?: Record<string, Rir>;
  note?: string;
  ricostruita?: boolean;
  rampa?: Record<string, PassoRampaFatto[]>;
  /** v4: istante della prima serie completata. */
  ancora?: EpochMs;
  /** v4: chiusura manuale di una seduta "dimenticata". */
  chiusaIl?: EpochMs;
  /** v4: campi noti con tipo sbagliato, conservati invece di perderli. */
  scartati?: Record<string, unknown>;
}
/** Forma minima letta dalle funzioni di calendario (accetta anche sedute v3 non migrate). */
export interface SessioneLike {
  readonly data: DataISO;
  readonly esercizi: Readonly<Record<string, readonly Serie[]>>;
  readonly scheda?: number;
  readonly settimana?: number;
  readonly rt?: Readonly<Record<string, DatoRT>>;
}

export interface Luogo { id: string; nome: string; lat?: number; lng?: number }

export type IdAttrezzoDischi = 'bilanciere-20' | 'bilanciere-15' | 'asta-ez' | 'macchina';
/** Preferenze del calcolatore dischi (bp-3 §10.2). Validazione: interi 0–40 per taglio, base 0–50. */
export interface PrefDischi {
  inventario: Record<string, number>;
  verificato: boolean;
  attrezzi: Record<string, { tipo: IdAttrezzoDischi; base: number }>;
}
export interface Pref { geo: boolean | null; dischi?: PrefDischi }

export interface VoceQuarantena { tipo: 'sessione' | 'luogo'; motivi: string[]; grezzo: unknown; sorgente: string }

export interface Stato {
  v: 4;
  /** Sempre ordinate per (data, inizio ?? 0) con ordinamento STABILE, come r.1617: a parità resta l'ordine di
   *  inserimento (le sedute entrate da un import si accodano prima del riordino). Nessuno spareggio per id (C-31). */
  sessioni: Sessione[];
  luoghi: Luogo[];
  pref: Pref;
  note: Record<string, unknown>;
  /** id scheda (stringa) → testo. Sostituisce `resoconto` della v3. */
  resoconti: Record<string, string>;
  quarantena: VoceQuarantena[];
  legacy?: Record<string, unknown>;
}

export type OrigineDati = 'nuovo' | 'gym_v1' | 'gym_v1_bak' | 'palestra_dati_v1' | 'sito' | 'import';
export type MotivoSnapshot =
  | 'chiusura' | 'manuale'
  | 'pre-import' | 'pre-ripristino' | 'pre-azzeramento' | 'post-azzeramento'
  | 'pre-annulla' | 'pre-scarta-bozza' | 'pre-elimina' | 'pre-adozione-mirror' | 'pre-riconciliazione'
  | 'post-import' | 'post-ripristino';
export interface InfoSlot {
  slot: number; il: EpochMs; motivo: MotivoSnapshot; rev: number;
  chiuse: number; serieFatte: number; firma: string; app: string;
}
export interface Snapshot extends InfoSlot { stato: Stato }
export interface VoceRegistro {
  il: EpochMs;
  tipo: 'migrazione' | 'bonifica' | 'import' | 'mirror' | 'snapshot' | 'idb' | 'azzeramento';
  righe: string[];
}
export interface Meta {
  schema: 4;
  rev: number;
  creatoIl: EpochMs;
  aggiornatoIl: EpochMs;
  origine: OrigineDati;
  noAutoRipristino: boolean;
  /** Lunghezza 5, null = slot vuoto. */
  anelli: (InfoSlot | null)[];
  /** Ultime 50 voci, le più recenti in fondo. */
  registro: VoceRegistro[];
  persistenza: { chiestaIl: EpochMs; concessa: boolean } | null;
  ultimoExportIl: EpochMs | null;
  recuperabili: { sorgente: 'gym_v1' | 'gym_v1_bak' | 'palestra_dati_v1'; ids: string[] }[];
  firmaMirrorAdottato: string | null;
}
export type PatchMeta = Partial<Pick<Meta, 'noAutoRipristino' | 'ultimoExportIl' | 'persistenza' | 'recuperabili'>>;
export interface VoceLegacy { chiave: string; testo: string | null; letteIl: EpochMs }
export interface MarcaMirror { schema: 4; rev: number; firma: string; scrittoIl: EpochMs }

/* ───────────────────── 4. Archivio: l'unica porta di scrittura (bp-1 §12) ───────────────────── */

export type MotivoModifica =
  | 'serie-valore' | 'serie-passo' | 'serie-fatta' | 'serie-tolta' | 'rt' | 'rir' | 'warm' | 'nota-seduta'
  | 'pt' | 'saltati' | 'inizio' | 'luogo' | 'pref' | 'resoconto' | 'rampa'
  | 'chiusura' | 'chiudi-dimenticata' | 'annulla-seduta' | 'scarta-bozza' | 'elimina-seduta'
  | 'import' | 'ripristino-snapshot' | 'recupero-legacy' | 'azzera-storico' | 'azzera-tutto'
  | 'migrazione' | 'adozione-mirror' | 'riconciliazione' | 'bonifica';
export interface Politica {
  rinvioMs: 0 | 400;
  /** Cambia l'insieme o il contenuto delle sedute chiuse → cache del dominio e Contesto da ricalcolare. */
  struttura: boolean;
  snapshot: 'nessuno' | 'pre' | 'post' | 'pre+post';
  consentiCalo: boolean;
  durability: 'strict' | 'default';
}
export type Modalita = 'idb' | 'solo-mirror' | 'sola-lettura';
export type TipoErroreIDB = 'timeout' | 'quota' | 'connessione-persa' | 'conflitto' | 'non-disponibile' | 'altro';
export type ValutazioneMirror = 'assente' | 'illeggibile' | 'allineato' | 'piu-nuovo-nostro' | 'modificato-fuori';
export type SceltaSlot = { slot: 0 | 1 | 2 | 3 | 4 } | { salta: 'duplicato' | 'calo' };

export type EventoArchivio =
  /** modifica(): SINCRONO, subito dopo la mutazione in memoria e il mirror. sostituisci(): dopo il commit IDB riuscito.
   *  Chi ascolta NON chiama modifica()/sostituisci() (§4.4, C-42). */
  | { tipo: 'cambiato'; motivo: MotivoModifica; struttura: boolean; gen: number }
  /** Commit IDB riuscito (utile ai test e alla diagnostica). */
  | { tipo: 'salvato'; motivo: MotivoModifica; rev: number }
  /** Stato ricaricato da IDB. 'errore' = la fn di una modifica() ha lanciato ed è stato ripristinato lo stato di prima. */
  | { tipo: 'ricaricato'; perche: 'altra-finestra' | 'riapertura' | 'conflitto' | 'errore' }
  | { tipo: 'degradato'; causa: TipoErroreIDB }
  | { tipo: 'avviso'; testo: string };

export interface RapportoAvvio {
  origine: OrigineDati;
  migrazione: { da: number; righe: string[] } | null;
  bonifica: { rimosse: number; bozze: number; dimenticate: number };
  mirror: ValutazioneMirror | 'non-letto';
  /** true se la sorgente scelta è gym_v1_bak (toast INV-011 «Ripristinato dalla copia di sicurezza»). */
  daCopiaDiSicurezza: boolean;
  /** Sedute aggiunte da una riconciliazione col mirror riscritto dalla 1.0. */
  riconciliate: number;
  recuperabili: number;
  proponiSito: boolean;
  modalita: Modalita;
  avvisi: string[];
}

/** Accesso grezzo alle chiavi riservate dello store kv (bp-1 §8.1): mai stato, meta, snapshot. */
export interface DepositoKv {
  leggi(chiave: 'diagnostica' | 'segreti'): Promise<unknown>;
  scrivi(chiave: 'diagnostica' | 'segreti', valore: unknown): Promise<void>;
}

export interface Archivio {
  /** Lo stato vivo. Si legge liberamente; si modifica SOLO dentro modifica(). */
  readonly stato: Readonly<Stato>;
  readonly meta: Readonly<Meta>;
  readonly modalita: Modalita;
  /** Cresce a ogni mutazione in memoria. */
  readonly gen: number;
  /** null in vista trainer, in solo-mirror e nei test senza IDB. */
  readonly kv: DepositoKv | null;
  /**
   * Applica `fn` allo stato vivo IN MODO SINCRONO (fn non è async), normalizza (ancora solo sulle sedute toccate da
   * fn, ordine), scrive il mirror gym_v1 in modo sincrono, emette 'cambiato' e restituisce la promessa del commit IDB
   * (serializzato, rinviato di 400 ms per i motivi di digitazione).
   * Errori (C-03): LANCIA in modo sincrono, senza toccare nulla, ErroreSolaLettura (vista trainer) ed ErroreOccupato
   * (un sostituisci() è in volo); se `fn` lancia, lo stato torna com'era prima di `fn` (copia di ripristino, §3.4),
   * niente mirror, commit né 'cambiato', evento 'ricaricato'{perche:'errore'} e l'errore viene rilanciato.
   * La promessa restituita NON rifiuta mai per errori di IDB: quota, conflitto, connessione persa diventano eventi
   * 'degradato' / 'ricaricato' / 'avviso' già mostrati all'utente (§4.4), poi la promessa si risolve.
   */
  modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void>;
  /**
   * Import, ripristini, azzeramenti (C-07): lo stato nuovo arriva già validato. PRIMA il commit IDB (strict, con gli
   * snapshot 'pre' e 'post' della POLITICA nella stessa transazione), POI memoria + mirror + 'cambiato'. Se il commit
   * fallisce non cambia nulla e la promessa RIFIUTA con ErroreIDB (il chiamante mostra l'errore). In solo-mirror:
   * prima il mirror; se il mirror fallisce rifiuta e non cambia nulla. Rifiuta anche con ErroreSolaLettura.
   * Mentre è in volo, modifica() lancia ErroreOccupato.
   */
  sostituisci(nuovo: Stato, motivo: MotivoModifica, opz?: { consentiCalo?: boolean }): Promise<void>;
  aggiornaMeta(patch: PatchMeta): Promise<void>;
  creaSnapshot(opz?: { consentiCalo?: boolean }): Promise<SceltaSlot>;
  leggiSnapshot(slot: number): Promise<Snapshot | null>;
  leggiLegacy(chiave: string): Promise<VoceLegacy | null>;
  /** Forza i commit in sospeso (visibilitychange:hidden, pagehide, prima di export/import/aggiornamento). */
  flush(): Promise<void>;
  /** visibilitychange:visible: se meta.rev su disco è cambiato ricarica ed emette 'ricaricato'. */
  ricaricaSeCambiato(): Promise<boolean>;
  ascolta(fn: (e: EventoArchivio) => void): () => void;
}

/* ───────────────────── 5. Formati di file e import (bp-1 §5, §13, §14; bp-5 §4) ───────────────────── */

export type ContenutoBusta = 'backup' | 'archivio';
export interface BustaCifrataV1 {
  formato: 'ironhorse-cifrato';
  v: 1;
  contenuto: ContenutoBusta;
  kdf: { nome: 'PBKDF2'; hash: 'SHA-256'; iterazioni: number; sale: string };
  /** 12 byte, base64url senza padding. */
  iv: string;
  /** testo cifrato + tag 16 byte, base64url senza padding. */
  dati: string;
}
export type CodiceErroreCifratura =
  | 'crypto-assente' | 'busta-non-valida' | 'versione-futura' | 'parametri-fuori-limite'
  | 'passphrase-vuota' | 'passphrase-errata' | 'testo-non-utf8';

export type TipoFormato =
  | 'busta' | 'backup-v4' | 'archivio-v4' | 'stato-v4' | 'stato-v3' | 'archivio-v2' | 'stato-v2' | 'bozza-v1'
  | 'salvagente';

/** Backup personale v4 (bp-1 §14.1): stato senza nulla di calcolato + compatibilità 1.0 (scheda stub, resoconto). */
export interface BackupV4 {
  formato: 'ironhorse-backup';
  v: 4;
  esportatoIl: string;
  app: string;
  sessioni: Sessione[]; luoghi: Luogo[]; pref: Pref; note: Record<string, unknown>;
  resoconti: Record<string, string>; quarantena: VoceQuarantena[]; legacy?: Record<string, unknown>;
  resoconto: string;
  scheda: { id: number; giorni: [] };
}
/** Lista bianca dei campi di una seduta che lasciano il telefono (C-26): quelli che la 1.0 pubblicava più scheda e
 *  settimana. FUORI: scartati, ancora, chiusaIl, rampa, warmOpen e ogni campo sconosciuto. */
export type CampoPubblico =
  | 'id' | 'data' | 'giorno' | 'scheda' | 'settimana' | 'chiusa' | 'inizio' | 'fine' | 'esercizi' | 'rt' | 'warm'
  | 'luogoId' | 'luogoNome' | 'pt' | 'ptEx' | 'saltati' | 'rir' | 'note' | 'ricostruita';
export type SedutaPubblica = Pick<Sessione, CampoPubblico>;
/** Archivio pubblicato per il trainer, contenuto della busta storico.enc.json (bp-1 §14.2). Deviazione dichiarata da
 *  INV-198 (forma v2 con `scheda` calcolata): §8 D-49. */
export interface ArchivioV4 {
  formato: 'ironhorse-archivio';
  v: 4;
  aggiornato: string;
  sessioni: SedutaPubblica[];
  luoghi: { id: string; nome: string }[];
}

export type Sorgente =
  | { tipo: 'file'; nome: string; testo: string }
  | { tipo: 'sito'; url: string; testo: string }
  | { tipo: 'snapshot'; slot: number; stato: Stato }
  | { tipo: 'legacy'; chiave: string; testo: string }
  | { tipo: 'mirror'; testo: string };
export type ModoImport = 'unisci' | 'sostituisci';
export interface Preparato {
  sorgente: Sorgente;
  tipo: TipoFormato;
  contenuto: 'backup' | 'archivio' | 'stato';
  /** Migrato, validato, bonificato, ordinato. */
  stato: Stato;
  /** Solo per gli archivi: data di pubblicazione (banner trainer, INV-189). */
  aggiornato: string | null;
  avvisi: string[];
  registro: string[];
}
export type CodiceRifiuto =
  | 'troppo-grande' | 'json' | 'non-oggetto' | 'futuro' | 'sconosciuto'
  | 'busta-annidata' | 'busta-non-valida' | 'parametri' | 'crypto-assente' | 'fatale';
export type EsitoPrepara =
  | { esito: 'pronto'; preparato: Preparato }
  | { esito: 'serve-passphrase'; busta: BustaCifrataV1; errata: boolean;
      ritenta: (passphrase: string) => Promise<EsitoPrepara> }
  | { esito: 'rifiutato'; codice: CodiceRifiuto; titolo: string; righe: string[] };
export interface Piano {
  modo: ModoImport;
  aggiunte: string[];
  sostituite: string[];
  tenuteLocali: string[];
  invariate: string[];
  rimosse: string[];
  /** Id della seduta in corso tutelata (mai rimossa né sostituita), o null. */
  tutelata: string | null;
  chiusePrima: number;
  chiuseDopo: number;
  calo: boolean;
  haModifiche: boolean;
  avvisi: string[];
}
export interface DescrizionePiano { titolo: string; righe: string[]; serveConferma: boolean; pericoloso: boolean }

/* ───────────────────── 6. Contesto e dominio (bp-1 §3, bp-4 §4) ───────────────────── */

/** In memoria, MAI salvato. Ex SCHEDA (r.1480), SETT (r.3511), dati.scheda (r.1585–1588). */
export interface Contesto {
  readonly adesso: EpochMs;
  /** Sempre la data vera di oggi, anche quando il Contesto è tenuto da una seduta. */
  readonly oggi: DataISO;
  readonly scheda: SchedaDef;
  readonly settimana: number;
  readonly schedaSettimana: SchedaPiatta;
  /** '' quando daSeduta != null: la seduta in corso vince sul periodo. */
  readonly fuori: 'prima' | 'dopo' | '';
  /** C-05: id della seduta in corso (sessioneInCorso, §3.4) che «tiene» scheda e settimana; null = calendario. */
  readonly daSeduta: string | null;
  /** dominio.rev da cui è stato calcolato. */
  readonly rev: number;
}

export interface RecordValore { readonly v: number; readonly id: string; readonly secondo: number | null }
export interface RecordEs {
  readonly kg: RecordValore | null;
  readonly ripMax: RecordValore | null;
  readonly e1rm: { readonly v: number; readonly id: string } | null;
  readonly precedente: Sessione | null;
}
export interface IndiceRecord {
  es(exId: string): RecordEs;
  /** = r.1698–1706 */ recordCarico(exId: string, escludiId?: string): number | null;
  /** = r.1708–1717 */ recordRip(exId: string, escludiId?: string): number | null;
  /** = r.1718–1725 */ recordVolume(escludiId?: string): number;
  /** esitoEs r.2957–2960: sedute chiuse con data <= s.data, esclusa s. */
  primaPerEsito(exId: string, s: Sessione): number | null;
  /** schedaCompilata r.2917–2923: esclude lo stesso giorno con inizio successivo (INV-170, entrambe conservate). */
  primaPerCompilata(exId: string, s: Sessione): number | null;
}

export interface Dominio {
  readonly cat: Catalogo;
  /** revStruttura: cresce a ogni invalida(). */
  readonly rev: number;
  /** Tutte le sedute (aperte e chiuse) nell'ordine dell'array dello stato. */
  sessioni(): readonly Sessione[];
  invalida(): void;
  /** r.1547–1557, memoizzata per (id, w, rev). */
  targetSerie(e: EsercizioDef, w: number): readonly TargetSerie[];
  /** r.1572–1584, memoizzata. */
  appiattisci(e: EsercizioDef, w: number): EsercizioPiatto;
  /** r.1585–1588, memoizzata. */
  schedaSettimana(w: number, sc: SchedaDef): SchedaPiatta;
  /** r.1516–1537 con indice (bp-4 §5): risultati IDENTICI alla 1.0. Oggetto nuovo a ogni chiamata. */
  statoProg(e: EsConProg, w: number): StatoProg;
  /** r.1563–1570 */
  targetRT(w: number, e: EsRT): number;
  record(): IndiceRecord;
  /** Memo per (s.id, chiave, rev); solo per sedute chiuse (le aperte si ricalcolano sempre). */
  memoSeduta<T>(s: Sessione, chiave: string, calcola: () => T): T;
}

export interface Suggerimento { readonly txt: string; readonly serieTxt: string; readonly su: boolean; readonly delta: string }
export interface Aderenza { readonly ok: number; readonly tot: number; readonly pct: number | null }
export interface StatSessione { readonly serie: number; readonly vol: number }
export interface ProgressoScheda {
  readonly previste: number; readonly fatte: number; readonly pct: number; readonly piene: number; readonly streak: number;
}
export type ClasseEsito = 'ok' | 'up' | 'down' | 'part' | 'skip';
/** r.2939–2968 senza i campi oggetto ex/def (la UI li rilegge dal catalogo). */
export interface EsitoEs {
  readonly id: string; readonly fatte: number; readonly tot: number; readonly cls: ClasseEsito;
  readonly up: number; readonly down: number; readonly txt: string;
  readonly maxR: number | null; readonly maxPrima: number | null; readonly pr: boolean; readonly rir: Rir | null;
}
/** r.2984–2999 come dato (la 1.0 restituiva HTML con <b>nome</b>): la UI fa esc() e il grassetto. */
export interface SegnaleFatica {
  readonly tipo: 'stallo' | 'cedimento' | 'aderenza';
  readonly exId: string | null; readonly nome: string | null;
  /** Testo SENZA il nome: «: fermo da 3 sedute → valuta scarico o variante» oppure la frase intera per 'aderenza'. */
  readonly testo: string;
}
export interface ConfrontoPrec {
  readonly testo: string; readonly dKg: number | null; readonly dRip: number | null;
  readonly segno: 'su' | 'uguale' | 'giu' | null;
}
/** C-17: i dati di statoProgTxt (r.1539–1545) senza HTML. La UI ne fa l'HTML della 1.0 (testoProgHtml, P07), il
 *  briefing il testo semplice (P04). null = esercizio senza prog o fuori dalla scheda del contesto (la 1.0 dava ''). */
export type InfoProg =
  /** «Settimana {settimana}: si parte dal carico base.» */
  | { readonly tipo: 'base'; readonly settimana: number }
  /** «Settimana {w}: max {max} rip a {kgTxt} kg → {su | target invariato}.»; kgTxt = kgCorto(kg, e) col punto. */
  | { readonly tipo: 'ultima'; readonly w: number; readonly max: number; readonly kgTxt: string; readonly su: string | null };

/* ───────────────────── 7. Valori mostrati, prossima serie, spunta (inventario §8.8, bp-3 §6/§8.3) ───────────────────── */

export type OrigineValore = 'scritto' | 'target' | 'ultima' | 'vuoto';
export interface ValoreCella { readonly valore: number | null; readonly origine: OrigineValore }

export interface ProssimaSerie {
  readonly exId: string; readonly nome: string;
  /** 0-based */ readonly idx: number;
  readonly nSerie: number;
  readonly superset: { readonly giro: number; readonly giri: number } | null;
  readonly kg: number | null; readonly reps: number | null; readonly max: boolean;
  readonly tipo: 'carico' | 'tempo';
  readonly assist: boolean; readonly doppio: '' | 'lato' | 'mano';
  readonly corpo: string; readonly corpoBreve: string;
  /** Side plank: le serie sono sinistro 1, destro 1, sinistro 2… */
  readonly lati?: true;
}

export type FirmaAptica =
  | 'tap' | 'step' | 'serie' | 'esercizio' | 'pr' | 'volume' | 'obiettivo' | 'sessione' | 'recupero' | 'annulla'
  | 'galoppo';
export type StileToast = 'good' | 'warn' | 'pr' | 'goal';

/** Effetti prodotti dal dominio (esitoSpunta, esitoChiusura, rampa) e applicati in ordine dalla UI (P08). */
export type EffettoSpunta =
  | { readonly tipo: 'toast'; readonly testo: string; readonly stile: StileToast | null }
  | { readonly tipo: 'vibra'; readonly firma: FirmaAptica }
  /** firma null = nessuna vibrazione (regola "una sola vibrazione per spunta", INV-095). */
  | { readonly tipo: 'festa'; readonly icona: string; readonly testo: string; readonly firma: FirmaAptica | null; readonly n: number }
  | { readonly tipo: 'timer'; readonly sec: number; readonly label: string; readonly cavallo: boolean; readonly timer: TipoTimer }
  | { readonly tipo: 'stopTimer' }
  | { readonly tipo: 'focusIdx'; readonly idx: number }
  | { readonly tipo: 'gps' }
  | { readonly tipo: 'chiediReps'; readonly exId: string; readonly i: number };

export interface IngressoSpunta {
  readonly giorno: GiornoPiatto;
  readonly ex: EsercizioPiatto;
  readonly i: number;
  /** La seduta DOPO la mutazione (serie i fatta). */
  readonly sessione: Sessione;
  readonly kg: number | null;
  readonly reps: number | null;
  readonly inizioEraVuoto: boolean;
  readonly geoConsenso: boolean;
  readonly luogoNoto: boolean;
  readonly focusAperto: boolean;
  /** 'plank' = serie segnata dal timer (INV-128/129): niente effetti timer, li gestisce il motore. */
  readonly origine: 'tocco' | 'plank';
  readonly adesso: EpochMs;
}
export interface IngressoChiusura {
  /** La seduta appena chiusa (chiusa=true, fine valorizzata). */
  readonly sessione: Sessione;
  /** recordVolume escludendo questa seduta, calcolato PRIMA della chiusura. */
  readonly volPrec: number;
  readonly adesso: EpochMs;
}

/* ───────────────────── 8. Scienza (bp-3 §9, bp-4 §7–§10) ───────────────────── */

export type IdMuscolo =
  | 'quadricipiti' | 'femorali' | 'glutei' | 'adduttori' | 'polpacci'
  | 'trapezio' | 'dorso-alto' | 'dorsali' | 'lombari'
  | 'pettorali'
  | 'deltoidi-ant' | 'deltoidi-lat' | 'deltoidi-post'
  | 'bicipiti' | 'tricipiti' | 'avambracci'
  | 'addominali' | 'obliqui';
export interface Muscolo { readonly id: IdMuscolo; readonly nome: string; readonly gruppo: IdGruppo; readonly viste: readonly ('davanti' | 'dietro')[] }
export type Fascia = 0 | 1 | 2 | 3;
export type FinestraMappa = '7g' | 'media4';
export interface ContributoMostrato { readonly exId: string; readonly nome: string; readonly serie: number; readonly peso: 1 | 0.5 }
export interface VoceMuscolo { readonly id: IdMuscolo; readonly serie: number; readonly fascia: Fascia; readonly da: readonly ContributoMostrato[] }
export interface RisultatoMappa {
  readonly voci: Readonly<Record<IdMuscolo, VoceMuscolo>>;
  readonly esclusi: readonly { readonly exId: string; readonly nome: string; readonly motivo: 'rt' | 'senza-mappa' }[];
  readonly sedute: number; readonly dal: DataISO; readonly al: DataISO; readonly finestra: FinestraMappa;
}
export type IdRP = 'quadricipiti' | 'femorali' | 'glutei' | 'dorso' | 'pettorali' | 'deltoidi-ant' | 'deltoidi-lat'
  | 'bicipiti' | 'tricipiti' | 'addominali';
export type ZonaRP = 'sotto-mev' | 'mev' | 'mav' | 'verso-mrv' | 'oltre-mrv';
export interface Landmark {
  readonly mv: readonly [number, number]; readonly mev: readonly [number, number];
  readonly mav: readonly [number, number]; readonly mrv: readonly [number, number];
  readonly fonte: string; readonly data: DataISO; readonly verificato: boolean;
}
export type NomeProtocollo = 'pesante' | 'medio' | 'leggero';
export interface PassoRampa { readonly kg: number; readonly rip: number; readonly pct: number }
export interface Rampa {
  readonly passi: readonly PassoRampa[]; readonly protocollo: NomeProtocollo | null;
  readonly motivo: 'non-applicabile' | 'troppo-leggero' | null;
  readonly lavoro: number; readonly base: 'scritto' | 'target' | 'ultima';
}
export interface EsitoLive {
  readonly carico: boolean; readonly e1rm: boolean; readonly rip: boolean;
  readonly e1rmNuovo: number | null; readonly e1rmRecord: number | null; readonly deltaKg: number | null;
}

/* ───────────────────── 9. Timer, schermo, feedback (bp-2 §7–§12) ───────────────────── */

/** 'rampa' (C-18): timer fra i passi della rampa (bp-4 §7.5); alla scadenza niente cavallo, si annuncia il passo dopo. */
export type TipoTimer = 'recupero' | 'plank' | 'riscaldamento' | 'stretching' | 'rampa';
/** Cosa annunciare alla scadenza al posto della prossima serie di lavoro (passo di rampa). */
export interface AnnuncioTimer {
  /** Focus Bar e avviso perso: «Rampa · passo 2/3 · 40 kg × 5». */
  readonly testo: string;
  /** Voce: «Passo di rampa: 40 per 5». */
  readonly frase: string;
}
/** localStorage['gym_timer_v1']: campi 1.0 con lo stesso significato (r.2795) + campi 2.0 ignorati dalla 1.0. */
export interface StatoTimer {
  fine: EpochMs; tot: number; label: string;
  modo?: 'plank'; exId?: string; idx?: number; cavallo?: boolean; beep?: 1; dieci?: 1;
  v?: 2; id?: string; tipo?: TipoTimer; inizio?: EpochMs;
  /** Seduta a cui appartiene il timer: obbligatorio per i plank avviati dalla 2.0 (C-13). */
  sessId?: string;
  annuncio?: AnnuncioTimer;
  esito?: 'festeggiato' | 'perso';
}
export interface OpzioniAvvioTimer {
  sec: number; label: string; tipo: TipoTimer;
  cavallo?: boolean;
  plank?: { exId: string; idx: number };
  sessId?: string;
  annuncio?: AnnuncioTimer;
  /** Ancoraggio: default adesso; per il recupero dopo un plank scaduto = fine del plank. */
  inizio?: EpochMs;
}
export interface MotoreTimer {
  avvia(o: OpzioniAvvioTimer): void;
  /** ✕, spunta tolta (r.2499), seduta chiusa/annullata, azzeramenti. */
  ferma(): void;
  /** Focus Bar: −15 s / +15 s (sostituisce «+30s», §8 D-10). */
  aggiungi(delta: 15 | -15): void;
  stato(): StatoTimer | null;
  attivo(): boolean;
  /** boot, ritorno visibile, pageshow, evento 'storage' da un'altra scheda. */
  riconcilia(): void;
  /** pagina nascosta: nessun timeout pendente. */
  sospendi(): void;
}
/** Ciò che la Focus Bar mostra del timer (prodotto dagli effetti del motore). */
export interface InfoTimerVisibile {
  readonly tipo: TipoTimer; readonly label: string;
  readonly restanteMs: number; readonly totMs: number; readonly frazione: number;
  readonly scaduto: boolean; readonly cavallo: boolean;
  /** true per 600 ms alla scadenza viva: lampo visivo (iPhone senza vibrazione). */
  readonly lampo: boolean;
}
/** Implementata dalla Focus Bar (P09), chiamata dagli effetti del motore (P05). null = nessun timer. */
export interface VistaTimer { timer(info: InfoTimerVisibile | null): void }

export interface EsitoPlank {
  readonly segnata: boolean; readonly restano: number; readonly recSec: number;
  readonly nome: string; readonly ultimo: boolean;
}
/** Implementata da P08 (ui/allenamento/per-timer.ts), usata dagli effetti del motore (P05) e dalla politica schermo. */
export interface AllenamentoPerTimer {
  /** C-16: = sessioneInCorso(archivio.stato, adesso) di persistenza/bonifica.ts (aperta, classifica 'in-corso', con un
   *  segnale o con inizio): una seduta «dimenticata» di giorni fa NON è in corso. inizio = inizio ?? ancora. */
  sedutaInCorso(): { id: string; inizio: EpochMs } | null;
  prossimaSerie(): ProssimaSerie | null;
  /** fraseProssima(prossimaSerie()) di dominio/prossima.ts (INV-138); dalla Scheda 3, il passo di avvicinamento (col
   *  nome dell'esercizio) quando è quello che la guida mostra prima della prima serie. */
  fraseProssima(): string;
  /** C-14: testoProssima(prossimaSerie()) di dominio/prossima.ts (o il passo di avvicinamento, come fraseProssima);
   *  null se non c'è una prossima serie. Unica fonte del testo «Prossima: …» per Focus Bar, avviso perso e timer nativo. */
  testoProssima(): string | null;
  /** Segna la serie del plank (reps = secondi, kg = 0) passando da esitoSpunta (INV-128/129). viva=false: in silenzio.
   *  C-13: non scrive nulla (segnata:false) se sessId è null, se la seduta non esiste o è chiusa, o se
   *  adesso − fine > COSTANTI.finestraRipresaMs. La seduta NON si crea qui. */
  segnaPlank(exId: string, idx: number, secondi: number, fine: EpochMs, viva: boolean, sessId: string | null): EsitoPlank;
  rtInCorsa(): boolean;
  /** Tocco sulla Focus Bar o sul banner: tab Allenamento, scroll alla card attiva, cassetto sulla prossima serie. */
  vaiAllaSerie(): void;
  focusAperto(): boolean;
}

export type ModalitaSchermo = 'seduta' | 'timer' | 'mai';
export type StatoSchermo = 'non-supportato' | 'libero' | 'richiesta' | 'attivo' | 'serve-tocco';
export interface GestoreSchermo {
  /** SINCRONO: va chiamato nel gestore del tocco prima di qualunque await (bp-2 §7.3). */
  aggiorna(): void;
  /** Da chiamare a ogni tocco: azzera l'inattività (20 min). */
  tocco(): void;
  stato(): StatoSchermo;
  modalita(): ModalitaSchermo;
  impostaModalita(m: ModalitaSchermo): void;
  suCambio(cb: (s: StatoSchermo) => void): () => void;
}

export type OrigineAptica = 'tocco' | 'sistema';
export interface Aptica { readonly tipo: 'vibrate' | 'switch-ios' | 'nessuna'; vibra(f: FirmaAptica, o: OrigineAptica): boolean }
export type LivelloVoce = 'off' | 'bassa' | 'media';
export interface Voce {
  disponibile(): boolean;
  /** Solo nell'app Android: il motore di sintesi del telefono c'è ma non ha una voce italiana. Parla lo stesso; il
   *  pannello della voce dice come installarla. */
  senzaItaliano?(): boolean;
  sblocca(): void;
  /** Niente se la pagina è nascosta o il livello è off (salvo `livello` forzato). */
  parla(testo: string, livello?: LivelloVoce): void;
  zitta(): void;
  /** Livello per la seduta corrente (INV-135): legge gym_voce. */
  livello(): LivelloVoce;
  /** Scrive gym_voce = {lvl, sess}; non crea sedute. */
  impostaLivello(l: LivelloVoce, sessId: string | null): void;
}
/** Implementata da ui/componenti/festa.ts (P07). */
export interface Celebrazioni {
  /** r.1753–1769; firma null = nessuna vibrazione. Con riduzione movimento solo vibrazione. */
  festa(icona: string, testo: string, firma: FirmaAptica | null, n: number): void;
  /** r.1737–1751 (vibrazione 'galoppo' inclusa). */
  cavallata(): void;
  /** Una volta per documento; img.decode() (INV-119). No in vista trainer. */
  precaricaCavallo(): void;
}

/* ───────────────────── 10. Segreti e diagnostica (bp-5 §5, §8) ───────────────────── */

export interface Segreti {
  chiaveTrainer: string | null;
  chiaveTrainerIl: EpochMs | null;
  passBackup: string | null;
  passBackupIl: EpochMs | null;
  passBackupSalvata: boolean;
  /** 22/12, aggiornamento automatico: permesso di GitHub per il solo repository dei dati (condivisione/online.ts),
   *  impronta e ora dell'ultimo invio riuscito. */
  permessoOnline: string | null;
  improntaOnline: string | null;
  inviatoIl: EpochMs | null;
}
export interface DepositoSegreti {
  /** false in vista trainer e in solo-mirror: i segreti restano in memoria per la sessione. */
  readonly persistente: boolean;
  leggi(): Promise<Segreti>;
  scrivi(patch: Partial<Segreti>): Promise<void>;
  /** Sincrono, dalla copia in memoria: per oscurarli nella diagnostica. */
  noti(): string[];
}
export type LivelloDiagnostica = 'debug' | 'info' | 'avviso' | 'errore';
export interface VoceDiagnostica {
  il: EpochMs; livello: LivelloDiagnostica; dove: string; nome: string; messaggio: string;
  pila?: string; extra?: Record<string, string | number | boolean>; conteggio: number; versione: string;
}

/* ───────────────────── 11. UI (bp-3 §4) ───────────────────── */

export type IdVista = 'allenamento' | 'scheda' | 'storico' | 'report';
/** Motivi di ridisegno: modifiche dei dati + cambi di contesto (data/settimana/scheda) + stato UI + ricarica. */
export type MotivoRidisegno = MotivoModifica | 'contesto' | 'ui' | 'ricaricato';
export type Campo = 'kg' | 'reps';
export interface BersaglioCassetto {
  readonly exId: string;
  /** indice serie; -1 per il campo «RT fatte». */
  readonly i: number;
  readonly campo: Campo;
}
export interface StatoUi {
  readonly modo: ModoApp;
  tab: IdVista;
  /** ex dayId (r.2147): solo in memoria. */
  giorno: string | null;
  /** ex APERTI/CHIUSI/ATTIVO_PRIMA (r.2254). */
  aperti: Set<string>;
  chiusi: Set<string>;
  attivoPrima: string | null;
  /** ex FOCUS (r.2632): modalità trainer a schermo pieno. */
  focus: { aperto: boolean; idx: number };
  cassetto: BersaglioCassetto | null;
  mappa: { finestra: FinestraMappa; muscolo: IdMuscolo | null };
  /** Storico: corpi di <details> già disegnati. */
  sedutaEspansa: Set<string>;
  /** Grafico «Progressione»: esercizio scelto (INV-173). */
  graficoEx: string | null;
  /** Report: valore del selettore ('28' | '56' | '84' | '0' | 'd:AAAA-MM-GG'), default '56' (INV-174). */
  periodoReport: string;
  /** Luogo riconosciuto dall'ultima rilevazione (INV-212/216). */
  luogoAttuale: Luogo | null;
}
export interface Vista {
  readonly id: IdVista;
  readonly host: HTMLElement;
  /** Disegna da zero (innerHTML) da un modello calcolato al momento. NON chiama mai archivio.modifica. */
  disegna(): void;
  /** Aggiornamento mirato senza ridisegno; true = gestito. */
  aggiorna?(motivo: MotivoRidisegno): boolean;
  /** -1 = mai disegnata. Scritto dal router. */
  genDisegnata: number;
}
export interface Router {
  avvia(viste: readonly Vista[], iniziale: IdVista): void;
  /** scrollY: posizione da ripristinare (ignorata con scrollTop). */
  mostra(id: IdVista, opz?: { transizione?: boolean; scrollTop?: boolean; scrollY?: number }): void;
  /** Coalescente (un solo ridisegno per frame); le viste nascoste restano "sporche". */
  invalida(motivo: MotivoRidisegno): void;
  /** Disegna subito se sporca (tutorial, stampa, beforeprint, test). */
  assicuraDisegnata(id: IdVista): void;
  visibile(): IdVista;
  readonly gen: number;
}
export interface ApiCassetto {
  apri(b: BersaglioCassetto): void;
  chiudi(): void;
  aperto(): BersaglioCassetto | null;
}
/** Ciò che la riga mostra per una cella (INV-078) più il contesto che serve al cassetto (bp-3 §7). */
export interface InfoCella {
  /** «destro 2» per il side plank, al posto di «serie 4». */
  readonly lato?: string;
  readonly ex: EsercizioPiatto;
  readonly giorno: GiornoPiatto;
  /** -1 = campo «RT fatte». */
  readonly i: number;
  readonly campo: Campo;
  readonly kg: ValoreCella;
  readonly reps: ValoreCella;
  readonly fatta: boolean;
  readonly max: boolean;
  /** reps della stessa serie l'ultima volta (clamp della 1.0, r.2195–2202), per «max (9)» e il messaggio MAX. */
  readonly ultimaReps: number | null;
  /** true se confermando questa serie il giorno diventa completo (etichetta «fine allenamento»). */
  readonly chiudeIlGiorno: boolean;
  readonly partner: EsercizioPiatto | null;
}
/** Implementata da P08 (ui/allenamento/azioni.ts); usata dal cassetto (P09). */
export interface AzioniSerie {
  /** modifica('serie-valore') (campo RT: modifica('rt')); null = svuota. La seduta nasce qui. Mai un ridisegno completo.
   *  C-03: restituisce la promessa del commit; il chiamante la passa a Servizi.esegui. Nessun await interno. */
  imposta(b: BersaglioCassetto, valore: number | null): Promise<void>;
  /** Stessa azione del ✓ della riga (INV-088…100): spunta, effetti, schermo. Promessa del commit come sopra. */
  spunta(exId: string, i: number): Promise<void>;
  cella(b: BersaglioCassetto): InfoCella | null;
}
export interface ApiLuogo {
  /** INV-213: interattivo = tocco su 📍; silenzioso solo se pref.geo === true.
   *  C-35: il silenzioso (avvio) NON scrive mai: aggiorna solo ui.luogoAttuale. Media mobile delle coordinate, nuovo
   *  luogo e pref.geo si scrivono solo nell'interattivo, con modifica('luogo') / modifica('pref'). */
  rileva(interattivo: boolean): void;
}

/** Contesto applicativo passato esplicitamente a viste e azioni (nessun singleton globale fuori da main.ts).
 *  C-32: in vista trainer motore, schermo, cassetto, serie, allenamento, luogo, avvisoPerso sono implementazioni
 *  NULLE dichiarate in app/servizi.ts (non scrivono nulla, annotano 'errore' se chiamate) e segreti è in memoria. */
/** Com'è andata la consegna di un file (pwa/file.ts). Nel browser: 'condiviso' (la condivisione è riuscita), 'scaricato'
 *  (<a download>), 'annullato' (foglio di condivisione chiuso). Nell'app Android: 'salvato' (il file è nei Download del
 *  telefono, e il foglio di condivisione si è aperto per chi lo vuole mandare) o 'proposto' (solo il foglio aperto:
 *  nulla dice che il file sia arrivato da qualche parte, quindi nessuno lo dà per salvato). */
export type EsitoFile = 'condiviso' | 'scaricato' | 'annullato' | 'salvato' | 'proposto';

export interface Servizi {
  readonly modo: ModoApp;
  readonly cat: Catalogo;
  readonly archivio: Archivio;
  readonly dominio: Dominio;
  /** Sempre il Contesto vivo (ricalcolato da app/contesto-vivo.ts). */
  contesto(): Contesto;
  readonly ui: StatoUi;
  readonly router: Router;
  readonly motore: MotoreTimer;
  readonly schermo: GestoreSchermo;
  readonly aptica: Aptica;
  readonly voce: Voce;
  readonly celebra: Celebrazioni;
  readonly cassetto: ApiCassetto;
  readonly serie: AzioniSerie;
  readonly allenamento: AllenamentoPerTimer;
  readonly luogo: ApiLuogo;
  readonly segreti: DepositoSegreti;
  /** C-14: per chiudere l'avviso «recupero perso» a una spunta qualsiasi (bp-2 §8.6). */
  readonly avvisoPerso: { chiudi(): void };
  /** true solo nell'app Android con la capacità «timer»: a telefono bloccato la fine del timer la segnala il guscio
   *  (notifica, suono, voce). Serve ai testi che parlano di ciò che succede a schermo spento. */
  readonly timerNativo?: boolean;
  /** Solo nell'app Android, dove quella segnalazione è una notifica: se il permesso c'è (finché il guscio non lo dice
   *  vale sì) e come chiederlo; l'esito della richiesta arriva con un messaggio. */
  readonly notifiche?: { attive(): boolean; chiedi(): void } | undefined;
  /**
   * C-03: UNICO modo per eseguire un'azione dell'utente che può scrivere. Chiama fn SUBITO (nessun await prima: il
   * wake lock resta nel gesto) e intercetta sia l'eccezione sincrona sia il rifiuto della promessa: annota('errore'),
   * toast (ErroreOccupato → «Un attimo: sto finendo di salvare», altrimenti il testo generico di bp-5 §8.3) e
   * router.invalida('ui'). Implementato da P12 con azioneProtetta (P06). Non rifiuta e non lancia mai.
   */
  esegui(nome: string, fn: () => void | Promise<void>): void;
  toast(testo: string, stile?: StileToast): void;
  /** window.confirm iniettato (test: risposta finta). */
  conferma(testo: string): boolean;
  /** window.prompt iniettato: solo per il nome di una palestra nuova (INV-213). */
  chiedi(testo: string, predefinito: string): string | null;
  /** true solo nell'app Android con la capacità «file»: i file vanno nei Download del telefono e poi al foglio di
   *  condivisione. Serve alle etichette che dicono che cosa succede al file. */
  readonly fileNativo?: boolean;
  /** pwa/file.ts salvaFile(): condivisione file o download con revoca a 60 s. Da chiamare nel tocco, prima di ogni
   *  await lento. C-45: un flusso con un await crittografico (export cifrato, pubblicazione) prima del salvataggio
   *  passa dalla «consegna in due tempi» di §3.8 (bottone di consegna = attivazione fresca). */
  salvaFile(nome: string, blob: Blob, tipo: string): Promise<EsitoFile>;
  adesso(): EpochMs;
}
