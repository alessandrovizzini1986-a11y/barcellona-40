/* Archivio: l'unica porta di scrittura dei dati (bp-1 §11–§12, contratto §3.4 revisione 2, D-05, D-41).
   modifica(): sincrona in memoria (copia di ripristino, fn, normalizza, mirror gym_v1, evento 'cambiato'), poi commit IDB
   serializzato e, per le digitazioni, rinviato di 400 ms. sostituisci(): PRIMA il commit IDB strict (con gli snapshot
   pre e post nella stessa transazione), POI memoria, mirror ed evento. Gli errori di IDB diventano eventi, mai rifiuti
   di modifica(). gym_v1_bak non si scrive né si cancella mai (D-37). */
import type {
  Archivio, CatalogoMinimo, DepositoKv, EpochMs, EventoArchivio, InfoSlot, Meta, Modalita, MotivoModifica, MotivoSnapshot,
  OrigineDati, PatchMeta, Politica, RapportoAvvio, SceltaSlot, Snapshot, Stato, TipoErroreIDB, VoceLegacy, VoceRegistro,
} from '../types.ts';
import { CHIAVI_LS, IDB } from '../costanti.ts';
import { ricalcolaSettimane } from '../catalogo/calendario.ts';
import { annota, tenta, tentaAsync } from '../errori/diagnostica.ts';
import { aggiornaAncora, completaAncora, haLavoro } from './ancora.ts';
import { contaChiuse, scegliSlot } from './anello.ts';
import { scegliSorgenteIniziale, statoVuoto, valutaCandidato } from './avvio.ts';
import { bonifica, conSegnali, ordinaSessioni, segnali } from './bonifica.ts';
import { fnv1a } from './firma.ts';
import { riconosciFormato } from './formati.ts';
import { eBooleano, eIntero, eNumeroFinito, eRecord, uguali } from './guardie.ts';
import {
  ErroreConflitto, ErroreIDB, apriDB, classificaErrore, commit, depositoKv, leggiLegacy as leggiLegacyIDB, leggiSnapshot as leggiSnapshotIDB,
  leggiStatoEMeta, type PayloadCommit,
} from './idb.ts';
import { applicaPiano, pianificaImport } from './importa.ts';
import { leggiMirror, scriviMirror, valutaMirror, type LetturaMirror } from './mirror.ts';
import { migraAV4 } from './migrazioni.ts';
import { validaStato } from './valida.ts';

const pol = (rinvioMs: 0 | 400, struttura: boolean, snapshot: Politica['snapshot'], consentiCalo: boolean,
  durability: Politica['durability']): Politica => ({ rinvioMs, struttura, snapshot, consentiCalo, durability });
const DIGITA = pol(400, false, 'nessuno', false, 'default');
const TOCCO = pol(0, false, 'nessuno', false, 'default');

/** bp-1 §12 più elimina-seduta e rampa (contratto §3.4). Per import, ripristino e recupero il «post» si scrive solo
 *  quando il chiamante conferma un calo (opz.consentiCalo); per gli azzeramenti sempre, con consenso. */
export const POLITICA: Readonly<Record<MotivoModifica, Politica>> = {
  'serie-valore': DIGITA, 'nota-seduta': DIGITA, resoconto: DIGITA,
  'serie-passo': TOCCO, 'serie-fatta': TOCCO, 'serie-tolta': TOCCO, rt: TOCCO, rir: TOCCO, warm: TOCCO, pt: TOCCO,
  inizio: TOCCO, saltati: TOCCO, luogo: TOCCO, pref: TOCCO, rampa: TOCCO,
  chiusura: pol(0, true, 'post', false, 'strict'),
  'chiudi-dimenticata': pol(0, true, 'post', false, 'strict'),
  'annulla-seduta': pol(0, false, 'pre', false, 'default'),
  'scarta-bozza': pol(0, false, 'pre', false, 'default'),
  'elimina-seduta': pol(0, true, 'pre', false, 'strict'),
  import: pol(0, true, 'pre+post', false, 'strict'),
  'ripristino-snapshot': pol(0, true, 'pre+post', false, 'strict'),
  'recupero-legacy': pol(0, true, 'pre+post', false, 'strict'),
  'azzera-storico': pol(0, true, 'pre+post', true, 'strict'),
  'azzera-tutto': pol(0, true, 'pre+post', true, 'strict'),
  'adozione-mirror': pol(0, true, 'pre', false, 'strict'),
  riconciliazione: pol(0, true, 'pre', false, 'strict'),
  migrazione: pol(0, true, 'nessuno', false, 'strict'),
  bonifica: pol(0, false, 'nessuno', false, 'default'),
};

/** Nome dello snapshot per ogni motivo che ne scrive uno (bp-1 §9.1). */
const NOMI_SNAPSHOT: Partial<Record<MotivoModifica, { pre?: MotivoSnapshot; post?: MotivoSnapshot }>> = {
  chiusura: { post: 'chiusura' }, 'chiudi-dimenticata': { post: 'chiusura' },
  'annulla-seduta': { pre: 'pre-annulla' }, 'scarta-bozza': { pre: 'pre-scarta-bozza' }, 'elimina-seduta': { pre: 'pre-elimina' },
  import: { pre: 'pre-import', post: 'post-import' }, 'recupero-legacy': { pre: 'pre-import', post: 'post-import' },
  'ripristino-snapshot': { pre: 'pre-ripristino', post: 'post-ripristino' },
  'azzera-storico': { pre: 'pre-azzeramento', post: 'post-azzeramento' }, 'azzera-tutto': { pre: 'pre-azzeramento', post: 'post-azzeramento' },
  'adozione-mirror': { pre: 'pre-adozione-mirror' }, riconciliazione: { pre: 'pre-riconciliazione' },
};

const TIPO_REGISTRO: Partial<Record<MotivoModifica, VoceRegistro['tipo']>> = {
  import: 'import', 'recupero-legacy': 'import', 'ripristino-snapshot': 'snapshot', 'azzera-storico': 'azzeramento',
  'azzera-tutto': 'azzeramento', 'adozione-mirror': 'mirror', riconciliazione: 'mirror', migrazione: 'migrazione', bonifica: 'bonifica',
};

export class ErroreSolaLettura extends Error {
  constructor() {
    super('Vista in sola lettura: non si scrive nulla.');
    this.name = 'ErroreSolaLettura';
  }
}

/** C-07: modifica() durante un sostituisci() in volo. */
export class ErroreOccupato extends Error {
  constructor() {
    super('Un salvataggio importante è in corso.');
    this.name = 'ErroreOccupato';
  }
}

export interface DipendenzeArchivio {
  idb: IDBFactory | null;                    // null = vista trainer o test senza IDB
  storage: Storage | null;                   // null = vista trainer (nessuna lettura/scrittura di localStorage)
  catalogo: CatalogoMinimo;
  adesso: () => EpochMs;
  versioneApp: string;
  schedaAttivaId: () => number;
  persistenzaStorage: { persisted(): Promise<boolean>; persist(): Promise<boolean> } | null;
  installata: boolean;
  timeoutMs?: number;                        // default IDB.timeoutAperturaMs
}

