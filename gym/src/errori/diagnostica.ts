/* Diagnostica (contratto §3.3, bp-5 §8.1): anello in memoria di 50 voci, accorpamento entro 60 s, testi ripuliti da
   chiavi e segreti. Le voci >= 'info' si salvano nel deposito (IDB kv:'diagnostica') con 2 s di rinvio. Nessun DOM:
   le voci precoci della sentinella si leggono da globalThis.__ihErroriPrecoci. Non esce mai da sola dal telefono. */
import type { LivelloDiagnostica, VoceDiagnostica } from '../types.ts';

type Extra = Record<string, string | number | boolean>;
interface Deposito { carica(): Promise<VoceDiagnostica[]>; salva(v: VoceDiagnostica[]): Promise<void> }

const MAX_VOCI = 50;
const ACCORPA_MS = 60_000;
const RINVIO_MS = 2000;
const MAX_MESSAGGIO = 300;
const MAX_PILA = 1500;
const ORDINE: Readonly<Record<LivelloDiagnostica, number>> = { debug: 0, info: 1, avviso: 2, errore: 3 };

let versione = '';
let anello: VoceDiagnostica[] = [];
let deposito: Deposito | null = null;
let segretiNoti: () => string[] = () => [];
let rinvio: ReturnType<typeof setTimeout> | null = null;

const taglia = (s: string, n: number): string => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Imposta la versione dell'app scritta nelle voci e raccoglie le voci precoci della sentinella (svuotandone l'elenco:
 *  una seconda chiamata non le ripete). main.ts la chiama all'avvio (§4.2). */
export function impostaVersione(v: string): void {
  versione = v;
  const g = globalThis as { __ihErroriPrecoci?: unknown };
  const precoci = g.__ihErroriPrecoci;
  if (Array.isArray(precoci)) {
    const voci: unknown[] = precoci.slice();
    precoci.length = 0;
    for (const e of voci) annota('errore', 'sentinella', e);
  }
}

