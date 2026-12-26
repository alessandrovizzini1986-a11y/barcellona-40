/* Ponte verso il guscio Android (contratto del ponte, versione 1). L'app Android è una WebView che carica questo stesso
   sito e gli mette davanti window.IronHorseNativo: due metodi, stringa JSON in e stringa JSON fuori. Nel browser
   l'oggetto non c'è e tutto resta com'è.
   Da qui non esce mai un'eccezione: ponte assente, che lancia, risposta che non è JSON o con ok:false → null, cioè
   «funzione non disponibile», e chi chiama ripiega su ciò che fa il browser (non per i file, se il guscio dichiara di
   saperli consegnare: vedi consegnaFile). Una funzione nativa si usa solo se info()
   la elenca fra le capacità (ha()). Foglia: oltre ai tipi importa solo la diagnostica, dove finiscono il tipo del
   messaggio e il codice d'errore, mai i dati. Il permesso GitHub e la chiave del trainer non passano mai di qui. */
import { annota } from '../errori/diagnostica.ts';

export type Capacita = 'voce' | 'schermo' | 'timer' | 'aptica' | 'file' | 'stampa' | 'widget' | 'notifiche';

export interface InfoNativo {
  readonly v: number;
  readonly app: { readonly codice: number; readonly nome: string };
  /** SDK_INT */
  readonly android: number;
  readonly webview: string;
  readonly capacita: readonly string[];
}

/** Il conto alla rovescia che il guscio tiene per la pagina: notifica continua fino a `fine`, poi (solo se l'app non è
 *  in primo piano) notifica d'avviso con suono e vibrazione e, se c'è, la frase a voce. */
export interface TimerNativo {
  id: string;
  /** epoch ms */
  fine: number;
  /** secondi */
  tot: number;
  titolo: string; testo: string; fineTitolo: string; fineTesto: string;
  frase?: string; volume?: number; velocita?: number;
}
export interface FileNativo { nome: string; mime: string; base64: string }
export interface RigaWidget { sopra: string; titolo: string; riga: string }

/** Messaggi JS → nativo. */
export type MessaggioNativo =
  | { tipo: 'pronto' }
  | { tipo: 'schermo'; acceso: boolean }
  | { tipo: 'voce'; testo: string; volume: number; velocita: number }
  | { tipo: 'voce-zitta' }
  | { tipo: 'voce-stato' }
  | { tipo: 'vibra'; schema: number[] }
  | ({ tipo: 'timer' } & TimerNativo)
  | { tipo: 'timer-ferma' }
  | { tipo: 'timer-esito'; id: string }
  | ({ tipo: 'file-salva' } & FileNativo)
  | ({ tipo: 'file-condividi'; titolo?: string } & FileNativo)
  | { tipo: 'stampa'; nome: string }
  | { tipo: 'widget'; data: string; oggi: RigaWidget; poi: RigaWidget; stella?: string }
  | { tipo: 'apri'; url: string }
  | { tipo: 'permessi' }
  | { tipo: 'chiedi-notifiche' };
export type TipoMessaggio = MessaggioNativo['tipo'];

/** Ciò che la risposta aggiunge a ok:true, per i messaggi che chiedono qualcosa. */
interface Risposte {
  'voce-stato': { pronta: boolean; italiano: boolean };
  'timer-esito': { avvisato: boolean; alle: number };
  'file-salva': { dove: string };
  permessi: { notifiche: boolean; svegliaEsatta: boolean };
}
/** I campi sono facoltativi: la risposta arriva da fuori e qui se ne controlla solo ok. */
export type RispostaNativa<T extends TipoMessaggio> = { ok: true } & (T extends keyof Risposte ? Partial<Risposte[T]> : unknown);

/** Eventi nativo → JS (CustomEvent «ironhorse-nativo» su window). `azione` arriva dopo «pronto». */
export type EventoNativo =
  | { tipo: 'permessi'; notifiche: boolean; svegliaEsatta: boolean }
  | { tipo: 'azione'; azione: 'oggi' | 'storico' };
export const EVENTO_NATIVO = 'ironhorse-nativo';

export interface Ponte {
  /** true nell'app Android, anche se poi info() non si legge. */
  readonly presente: boolean;
  /** Letta finché non arriva (poi mai più), al massimo MAX_LETTURE_INFO volte; null nel browser o con un ponte rotto. */
  info(): InfoNativo | null;
  ha(c: Capacita): boolean;
  /** null = funzione non disponibile. */
  invia<M extends MessaggioNativo>(m: M): RispostaNativa<M['tipo']> | null;
  /** Restituisce la funzione che smette di ascoltare. */
  ascolta(cb: (e: EventoNativo) => void): () => void;
}

/** I metodi vanno chiamati sull'oggetto iniettato: staccati da lui (const f = o.invia) Android li rifiuta. */
interface Grezzo { info(): unknown; invia(json: string): unknown }

const oggetto = (x: unknown): Record<string, unknown> | null =>
  (typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : null);
const daJson = (x: unknown): Record<string, unknown> | null => (typeof x === 'string' ? oggetto(JSON.parse(x)) : null);
const numero = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const stringa = (x: unknown): string => (typeof x === 'string' ? x : '');