const TESTO_DEGRADATO = 'Archivio del telefono non raggiungibile: i dati sono nella copia locale. Esporta un backup e riapri l\'app.';
const TESTO_SNAPSHOT_SENZA_IDB = 'Le copie di sicurezza stanno in IndexedDB, che ora non è raggiungibile.';
const TESTO_CALO = 'Copia di sicurezza non aggiornata: ora hai meno sedute chiuse di tutte le copie. Se è voluto, confermalo in Impostazioni → Copie di sicurezza';
const SETTE_GIORNI_MS = 7 * 864e5;
const MAX_REGISTRO = 50;

/** stato null = lo stato che va su disco con questo commit; rev null = la rev di questo commit. */
interface RichiestaSnapshot { motivo: MotivoSnapshot; stato: Stato | null; consentiCalo: boolean; rev: number | null }
interface Lavoro {
  rev: number;
  epoca: number;
  motivo: MotivoModifica | null;
  strict: boolean;
  snapshot: RichiestaSnapshot[];
  /** creaSnapshot: se lo snapshot viene saltato non si scrive nulla. */
  soloSeSnapshot: boolean;
  scelta: SceltaSlot | null;
  errore: ErroreIDB | null;
  timer: ReturnType<typeof setTimeout> | null;
  promessa: Promise<void>;
  risolvi: () => void;
}
interface CopiaParziale {
  sessioni: Stato['sessioni'];
  /** Seduta viva → sua copia: le aperte; in sviluppo anche le chiuse (la guardia le rimette com'erano). */
  copie: Map<Stato['sessioni'][number], Stato['sessioni'][number]>;
  pref: Stato['pref']; luoghi: Stato['luoghi']; note: Stato['note']; resoconti: Stato['resoconti'];
}

const comeErroreIDB = (e: unknown): ErroreIDB => (e instanceof ErroreIDB ? e : new ErroreIDB(classificaErrore(e), e instanceof Error ? e.message : String(e), e));

/** Toglie le proprietà undefined (IDB e JSON devono vedere la stessa cosa). */
function togliUndefined(x: unknown): void {
  if (Array.isArray(x)) { for (const v of x) togliUndefined(v); return; }
  if (!eRecord(x)) return;
  for (const k of Object.keys(x)) {
    if (x[k] === undefined) delete x[k];
    else togliUndefined(x[k]);
  }
}

const firmaChiuse = (s: Readonly<Stato>): string => fnv1a(JSON.stringify(s.sessioni.filter((x) => x.chiusa)));

const ORIGINI: readonly OrigineDati[] = ['nuovo', 'gym_v1', 'gym_v1_bak', 'palestra_dati_v1', 'sito', 'import'];
const MOTIVI_SNAPSHOT: readonly string[] = ['chiusura', 'manuale', 'pre-import', 'pre-ripristino', 'pre-azzeramento', 'post-azzeramento',
  'pre-annulla', 'pre-scarta-bozza', 'pre-elimina', 'pre-adozione-mirror', 'pre-riconciliazione', 'post-import', 'post-ripristino'];
const eInfoSlot = (x: unknown): x is InfoSlot => eRecord(x) && eIntero(x.slot) && eNumeroFinito(x.il) && typeof x.motivo === 'string'
  && MOTIVI_SNAPSHOT.includes(x.motivo) && eNumeroFinito(x.rev) && eIntero(x.chiuse) && eIntero(x.serieFatte)
  && typeof x.firma === 'string' && typeof x.app === 'string';
const eVoceRegistro = (x: unknown): x is VoceRegistro => eRecord(x) && eNumeroFinito(x.il) && typeof x.tipo === 'string'
  && Array.isArray(x.righe) && x.righe.every((r) => typeof r === 'string');

function metaNuova(adesso: EpochMs, origine: OrigineDati): Meta {
  return {
    schema: 4, rev: 0, creatoIl: adesso, aggiornatoIl: adesso, origine, noAutoRipristino: false,
    anelli: [null, null, null, null, null], registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [],
    firmaMirrorAdottato: null,
  };
}

/** Meta letto da IDB: ogni campo rotto torna al predefinito, ma rev resta quello che commit() confronta. */
function validaMeta(x: unknown, adesso: EpochMs): Meta {
  const m = eRecord(x) ? x : {};
  const nuova = metaNuova(adesso, 'nuovo');
  const anelli = Array.isArray(m.anelli) ? m.anelli : [];
  const p = m.persistenza;
  return {
    schema: 4,
    rev: typeof m.rev === 'number' ? m.rev : 0,
    creatoIl: eNumeroFinito(m.creatoIl) ? m.creatoIl : nuova.creatoIl,
    aggiornatoIl: eNumeroFinito(m.aggiornatoIl) ? m.aggiornatoIl : nuova.aggiornatoIl,
    origine: ORIGINI.find((o) => o === m.origine) ?? 'nuovo',
    noAutoRipristino: m.noAutoRipristino === true,
    anelli: [0, 1, 2, 3, 4].map((i): InfoSlot | null => {
      const a: unknown = anelli[i];
      return eInfoSlot(a) ? a : null;
    }),
    registro: Array.isArray(m.registro) ? m.registro.filter(eVoceRegistro).slice(-MAX_REGISTRO) : [],
    persistenza: eRecord(p) && eNumeroFinito(p.chiestaIl) && eBooleano(p.concessa) ? { chiestaIl: p.chiestaIl, concessa: p.concessa } : null,
    ultimoExportIl: eNumeroFinito(m.ultimoExportIl) ? m.ultimoExportIl : null,
    recuperabili: Array.isArray(m.recuperabili)
      ? m.recuperabili.filter((r): r is Meta['recuperabili'][number] => eRecord(r)
        && (r.sorgente === 'gym_v1' || r.sorgente === 'gym_v1_bak' || r.sorgente === 'palestra_dati_v1')
        && Array.isArray(r.ids) && r.ids.every((i) => typeof i === 'string'))
      : [],
    firmaMirrorAdottato: typeof m.firmaMirrorAdottato === 'string' ? m.firmaMirrorAdottato : null,
  };
}

/** Riconosci → migra → valida (senza bonifica). null se non è uno stato usabile. */
function statoDa(x: unknown, sorgente: string, cat: CatalogoMinimo): Stato | null {
  const r = riconosciFormato(x);
  if (!r.ok || r.tipo === 'busta' || r.tipo === 'salvagente') return null;
  return validaStato(migraAV4(r.grezzo, r.tipo, cat).stato, sorgente).stato;
}

/** Stato pronto per entrare in memoria da fuori: copia, ancore completate (C-06), ordine stabile, niente undefined. */
function preparaIngresso(nuovo: Readonly<Stato>, cat: CatalogoMinimo): Stato {
  const s = structuredClone(nuovo) as Stato;
  for (const x of s.sessioni) completaAncora(x);
  s.sessioni = ordinaSessioni(s.sessioni);
  ricalcolaSettimane(s.sessioni, cat);                   // unioni comprese (22/12): prima solo le sedute del file
  togliUndefined(s);
  return s;
}

const leggiChiave = (storage: Storage | null, k: string): string | null => {
  if (!storage) return null;
  return tenta('archivio.avvio', () => storage.getItem(k), 'avviso') ?? null;
};

const dataBreve = (ms: EpochMs): string => {
  const d = new Date(ms);
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(2);
};