/** '#k=…' → '#k=[nascosta]', '?k=…'/'&k=…' (8+ caratteri) → '[nascosta]', ogni segreto noto → '[segreto]'. */
export function ripulisci(s: string): string {
  let r = s.replace(/#k=[^&\s"'<>]*/g, '#k=[nascosta]').replace(/([?&#]k=)[A-Za-z0-9_-]{8,}/g, '$1[nascosta]');
  r = r.replace(/github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+/g, '[segreto]');
  for (const x of segretiNoti()) if (x) r = r.split(x).join('[segreto]');
  return r;
}

function descrivi(errore: unknown): { nome: string; messaggio: string; pila: string | undefined } {
  if (typeof errore === 'string') return { nome: 'string', messaggio: errore, pila: undefined };
  if (typeof errore === 'object' && errore !== null) {
    const o = errore as { name?: unknown; message?: unknown; messaggio?: unknown; stack?: unknown; pila?: unknown };
    const messaggio = typeof o.message === 'string' ? o.message : typeof o.messaggio === 'string' ? o.messaggio : undefined;
    if (messaggio !== undefined) {
      const pila = typeof o.stack === 'string' ? o.stack : typeof o.pila === 'string' ? o.pila : undefined;
      return { nome: typeof o.name === 'string' && o.name ? o.name : 'Error', messaggio, pila };
    }
    return { nome: 'object', messaggio: Object.prototype.toString.call(errore), pila: undefined };
  }
  return { nome: typeof errore, messaggio: String(errore), pila: undefined };
}

function pulisciExtra(extra: Extra): Extra {
  const out: Extra = {};
  for (const [k, v] of Object.entries(extra)) out[k] = typeof v === 'string' ? taglia(ripulisci(v), MAX_MESSAGGIO) : v;
  return out;
}

function programmaSalvataggio(): void {
  if (!deposito || rinvio !== null) return;
  rinvio = setTimeout(() => {
    rinvio = null;
    const d = deposito;
    if (!d) return;
    void tentaAsync('diagnostica', d.salva(anello.filter((v) => v.livello !== 'debug').slice(-MAX_VOCI)));
  }, RINVIO_MS);
}

function annullaRinvio(): void {
  if (rinvio !== null) clearTimeout(rinvio);
  rinvio = null;
}

export function annota(livello: LivelloDiagnostica, dove: string, errore: unknown, extra?: Extra): VoceDiagnostica {
  const d = descrivi(errore);
  const il = Date.now();
  const { nome } = d;
  const messaggio = taglia(ripulisci(d.messaggio), MAX_MESSAGGIO);
  let voce: VoceDiagnostica | undefined;
  for (let k = anello.length - 1; k >= 0 && !voce; k--) {
    const v = anello[k];
    if (v && v.dove === dove && v.nome === nome && v.messaggio === messaggio && il - v.il <= ACCORPA_MS) voce = v;
  }
  if (voce) {
    voce.conteggio++;
    if (ORDINE[livello] > ORDINE[voce.livello]) voce.livello = livello;
  } else {
    voce = { il, livello, dove, nome, messaggio, conteggio: 1, versione };
    if (livello === 'errore' && d.pila) voce.pila = taglia(ripulisci(d.pila), MAX_PILA);
    if (extra) voce.extra = pulisciExtra(extra);
    anello.push(voce);
    if (anello.length > MAX_VOCI) anello = anello.slice(-MAX_VOCI);
  }
  if (ORDINE[voce.livello] >= ORDINE.info) programmaSalvataggio();
  return voce;
}

export function leggiDiagnostica(): readonly VoceDiagnostica[] {
  return anello.slice();
}

/** Le voci rilette dal deposito vengono da IDB: si tengono solo quelle con la forma giusta. */
function valida(v: unknown): v is VoceDiagnostica {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  // il: un istante che Date rappresenta (niente NaN, ±Infinity, fuori scala), sennò toISOString lancia in «Copia dettagli»
  return typeof o.il === 'number' && Number.isFinite(new Date(o.il).getTime())
    && typeof o.livello === 'string' && Object.hasOwn(ORDINE, o.livello)
    && typeof o.dove === 'string' && typeof o.nome === 'string' && typeof o.messaggio === 'string'
    && typeof o.conteggio === 'number' && Number.isInteger(o.conteggio) && o.conteggio >= 1 && typeof o.versione === 'string';
}

/** Persistenza delle voci >= 'info' (rinvio 2 s, max 50). null = solo memoria (vista trainer, test). Le voci già
 *  salvate in passato entrano in testa all'anello. */
export function collegaDeposito(d: Deposito | null): void {
  annullaRinvio();
  deposito = d;
  if (!d) return;
  void tentaAsync('diagnostica', d.carica().then((salvate) => {
    if (deposito !== d || !Array.isArray(salvate)) return;
    anello = [...salvate.filter(valida), ...anello].slice(-MAX_VOCI);
    if (anello.some((v) => ORDINE[v.livello] >= ORDINE.info)) programmaSalvataggio();
  }));
}

export function collegaSegreti(noti: () => string[]): void {
  segretiNoti = noti;
}

/** Testo di «Copia dettagli» (Impostazioni → Diagnostica), già ripulito. */
export function testoDiagnostica(amb: { ua: string; standalone: boolean; modalita: string }): string {
  const righe = [
    'IronHorse ' + (versione || '(versione sconosciuta)'),
    'Browser: ' + amb.ua,
    'Installata: ' + (amb.standalone ? 'sì' : 'no'),
    'Modalità dati: ' + amb.modalita,
    'Voci: ' + String(anello.length),
  ];
  for (const v of anello) {
    righe.push('');
    righe.push(new Date(v.il).toISOString() + ' ' + v.livello + ' ' + v.dove + ' · ' + v.nome + ': ' + v.messaggio
      + (v.conteggio > 1 ? ' (×' + String(v.conteggio) + ')' : '') + ' [' + v.versione + ']');
    if (v.extra) righe.push('  ' + Object.entries(v.extra).map(([k, x]) => k + '=' + String(x)).join(' '));
    if (v.pila) righe.push(v.pila);
  }
  return ripulisci(righe.join('\n'));
}

/** Per i soli casi in cui ignorare è corretto: l'errore resta comunque in diagnostica. */
export function tenta<T>(dove: string, fn: () => T, livello: LivelloDiagnostica = 'debug'): T | undefined {
  try {
    return fn();
  } catch (e) {
    annota(livello, dove, e);
    return undefined;
  }
}

export function tentaAsync<T>(dove: string, p: Promise<T>, livello: LivelloDiagnostica = 'debug'): Promise<T | undefined> {
  return p.then((v) => v, (e: unknown) => {
    annota(livello, dove, e);
    return undefined;
  });
}

/** Solo test: svuota l'anello (e annulla un salvataggio in attesa). */
export function azzeraDiagnostica(): void {
  anello = [];
  annullaRinvio();
}