function comeEvento(x: unknown): EventoNativo | null {
  const o = oggetto(x);
  if (o?.tipo === 'permessi') return { tipo: 'permessi', notifiche: o.notifiche === true, svegliaEsatta: o.svegliaEsatta === true };
  if (o?.tipo === 'azione' && (o.azione === 'oggi' || o.azione === 'storico')) return { tipo: 'azione', azione: o.azione };
  return null;
}

/** All'avvio dell'app la prima info() può arrivare prima che il guscio abbia riconosciuto la pagina (risponde
 *  «origine»): un null non si tiene in memoria, si rilegge alla chiamata dopo. Il tetto serve a un ponte davvero rotto:
 *  oltre non lo si interroga più e la diagnostica non si riempie. */
const MAX_LETTURE_INFO = 20;
const ATTESA_INFO = { ogniMs: 50, maxMs: 1000 } as const;

export function creaPonte(win: object = globalThis): Ponte {
  const grezzo = (win as { IronHorseNativo?: Partial<Grezzo> }).IronHorseNativo;
  const presente = typeof grezzo?.invia === 'function';
  let info: InfoNativo | null = null;
  let letture = 0;

  function leggiInfo(): InfoNativo | null {
    if (!presente || typeof grezzo.info !== 'function') return null;
    try {
      const o = daJson(grezzo.info());
      if (!o || !Array.isArray(o.capacita)) return null;
      const app = oggetto(o.app);
      return {
        v: numero(o.v), app: { codice: numero(app?.codice), nome: stringa(app?.nome) }, android: numero(o.android),
        webview: stringa(o.webview), capacita: o.capacita.filter((c) => typeof c === 'string'),
      };
    } catch (e) {
      annota('avviso', 'nativo', e);
      return null;
    }
  }

  const ponte: Ponte = {
    presente,
    info() {
      if (info === null && presente && letture < MAX_LETTURE_INFO) {
        letture++;
        info = leggiInfo();
      }
      return info;
    },
    ha: (c) => ponte.info()?.capacita.includes(c) === true,
    invia<M extends MessaggioNativo>(m: M): RispostaNativa<M['tipo']> | null {
      if (!presente || typeof grezzo.invia !== 'function') return null;
      try {
        const r = daJson(grezzo.invia(JSON.stringify(m)));
        if (r?.ok === true) return r as RispostaNativa<M['tipo']>;
        annota('debug', 'nativo', m.tipo + ': ' + (stringa(r?.errore) || 'risposta non valida'));
      } catch (e) {
        annota('avviso', 'nativo', e);
      }
      return null;
    },
    ascolta(cb) {
      const w = win as Partial<Pick<Window, 'addEventListener' | 'removeEventListener'>>;
      const su = (e: Event): void => {
        const ev = comeEvento((e as CustomEvent<unknown>).detail);
        if (!ev) return;
        try {
          cb(ev);
        } catch (err) {
          annota('errore', 'nativo', err);
        }
      };
      w.addEventListener?.(EVENTO_NATIVO, su);
      return () => { w.removeEventListener?.(EVENTO_NATIVO, su); };
    },
  };
  return ponte;
}

/** Prima di creaServizi, che sceglie gli adattatori nativi una volta sola: nell'app, se info() non si legge ancora,
 *  si riprova ogni 50 ms per al massimo 1 s, poi si prosegue comunque. Nel browser (ponte assente) non aspetta. */
export async function attendiInfo(ponte: Ponte,
  pausa: (ms: number) => Promise<void> = (ms) => new Promise((ok) => { setTimeout(ok, ms); })): Promise<void> {
  if (!ponte.presente) return;
  for (let atteso = 0; atteso < ATTESA_INFO.maxMs && ponte.info() === null; atteso += ATTESA_INFO.ogniMs) await pausa(ATTESA_INFO.ogniMs);
}

/** Base64 di un blocco di byte, a pezzi: String.fromCharCode con centinaia di migliaia di argomenti lancia. */
export function base64(byte: Uint8Array): string {
  let s = '';
  for (let i = 0; i < byte.length; i += 0x8000) s += String.fromCharCode(...byte.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Consegna di un file dall'app Android, uguale per tutti i file: prima nella cartella Download del telefono, poi il
 *  foglio di condivisione per chi lo vuole mandare. 'salvato' solo se il guscio dice di averlo scritto nei Download: il
 *  foglio di condivisione risponde quando si apre, non quando il file è arrivato da qualche parte, quindi da solo è
 *  'proposto' e non promette nulla. Prima di Android 10 il guscio non può scrivere nei Download e a file-salva apre lui
 *  il foglio (lo dice con `dove: "condivisione"`): è 'proposto', senza aprirne un secondo.
 *  null = non consegnato (capacità assente o entrambe le vie fallite). Con la capacità presente chi chiama NON ripiega
 *  sul browser (nella WebView <a download> non fa nulla): lo tratta come un errore. */
export function consegnaFile(ponte: Ponte, nome: string, mime: string, byte: Uint8Array): 'salvato' | 'proposto' | null {
  if (!ponte.ha('file')) return null;
  const f: FileNativo = { nome, mime, base64: base64(byte) };
  const dove = ponte.invia({ tipo: 'file-salva', ...f })?.dove;
  if (dove === 'condivisione') return 'proposto';
  const aperto = ponte.invia({ tipo: 'file-condividi', ...f, titolo: nome }) !== null;
  return dove === 'Download' ? 'salvato' : aperto ? 'proposto' : null;
}