class ArchivioVivo implements Archivio {
  private _stato: Stato;
  private _meta: Meta;
  private _modalita: Modalita;
  private _gen = 0;
  private db: IDBDatabase | null;
  private readonly d: DipendenzeArchivio;
  private readonly deposito: DepositoKv | null;
  private coda: Promise<void> = Promise.resolve();
  private aperto: Lavoro | null = null;
  private revPrenotata: number;
  /** Rev della marca dell'ultimo gym_v1 scritto con successo (-1 = nessuno in questa sessione dell'app). */
  private revMirror = -1;
  private epoca = 0;
  private occupato = false;
  private inEmissione = 0;
  private avvisoMirrorDato = false;
  private readonly ascoltatori = new Set<(e: EventoArchivio) => void>();

  constructor(d: DipendenzeArchivio, init: { stato: Stato; meta: Meta; modalita: Modalita; db: IDBDatabase | null }) {
    this.d = d;
    this._stato = init.stato;
    this._meta = init.meta;
    this._modalita = init.modalita;
    this.db = init.db;
    this.revPrenotata = init.meta.rev;
    this.deposito = init.db ? {
      leggi: (k) => (this.db ? depositoKv(this.db).leggi(k) : Promise.reject(new ErroreIDB('non-disponibile', 'IndexedDB non disponibile.'))),
      scrivi: (k, v) => (this.db ? depositoKv(this.db).scrivi(k, v) : Promise.reject(new ErroreIDB('non-disponibile', 'IndexedDB non disponibile.'))),
    } : null;
  }

  get stato(): Readonly<Stato> { return this._stato; }
  get meta(): Readonly<Meta> { return this._meta; }
  get modalita(): Modalita { return this._modalita; }
  get gen(): number { return this._gen; }
  /** types.ts: null in solo-mirror (anche se IDB è caduto dopo l'avvio). */
  get kv(): DepositoKv | null { return this._modalita === 'idb' && this.db ? this.deposito : null; }

  ascolta(fn: (e: EventoArchivio) => void): () => void {
    this.ascoltatori.add(fn);
    return () => { this.ascoltatori.delete(fn); };
  }

  /** Ogni ascoltatore dentro tenta(): l'errore di uno non ferma gli altri. Durante 'cambiato' vale la guardia di rientro. */
  private emetti(e: EventoArchivio): void {
    const cambiato = e.tipo === 'cambiato';
    if (cambiato) this.inEmissione++;
    try {
      for (const l of [...this.ascoltatori]) tenta('archivio.ascolta', () => { l(e); }, 'errore');
    } finally {
      if (cambiato) this.inEmissione--;
    }
  }

  avvisa(testo: string): void {
    this.emetti({ tipo: 'avviso', testo });
  }

  private aggiungiRegistro(tipo: VoceRegistro['tipo'], righe: string[], il: EpochMs): void {
    if (!righe.length) return;
    this._meta = { ...this._meta, registro: [...this._meta.registro, { il, tipo, righe }].slice(-MAX_REGISTRO) };
  }

  /** Scrive gym_v1 con la marca; un errore (quota) non blocca nulla: registro e un avviso per sessione dell'app. */
  private scriviMirrorOra(rev: number, adesso: EpochMs): boolean {
    const storage = this.d.storage;
    if (!storage) return true;
    const r = scriviMirror(storage, this._stato, rev, adesso, this.d.schedaAttivaId());
    if (r.esito === 'ok') { this.revMirror = rev; return true; }
    annota('errore', 'archivio.mirror', r.messaggio, { esito: r.esito });
    if (!this.avvisoMirrorDato) {
      this.avvisoMirrorDato = true;
      this.aggiungiRegistro('mirror', ['Copia locale gym_v1 non scritta (' + r.esito + '): ' + r.messaggio], adesso);
      this.emetti({ tipo: 'avviso', testo: 'Spazio esaurito: esporta un backup' });
    }
    return false;
  }

  modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void> {
    if (this._modalita === 'sola-lettura') throw new ErroreSolaLettura();
    if (this.occupato) throw new ErroreOccupato();
    if (this.inEmissione > 0) {
      if (import.meta.env.DEV) throw new Error('modifica durante un evento cambiato');
      annota('avviso', 'archivio', 'modifica durante un evento cambiato: rimandata', { motivo });
      return new Promise((ok, ko) => {
        queueMicrotask(() => {
          try {
            this.modifica(motivo, fn).then(ok, ko);
          } catch (e) {
            ko(e instanceof Error ? e : new Error(String(e)));
          }
        });
      });
    }
    const p = POLITICA[motivo];
    const nomi = NOMI_SNAPSHOT[motivo];
    const adesso = this.d.adesso();
    // Copia di ripristino (C-03): intera per i motivi di struttura o con snapshot «pre», ridotta per gli altri; in
    // sviluppo la ridotta copia anche le chiuse, così quando la guardia scatta tornano com'erano.
    const chiusePrima = import.meta.env.DEV && !p.struttura ? firmaChiuse(this._stato) : null;
    const intero = p.struttura || nomi?.pre !== undefined ? structuredClone(this._stato) : null;
    const parziale = intero ? null : this.copiaParziale(chiusePrima !== null);
    const lavoroPrima = new Map<string, boolean>();
    for (const s of this._stato.sessioni) if (!s.chiusa) lavoroPrima.set(s.id, haLavoro(s));
    try {
      fn(this._stato);
      if (chiusePrima !== null && firmaChiuse(this._stato) !== chiusePrima) throw new Error('motivo ' + motivo + ' ha modificato una seduta chiusa');
    } catch (e) {
      this.ripristina(intero, parziale);
      this.emetti({ tipo: 'ricaricato', perche: 'errore' });
      throw e;
    }
    this.normalizza(lavoroPrima, adesso);
    this._gen++;
    if (motivo === 'chiusura' && !this.d.installata) this.chiediPersistenza(adesso, false);

    if (this._modalita !== 'idb') {                          // solo-mirror: il mirror è il salvataggio
      const rev = ++this.revPrenotata;
      this.scriviMirrorOra(rev, adesso);
      this._meta = { ...this._meta, rev, aggiornatoIl: adesso };
      this.emetti({ tipo: 'cambiato', motivo, struttura: p.struttura, gen: this._gen });
      return Promise.resolve();
    }
    const lavoro = this.lavoroAperto();
    this.scriviMirrorOra(lavoro.rev, adesso);
    this.emetti({ tipo: 'cambiato', motivo, struttura: p.struttura, gen: this._gen });

    lavoro.motivo = motivo;
    if (p.durability === 'strict') lavoro.strict = true;
    if (nomi?.pre && intero && this.preServe(motivo, intero)) {
      lavoro.snapshot.push({ motivo: nomi.pre, stato: intero, consentiCalo: false, rev: this._meta.rev });
    }
    if (nomi?.post) lavoro.snapshot.push({ motivo: nomi.post, stato: null, consentiCalo: p.consentiCalo, rev: null });
    if (p.rinvioMs > 0 && !lavoro.strict && lavoro.snapshot.length === 0) {
      if (lavoro.timer !== null) clearTimeout(lavoro.timer);
      lavoro.timer = setTimeout(() => { this.avvia(lavoro); }, p.rinvioMs);
    } else {
      this.avvia(lavoro);
    }
    return lavoro.promessa;
  }

  /** annulla-seduta / scarta-bozza: la copia «pre» serve solo se si butta via qualcosa di scritto (bp-1 §12). */
  private preServe(motivo: MotivoModifica, prima: Stato): boolean {
    if (motivo !== 'annulla-seduta' && motivo !== 'scarta-bozza') return true;
    const dopo = new Set(this._stato.sessioni.map((s) => s.id));
    return prima.sessioni.some((s) => !s.chiusa && !dopo.has(s.id) && (segnali(s).fatte > 0 || segnali(s).scritte > 0));
  }

  private copiaParziale(conChiuse: boolean): CopiaParziale {
    const s = this._stato;
    const copie = new Map<Stato['sessioni'][number], Stato['sessioni'][number]>();
    for (const x of s.sessioni) if (conChiuse || !x.chiusa) copie.set(x, structuredClone(x));
    return {
      sessioni: s.sessioni.slice(), copie,
      pref: structuredClone(s.pref), luoghi: structuredClone(s.luoghi), note: structuredClone(s.note), resoconti: structuredClone(s.resoconti),
    };
  }

  /** Sul posto, anche con la copia intera: chi tiene il riferimento allo stato vivo (un commit da ritentare dopo una
   *  riapertura di IDB) non vede mai le mutazioni di una fn fallita. */
  private ripristina(intero: Stato | null, parziale: CopiaParziale | null): void {
    const s = this._stato;
    if (intero) {
      const vivo = s as unknown as Record<string, unknown>;
      for (const k of Object.keys(vivo)) if (!Object.hasOwn(intero, k)) delete vivo[k];
      Object.assign(s, intero);
      return;
    }
    if (!parziale) return;
    s.sessioni = parziale.sessioni.map((x) => parziale.copie.get(x) ?? x);
    s.pref = parziale.pref;
    s.luoghi = parziale.luoghi;
    s.note = parziale.note;
    s.resoconti = parziale.resoconti;
  }

  /** C-06: aggiornaAncora SOLO sulle sedute aperte nuove o il cui «ha lavoro» è cambiato in fn; ordine stabile (C-31). */
  private normalizza(lavoroPrima: ReadonlyMap<string, boolean>, adesso: EpochMs): void {
    for (const s of this._stato.sessioni) {
      if (s.chiusa) continue;
      const prima = lavoroPrima.get(s.id);
      if (prima === undefined || prima !== haLavoro(s)) aggiornaAncora(s, adesso, this.d.catalogo, this._stato.sessioni);
    }
    this._stato.sessioni = ordinaSessioni(this._stato.sessioni);
    togliUndefined(this._stato);
  }

  /** bp-1 §11.5, INV-009: all'avvio se installata (prima persisted()), altrimenti dopo una chiusura (gesto dell'utente:
   *  persist() subito, Firefox mostra un permesso); mai se concessa o chiesta negli ultimi 7 giorni. Il risultato resta
   *  in memoria e va su disco col commit successivo (l'avvio non scrive apposta). */
  chiediPersistenza(adesso: EpochMs, controllaPrima: boolean): void {
    const ps = this.d.persistenzaStorage, p = this._meta.persistenza;
    if (!ps || p?.concessa || (p && adesso - p.chiestaIl < SETTE_GIORNI_MS)) return;
    const esito = controllaPrima ? ps.persisted().then((gia) => (gia ? true : ps.persist())) : ps.persist();
    void tentaAsync('archivio.persistenza', esito.then((concessa) => {
      this._meta = { ...this._meta, persistenza: { chiestaIl: adesso, concessa } };
    }), 'info');
  }

  private nuovoLavoro(): Lavoro {
    let risolvi: () => void = () => undefined;
    const promessa = new Promise<void>((r) => { risolvi = r; });
    return {
      rev: ++this.revPrenotata, epoca: this.epoca, motivo: null, strict: false, snapshot: [], soloSeSnapshot: false,
      scelta: null, errore: null, timer: null, promessa, risolvi,
    };
  }

  private lavoroAperto(): Lavoro {
    this.aperto ??= this.nuovoLavoro();
    return this.aperto;
  }

  /** Mette il lavoro nella coda serializzata dei commit. La coda non rifiuta mai. */
  private avvia(lavoro: Lavoro): void {
    if (lavoro.timer !== null) clearTimeout(lavoro.timer);
    lavoro.timer = null;
    if (this.aperto === lavoro) this.aperto = null;
    this.coda = this.coda
      .then(() => this.esegui(lavoro))
      .then(() => { lavoro.risolvi(); }, (e: unknown) => { annota('errore', 'archivio.coda', e); lavoro.risolvi(); });
  }

  private async esegui(lavoro: Lavoro): Promise<void> {
    // superato da una ricarica (conflitto) o degradato: niente commit; creaSnapshot lo legge come rifiuto
    if (lavoro.epoca !== this.epoca) { lavoro.errore = new ErroreConflitto(); return; }
    if (this._modalita !== 'idb' || !this.db) { lavoro.errore = new ErroreIDB('non-disponibile', TESTO_SNAPSHOT_SENZA_IDB); return; }
    const adesso = this.d.adesso();
    const payload = this.preparaPayload(lavoro.motivo, this._stato, lavoro.snapshot, lavoro.strict, lavoro.rev, adesso);
    if (lavoro.soloSeSnapshot) {
      lavoro.scelta = payload.scelte[0] ?? { salta: 'duplicato' };
      if (!payload.p.snapshot?.length) { this.registraEsito(payload); return; }   // copia saltata: è l'esito finale
    }
    try {
      await this.commitConRipresa(payload.p);
    } catch (e) {
      lavoro.errore = comeErroreIDB(e);
      await this.gestisciErroreCommit(e);
      return;
    }
    this.dopoCommit(payload.p.meta);
    // aggiornaMeta e creaSnapshot non scrivono il mirror: la marca torna alla rev su disco, altrimenti le modifiche
    // fatte in solo-mirror al prossimo avvio (rev ripartita dalla marca) risulterebbero «allineate» e si perderebbero
    if (this.revMirror < payload.p.meta.rev) this.scriviMirrorOra(payload.p.meta.rev, adesso);
    this.registraEsito(payload);
    if (lavoro.motivo !== null) this.emetti({ tipo: 'salvato', motivo: lavoro.motivo, rev: payload.p.meta.rev });
  }

  /** Dopo un commit riuscito: rev, anelli e data dal payload; il resto del meta in memoria (registro, persistenza) resta. */
  private dopoCommit(m: Meta): void {
    this._meta = { ...this._meta, rev: m.rev, aggiornatoIl: m.aggiornatoIl, anelli: m.anelli };
    if (this.revPrenotata < m.rev) this.revPrenotata = m.rev;
  }

  /** Righe di registro e avviso di calo di un payload: entrano nel meta in memoria solo a esito certo (C-07). */
  private registraEsito(x: { registro: readonly VoceRegistro[]; calo: boolean }): void {
    if (x.registro.length) this._meta = { ...this._meta, registro: [...this._meta.registro, ...x.registro].slice(-MAX_REGISTRO) };
    if (x.calo) this.emetti({ tipo: 'avviso', testo: TESTO_CALO });
  }

  /** Payload di un commit: snapshot scelti con scegliSlot due volte (il secondo sugli anelli aggiornati e senza lo slot
   *  del primo, C-07).
   *  meta.rev = la rev prenotata dal lavoro, la stessa della marca del mirror: una rev saltata (commit fallito, copia
   *  saltata) resta un buco innocuo, perché il controllo dei conflitti guarda solo revAttesa. Il registro nuovo va solo
   *  nel meta del payload; quello in memoria lo riceve registraEsito. */
  private preparaPayload(motivo: MotivoModifica | null, stato: Stato, richieste: readonly RichiestaSnapshot[], strict: boolean,
    rev: number, adesso: EpochMs, extra: { meta?: Partial<Meta>; legacy?: VoceLegacy[] } = {},
  ): { p: PayloadCommit; scelte: SceltaSlot[]; registro: VoceRegistro[]; calo: boolean } {
    const anelli = [0, 1, 2, 3, 4].map((i) => this._meta.anelli[i] ?? null);
    const snapshot: NonNullable<PayloadCommit['snapshot']>[number][] = [];
    const scelte: SceltaSlot[] = [];
    const registro: VoceRegistro[] = [];
    let calo = false;
    for (const r of richieste) {
      const st = r.stato ?? structuredClone(stato);
      const firma = fnv1a(JSON.stringify(st));
      const { chiuse, serieFatte } = contaChiuse(st);
      // la seconda chiamata vede gli anelli aggiornati e non può riprendere lo slot del «pre» (C-07): se non resta
      // uno slot ammesso salta il «post», mai il «pre»
      const scelta = scegliSlot(anelli, { chiuse, firma }, r.consentiCalo, snapshot.map((x) => x.valore.slot));
      scelte.push(scelta);
      if ('slot' in scelta) {
        const info: InfoSlot = { slot: scelta.slot, il: adesso, motivo: r.motivo, rev: r.rev ?? rev, chiuse, serieFatte, firma, app: this.d.versioneApp };
        const valore: Snapshot = { ...info, stato: st };
        snapshot.push({ chiave: IDB.slot[scelta.slot], valore });
        anelli[scelta.slot] = info;
      } else if (scelta.salta === 'calo') {
        registro.push({ il: adesso, tipo: 'snapshot', righe: ['Copia «' + r.motivo + '» non scritta: meno sedute chiuse (' + String(chiuse) + ') di tutte le copie.'] });
        calo = true;
      }
    }
    const tipo = motivo ? TIPO_REGISTRO[motivo] : undefined;
    if (tipo && motivo) {
      registro.push({ il: adesso, tipo, righe: [motivo + ': ' + String(contaChiuse(this._stato).chiuse) + ' → ' + String(contaChiuse(stato).chiuse) + ' sedute chiuse.'] });
    }
    const base = { ...this._meta, ...extra.meta };
    const meta: Meta = { ...base, rev, aggiornatoIl: adesso, anelli, registro: [...base.registro, ...registro].slice(-MAX_REGISTRO) };
    const p: PayloadCommit = { revAttesa: this._meta.rev, stato, meta, snapshot, durability: strict ? 'strict' : 'default' };
    if (extra.legacy?.length) p.legacy = extra.legacy;
    return { p, scelte, registro, calo };
  }

  private opzioniApertura(): Parameters<typeof apriDB>[0] | null {
    if (!this.d.idb) return null;
    return {
      fabbrica: this.d.idb, timeoutMs: this.d.timeoutMs ?? IDB.timeoutAperturaMs,
      suVersionchange: () => { this.suVersionchange(); }, suBloccato: () => { this.avvisa('Chiudi le altre finestre di IronHorse per finire l\'aggiornamento.'); },
    };
  }

  /** bp-1 §8.4: connessione persa (Safari) → chiudi, riapri una volta, ritenta lo stesso commit. */
  private async commitConRipresa(p: PayloadCommit): Promise<void> {
    if (!this.db) throw new ErroreIDB('non-disponibile', 'IndexedDB non disponibile.');
    try {
      await commit(this.db, p);
    } catch (e) {
      const o = this.opzioniApertura();
      if (classificaErrore(e) !== 'connessione-persa' || !o) throw e;
      annota('avviso', 'archivio.commit', e);
      tenta('archivio.chiudi', () => { this.db?.close(); });
      this.db = await apriDB(o);
      await commit(this.db, p);
    }
  }

  /** bp-1 §8.4 e C-36: conflitto → ricarica e mirror riscritto; connessione persa, timeout → solo-mirror; il resto → evento. */
  private async gestisciErroreCommit(e: unknown): Promise<void> {
    const tipo = classificaErrore(e);
    annota('errore', 'archivio.commit', e, { tipo });
    this.aggiungiRegistro('idb', ['Salvataggio non riuscito (' + tipo + '): ' + (e instanceof Error ? e.message : String(e))], this.d.adesso());
    if (tipo === 'conflitto') {
      const ricaricato = await tentaAsync('archivio.ricarica', this.ricaricaDaDisco(null), 'errore');
      if (ricaricato) {
        this.scriviMirrorOra(this._meta.rev, this.d.adesso());
        this.emetti({ tipo: 'ricaricato', perche: 'conflitto' });
      }
      return;
    }
    if (tipo === 'connessione-persa' || tipo === 'timeout' || tipo === 'non-disponibile') { this.degrada(tipo); return; }
    this.emetti({ tipo: 'degradato', causa: tipo });
  }

  private degrada(causa: TipoErroreIDB): void {
    if (this._modalita === 'idb') this._modalita = 'solo-mirror';
    tenta('archivio.chiudi', () => { this.db?.close(); });
    this.db = null;
    if (this.aperto) { const a = this.aperto; this.aperto = null; this.avvia(a); }   // il mirror ha già tutto
    this.emetti({ tipo: 'degradato', causa });
    this.emetti({ tipo: 'avviso', testo: TESTO_DEGRADATO });
  }

  suVersionchange(): void {
    this.db = null;
    if (this._modalita === 'idb') this._modalita = 'solo-mirror';
    this.emetti({ tipo: 'avviso', testo: 'IronHorse si è aggiornato in un\'altra finestra: ricarica.' });
  }

  /** Ricarica stato e meta da IDB (letti ora se `letto` è null). false se su disco non c'è uno stato usabile. */
  private async ricaricaDaDisco(letto: { stato: unknown; meta: unknown } | null): Promise<boolean> {
    if (!this.db) return false;
    const l = letto ?? await leggiStatoEMeta(this.db);
    const stato = statoDa(l.stato, 'IndexedDB', this.d.catalogo);
    if (!stato) { annota('errore', 'archivio.ricarica', 'stato su disco non usabile'); return false; }
    const adesso = this.d.adesso();
    const b = bonifica(stato, adesso);
    this.epoca++;
    if (this.aperto) {
      const a = this.aperto;
      this.aperto = null;
      if (a.timer !== null) clearTimeout(a.timer);
      a.risolvi();
    }
    this._stato = { ...b.stato, sessioni: ordinaSessioni(b.stato.sessioni) };
    this._meta = validaMeta(l.meta, adesso);
    this.revPrenotata = this._meta.rev;
    this._gen++;
    return true;
  }

  async flush(): Promise<void> {
    if (this.aperto) this.avvia(this.aperto);
    await this.coda;
  }

  async ricaricaSeCambiato(): Promise<boolean> {
    if (this._modalita !== 'idb' || !this.db || this.occupato) return false;
    await this.flush();
    if (!this.db) return false;
    let l: { stato: unknown; meta: unknown };
    try {
      l = await leggiStatoEMeta(this.db);
    } catch (e) {
      annota('avviso', 'archivio.ricarica', e);
      return false;
    }
    const rev = eRecord(l.meta) && typeof l.meta.rev === 'number' ? l.meta.rev : 0;
    if (rev === this._meta.rev || !(await this.ricaricaDaDisco(l))) return false;
    this.emetti({ tipo: 'ricaricato', perche: 'altra-finestra' });
    return true;
  }

  async sostituisci(nuovo: Stato, motivo: MotivoModifica, opz?: { consentiCalo?: boolean }): Promise<void> {
    if (this._modalita === 'sola-lettura') throw new ErroreSolaLettura();
    if (this.occupato) throw new ErroreOccupato();
    if (this.inEmissione > 0) {
      // C-42 come in modifica: in produzione si rimanda a un microtask, prima di toccare occupato
      if (import.meta.env.DEV) throw new Error('sostituisci durante un evento cambiato');
      annota('avviso', 'archivio', 'sostituisci durante un evento cambiato: rimandata', { motivo });
      return new Promise((ok, ko) => { queueMicrotask(() => { this.sostituisci(nuovo, motivo, opz).then(ok, ko); }); });
    }
    this.occupato = true;
    // `nuovo` è calcolato sullo stato di adesso: se una ricarica (conflitto, altra finestra) lo cambia prima del commit
    // si rifiuta senza scrivere nulla; il chiamante ha già avuto 'ricaricato' e ripete l'azione (bp-1 §8.4)
    const epoca = this.epoca;
    try {
      await this.flush();
      if (this.epoca !== epoca) throw new ErroreConflitto();
      const p = POLITICA[motivo], nomi = NOMI_SNAPSHOT[motivo];
      const adesso = this.d.adesso();
      const pronto = preparaIngresso(nuovo, this.d.catalogo);
      const metaExtra: Partial<Meta> = motivo === 'azzera-storico' || motivo === 'azzera-tutto' ? { noAutoRipristino: true } : {};
      if (this._modalita !== 'idb' || !this.db) {
        // solo-mirror: prima il mirror; se non si scrive, nulla cambia
        const rev = this.revPrenotata + 1;
        if (this.d.storage) {
          const r = scriviMirror(this.d.storage, pronto, rev, adesso, this.d.schedaAttivaId());
          if (r.esito !== 'ok') throw new ErroreIDB(r.esito === 'quota' ? 'quota' : 'altro', 'Copia locale non scritta: ' + r.messaggio);
          this.revMirror = rev;
        }
        this.revPrenotata = rev;
        this._stato = pronto;
        this._gen++;
        this._meta = { ...this._meta, ...metaExtra, rev, aggiornatoIl: adesso };
        this.emetti({ tipo: 'cambiato', motivo, struttura: true, gen: this._gen });
        return;
      }
      const consenso = p.consentiCalo || opz?.consentiCalo === true;
      const richieste: RichiestaSnapshot[] = [];
      if (nomi?.pre) richieste.push({ motivo: nomi.pre, stato: structuredClone(this._stato), consentiCalo: false, rev: this._meta.rev });
      if (nomi?.post && consenso) richieste.push({ motivo: nomi.post, stato: pronto, consentiCalo: true, rev: null });
      // in coda dopo eventuali aggiornaMeta/creaSnapshot arrivati durante il flush; sempre strict (C-07). La rev si
      // prenota ora: chi entra in coda dopo ne ha una più alta, così meta.rev su disco cresce sempre.
      const rev = ++this.revPrenotata;
      const fatto = this.coda.then(() => this.commitSostituzione(pronto, motivo, richieste, true, rev, adesso, metaExtra, epoca));
      this.coda = fatto.then(() => undefined, () => undefined);
      await fatto;
    } finally {
      this.occupato = false;
    }
  }

  /** C-07: prima IDB, poi memoria + mirror + 'cambiato' + 'salvato'. Se il commit fallisce nulla cambia e si rifiuta. */
  private async commitSostituzione(pronto: Stato, motivo: MotivoModifica, richieste: readonly RichiestaSnapshot[], strict: boolean,
    rev: number, adesso: EpochMs, metaExtra: Partial<Meta>, epoca: number): Promise<void> {
    // un commit in coda prima di questo (aggiornaMeta arrivato durante il flush) è andato in conflitto e ha ricaricato
    if (this.epoca !== epoca) throw new ErroreConflitto();
    const payload = this.preparaPayload(motivo, pronto, richieste, strict, rev, adesso, { meta: metaExtra });
    const { p } = payload;
    try {
      await this.commitConRipresa(p);
    } catch (e) {
      await this.gestisciErroreCommit(e);
      throw comeErroreIDB(e);
    }
    this._stato = pronto;
    this._gen++;
    this._meta = { ...this._meta, ...metaExtra };
    this.dopoCommit(p.meta);
    this.registraEsito(payload);
    this.scriviMirrorOra(p.meta.rev, adesso);
    this.emetti({ tipo: 'cambiato', motivo, struttura: true, gen: this._gen });
    this.emetti({ tipo: 'salvato', motivo, rev: p.meta.rev });
  }

  /** Commit dell'avvio (migrazione, bonifica, adozione, riconciliazione, recupero): prima IDB, poi memoria. Senza
   *  mirror solo la migrazione (bp-1 §11.2 punto 5) e il recupero da stato illeggibile: la marca resta indietro di uno. */
  async commitAvvio(nuovo: Stato, motivo: MotivoModifica, richieste: readonly RichiestaSnapshot[], o: {
    legacy?: VoceLegacy[]; mirror: boolean; meta?: Partial<Meta>;
  }): Promise<boolean> {
    const adesso = this.d.adesso();
    const payload = this.preparaPayload(motivo === 'migrazione' || motivo === 'bonifica' ? null : motivo, nuovo, richieste,
      POLITICA[motivo].durability === 'strict' || motivo === 'ripristino-snapshot', ++this.revPrenotata, adesso,
      { meta: o.meta ?? {}, legacy: o.legacy ?? [] });
    const { p } = payload;
    try {
      await this.commitConRipresa(p);
    } catch (e) {
      annota('errore', 'archivio.avvio', e, { motivo });
      tenta('archivio.chiudi', () => { this.db?.close(); });
      this.db = null;
      this._modalita = 'solo-mirror';
      return false;
    }
    this._stato = nuovo;
    this._meta = { ...this._meta, ...o.meta };
    this.dopoCommit(p.meta);
    this.registraEsito(payload);
    if (o.mirror) this.scriviMirrorOra(p.meta.rev, adesso);
    return true;
  }

  /** Per l'avvio: stato e meta in memoria senza commit (solo-mirror, o dopo un commit fallito). */
  impostaInMemoria(stato: Stato, meta: Partial<Meta>): void {
    this._stato = stato;
    this._meta = { ...this._meta, ...meta };
    if (this.revPrenotata < this._meta.rev) this.revPrenotata = this._meta.rev;
  }

  aggiornaMeta(patch: PatchMeta): Promise<void> {
    if (this._modalita === 'sola-lettura') return Promise.reject(new ErroreSolaLettura());
    this._meta = { ...this._meta, ...patch };
    if (this._modalita !== 'idb') return Promise.resolve();
    const lavoro = this.lavoroAperto();
    this.avvia(lavoro);
    return lavoro.promessa;
  }

  async creaSnapshot(opz?: { consentiCalo?: boolean }): Promise<SceltaSlot> {
    if (this._modalita === 'sola-lettura') throw new ErroreSolaLettura();
    if (this._modalita !== 'idb') throw new ErroreIDB('non-disponibile', TESTO_SNAPSHOT_SENZA_IDB);
    if (this.aperto) this.avvia(this.aperto);
    const lavoro = this.nuovoLavoro();
    lavoro.soloSeSnapshot = true;
    lavoro.strict = true;
    lavoro.snapshot.push({ motivo: 'manuale', stato: null, consentiCalo: opz?.consentiCalo === true, rev: null });
    this.avvia(lavoro);
    await lavoro.promessa;
    if (lavoro.errore) throw lavoro.errore;
    if (!lavoro.scelta) throw new ErroreIDB('altro', 'Copia di sicurezza non scritta.');   // esegui interrotto (annotato)
    return lavoro.scelta;
  }

  async leggiSnapshot(slot: number): Promise<Snapshot | null> {
    if (!this.db) return null;
    const v = await tentaAsync('archivio.snapshot', leggiSnapshotIDB(this.db, slot), 'avviso');
    return snapshotValido(v, this.d.catalogo);
  }

  async leggiLegacy(chiave: string): Promise<VoceLegacy | null> {
    if (!this.db) return null;
    return (await tentaAsync('archivio.legacy', leggiLegacyIDB(this.db, chiave), 'avviso')) ?? null;
  }
}

/** bp-1 §9.1: ogni snapshot si rivalida alla lettura; uno rotto vale come assente. */
function snapshotValido(v: unknown, cat: CatalogoMinimo): Snapshot | null {
  if (!eRecord(v) || !eInfoSlot(v)) return null;
  const stato = statoDa(v.stato, 'copia di sicurezza ' + String(v.slot), cat);
  return stato ? { ...v, stato } : null;
}

const VUOTO_BONIFICA = { rimosse: 0, bozze: 0, dimenticate: 0 };

/** Fine dell'avvio: persistenza (solo se installata), recuperabili e proposta del sito anche per il caso A. */
function chiudiAvvio(d: DipendenzeArchivio, a: ArchivioVivo, rapporto: RapportoAvvio, adesso: EpochMs): { archivio: Archivio; rapporto: RapportoAvvio } {
  rapporto.modalita = a.modalita;
  rapporto.recuperabili = a.meta.recuperabili.reduce((n, r) => n + r.ids.length, 0);
  rapporto.proponiSito = contaChiuse(a.stato).chiuse === 0 && !a.meta.noAutoRipristino;
  if (d.installata) a.chiediPersistenza(adesso, true);
  return { archivio: a, rapporto };
}

/** Stato IDB rotto: lo snapshot valido più recente, o il mirror se più nuovo (bp-1 §11.1). */
async function recupera(db: IDBDatabase, cat: CatalogoMinimo, mirror: LetturaMirror | null): Promise<{ stato: Stato; da: string } | null> {
  const validi: Snapshot[] = [];
  for (let i = 0; i < 5; i++) {
    const s = snapshotValido(await tentaAsync('archivio.avvio', leggiSnapshotIDB(db, i), 'avviso'), cat);
    if (s) validi.push(s);
  }
  validi.sort((a, b) => b.il - a.il || b.rev - a.rev);
  const dalMirror = mirror?.oggetto ? statoDa(mirror.oggetto, 'gym_v1', cat) : null;
  const migliore = validi[0];
  if (dalMirror && (!migliore || (mirror?.marca && mirror.marca.rev > migliore.rev))) return { stato: dalMirror, da: 'la copia locale gym_v1' };
  if (migliore) return { stato: migliore.stato, da: 'la copia del ' + dataBreve(migliore.il) };
  return null;
}

export async function apriArchivio(d: DipendenzeArchivio, opz?: { solaLettura?: Stato }): Promise<{ archivio: Archivio; rapporto: RapportoAvvio }> {
  const adesso = d.adesso();
  if (opz?.solaLettura) {
    const archivio = new ArchivioVivo(d, { stato: opz.solaLettura, meta: metaNuova(adesso, 'sito'), modalita: 'sola-lettura', db: null });
    return {
      archivio, rapporto: {
        origine: 'sito', migrazione: null, bonifica: VUOTO_BONIFICA, mirror: 'non-letto', daCopiaDiSicurezza: false, riconciliate: 0,
        recuperabili: 0, proponiSito: false, modalita: 'sola-lettura', avvisi: [],
      },
    };
  }
  const avvisi: string[] = [];
  const rapporto: RapportoAvvio = {
    origine: 'nuovo', migrazione: null, bonifica: { ...VUOTO_BONIFICA }, mirror: 'non-letto', daCopiaDiSicurezza: false,
    riconciliate: 0, recuperabili: 0, proponiSito: false, modalita: 'idb', avvisi,
  };
  let archivio: ArchivioVivo | null = null;
  let db: IDBDatabase | null = null;
  let letto: { stato: unknown; meta: unknown } | null = null;
  if (d.idb) {
    try {
      db = await apriDB({
        fabbrica: d.idb, timeoutMs: d.timeoutMs ?? IDB.timeoutAperturaMs,
        suVersionchange: () => { archivio?.suVersionchange(); },
        suBloccato: () => {
          const t = 'Chiudi le altre finestre di IronHorse per finire l\'aggiornamento.';
          if (archivio) archivio.avvisa(t);
          else avvisi.push(t);
        },
      });
      letto = await leggiStatoEMeta(db);
    } catch (e) {
      annota('avviso', 'archivio.avvio', e);
      tenta('archivio.chiudi', () => { db?.close(); });
      db = null;
    }
  }
  const mirror = d.storage ? leggiMirror(d.storage) : null;
  const meta = db && letto ? validaMeta(letto.meta, adesso) : metaNuova(adesso, 'nuovo');
  const a = new ArchivioVivo(d, { stato: statoVuoto(), meta, modalita: db ? 'idb' : 'solo-mirror', db });
  archivio = a;

  let statoIDB: Stato | null = null;
  const legacyRotto: VoceLegacy[] = [];
  if (db && letto && letto.stato !== undefined) {
    statoIDB = statoDa(letto.stato, 'IndexedDB', d.catalogo);
    if (!statoIDB) {
      legacyRotto.push({ chiave: 'stato-illeggibile-' + String(adesso), testo: tenta('archivio.avvio', () => JSON.stringify(letto?.stato) ?? null) ?? null, letteIl: adesso });
      const r = await recupera(db, d.catalogo, mirror);
      if (r) {
        const b = bonifica(r.stato, adesso);
        const nuovo = preparaIngresso(b.stato, d.catalogo);
        rapporto.bonifica = { rimosse: b.rimosse.length, bozze: b.bozze.length, dimenticate: b.dimenticate.length };
        a.impostaInMemoria(nuovo, {});
        avvisi.push('Ripristinata ' + r.da + ': i dati del telefono erano illeggibili.');
        if (!(await a.commitAvvio(nuovo, 'ripristino-snapshot', [], { legacy: legacyRotto, mirror: false }))) avvisi.push(TESTO_DEGRADATO);
        rapporto.origine = a.meta.origine;
        return chiudiAvvio(d, a, rapporto, adesso);
      }
    }
  }

  if (statoIDB) {
    // Caso A (bp-1 §11.1)
    rapporto.origine = meta.origine;
    a.impostaInMemoria(statoIDB, {});
    let candidato: Stato = statoIDB;
    let motivo: MotivoModifica | null = null;
    let soloMirror: Stato | null = null;
    if (mirror) {
      const val = valutaMirror(mirror, meta);
      rapporto.mirror = val;
      if (val === 'piu-nuovo-nostro' || val === 'modificato-fuori') {
        const dalMirror = mirror.oggetto ? statoDa(mirror.oggetto, 'gym_v1', d.catalogo) : null;
        if (!dalMirror) annota('avviso', 'archivio.avvio', 'mirror ' + val + ' ma non usabile');
        else if (val === 'piu-nuovo-nostro') {
          const adottato = preparaIngresso(bonifica({ ...dalMirror, quarantena: statoIDB.quarantena }, adesso).stato, d.catalogo);
          soloMirror = adottato;
          if (!uguali(adottato, preparaIngresso(bonifica(statoIDB, adesso).stato, d.catalogo))) { candidato = adottato; motivo = 'adozione-mirror'; }
        } else {
          // il «fantasma di oggi» della 1.0 (seduta vuota creata a ogni disegno, r.2184–2188 e r.2259) bonifica lo tiene
          // perché è di oggi: qui non entra, o basterebbe aprire la 1.0 per «recuperare» una seduta vuota (bp-1 §6.3)
          const pulito = bonifica(dalMirror, adesso).stato;
          const entrante = preparaIngresso({ ...pulito, sessioni: pulito.sessioni.filter((s) => s.chiusa || s.inizio != null || conSegnali(segnali(s))) }, d.catalogo);
          soloMirror = preparaIngresso({ ...entrante, quarantena: statoIDB.quarantena }, d.catalogo);
          const piano = pianificaImport(statoIDB, entrante, 'unisci', adesso);
          if (piano.haModifiche) {
            candidato = applicaPiano(statoIDB, entrante, piano);
            motivo = 'riconciliazione';
            rapporto.riconciliate = piano.aggiunte.length;   // types.ts: le sedute AGGIUNTE (toast «Recuperate N sedute»)
          }
        }
      }
    }
    const b = bonifica(candidato, adesso);
    rapporto.bonifica = { rimosse: b.rimosse.length, bozze: b.bozze.length, dimenticate: b.dimenticate.length };
    const finale = preparaIngresso(b.stato, d.catalogo);
    if (b.rimosse.length) a.impostaInMemoria(statoIDB, { registro: [...a.meta.registro, { il: adesso, tipo: 'bonifica' as const, righe: ['Tolte ' + String(b.rimosse.length) + ' sedute vuote: ' + b.rimosse.map((r) => r.id).join(', ') + '.'] }].slice(-MAX_REGISTRO) });
    if (motivo) {
      const pre: RichiestaSnapshot = { motivo: motivo === 'adozione-mirror' ? 'pre-adozione-mirror' : 'pre-riconciliazione', stato: structuredClone(statoIDB), consentiCalo: false, rev: meta.rev };
      if (!(await a.commitAvvio(finale, motivo, [pre], { mirror: true }))) {
        a.impostaInMemoria(soloMirror ?? finale, {});
        avvisi.push(TESTO_DEGRADATO);
        rapporto.riconciliate = 0;
      }
    } else if (b.rimosse.length) {
      if (!(await a.commitAvvio(finale, 'bonifica', [], { mirror: true }))) {
        a.impostaInMemoria(finale, {});
        avvisi.push(TESTO_DEGRADATO);
      }
    } else {
      a.impostaInMemoria(finale, {});                   // ancore completate: vanno su disco col commit successivo
    }
    return chiudiAvvio(d, a, rapporto, adesso);
  }

  // Caso B (bp-1 §11.2): IDB vuoto o illeggibile senza copie, oppure solo-mirror (§11.4)
  const chiavi = [CHIAVI_LS.dati, CHIAVI_LS.bak, CHIAVI_LS.bozzaV1] as const;
  const valutati = chiavi.map((k) => valutaCandidato(k, leggiChiave(d.storage, k), d.catalogo));
  const noAutoTesto = leggiChiave(d.storage, CHIAVI_LS.noAuto);
  const noAuto = !!noAutoTesto;
  const scelta = scegliSorgenteIniziale(valutati.map((v) => v.candidato), noAuto);
  const info = valutati.find((v) => v.candidato === scelta.primaria) ?? null;
  const b = bonifica(scelta.primaria?.stato ?? statoVuoto(), adesso);
  const stato = preparaIngresso(b.stato, d.catalogo);
  const righe = [...(info?.righe ?? []), ...scelta.righe];
  rapporto.origine = scelta.primaria?.chiave ?? 'nuovo';
  rapporto.migrazione = info && info.daVersione !== null ? { da: info.daVersione, righe } : null;
  rapporto.bonifica = { rimosse: b.rimosse.length, bozze: b.bozze.length, dimenticate: b.dimenticate.length };
  rapporto.daCopiaDiSicurezza = scelta.primaria?.chiave === 'gym_v1_bak';
  const registro: VoceRegistro[] = [];
  if (righe.length) registro.push({ il: adesso, tipo: 'migrazione', righe });
  if (b.rimosse.length) registro.push({ il: adesso, tipo: 'bonifica', righe: ['Tolte ' + String(b.rimosse.length) + ' sedute vuote: ' + b.rimosse.map((r) => r.id).join(', ') + '.'] });
  const metaB: Partial<Meta> = {
    origine: rapporto.origine, noAutoRipristino: noAuto, recuperabili: scelta.recuperabili,
    firmaMirrorAdottato: mirror?.firmaCalcolata ?? null, registro: [...meta.registro, ...registro].slice(-MAX_REGISTRO),
  };
  if (db) {
    const legacy: VoceLegacy[] = [...legacyRotto, ...[...chiavi, CHIAVI_LS.noAuto].map((k): VoceLegacy => ({
      chiave: k, testo: k === CHIAVI_LS.noAuto ? noAutoTesto : (valutati.find((v) => v.candidato.chiave === k)?.candidato.testo ?? null), letteIl: adesso,
    }))];
    a.impostaInMemoria(stato, {});
    if (!(await a.commitAvvio(stato, 'migrazione', [], { legacy, mirror: false, meta: metaB }))) {
      a.impostaInMemoria(stato, metaB);
      avvisi.push(TESTO_DEGRADATO);
    }
  } else {
    // solo-mirror: lo stato vive in memoria. Ogni commit riscrive la marca alla sua rev, tranne la migrazione e il
    // recupero all'avvio, che la lasciano indietro di uno (gym_v1 senza marca = solo la migrazione): ripartendo da
    // marca + 1 la prima modifica ha una rev più alta di quella su disco e al ritorno di IDB il mirror vince (§8.4)
    a.impostaInMemoria(stato, { ...metaB, rev: (mirror?.marca?.rev ?? 0) + 1 });
    if (d.idb) avvisi.push(TESTO_DEGRADATO);
  }
  const fine = chiudiAvvio(d, a, rapporto, adesso);
  rapporto.proponiSito = scelta.proponiSito;
  return fine;
}
