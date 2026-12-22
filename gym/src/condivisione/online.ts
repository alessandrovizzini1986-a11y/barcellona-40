/* Aggiornamento automatico dello storico di Stefano (richiesta del 22/12: «con l'app per i backup come faccio?», per la
   seduta del 28). L'archivio cifrato va in un repository dedicato di Alessandro, con le API di GitHub:
   - in lettura (vista trainer, ripristino) è pubblico, senza permessi: chi non ha la chiave vede solo byte cifrati;
   - in scrittura serve un permesso «fine-grained» limitato a QUEL repository, incollato una volta nella sezione Dati e
     tenuto con gli altri segreti (IndexedDB, mai in backup, stato, mirror o diagnostica).
   Un solo file, sempre lo stesso. Puro a parte la rete, iniettata. */
import type { DepositoSegreti, EpochMs, Stato } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import { costruisciArchivioPubblico } from '../persistenza/esporta.ts';
import { preparaPubblicazione } from './pubblica.ts';

const { proprietario, repo, file } = COSTANTI.online;
const API = 'https://api.github.com/repos/' + proprietario + '/' + repo;
export const URL_ONLINE = API + '/contents/' + file;

/** Pagine di GitHub coi campi già compilati: creare lo spazio e il permesso (Contents in scrittura, un anno). */
export const URL_CREA_SPAZIO = 'https://github.com/new?' + new URLSearchParams({
  owner: proprietario, name: repo, visibility: 'public', description: 'Storico cifrato di IronHorse',
}).toString();
export const URL_CREA_PERMESSO = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'IronHorse', description: 'Aggiorna lo storico per Stefano', target_name: proprietario, expires_in: '365', contents: 'write',
}).toString();
export const NOME_SPAZIO = repo;

/** Solo i permessi «fine-grained» (limitabili a un repository): i vecchi ghp_ aprono tutto l'account e si rifiutano. */
export function valutaPermesso(t: string): 'ok' | 'troppo-ampio' | 'non-valido' {
  if (/^gh[pousr]_/.test(t)) return 'troppo-ampio';
  return /^github_pat_[A-Za-z0-9_]{20,}$/.test(t) ? 'ok' : 'non-valido';
}

/** permesso = scaduto o revocato; spazio = il repository manca o il permesso non ci può scrivere. */
export type EsitoInvio = { ok: true } | { ok: false; motivo: 'offline' | 'permesso' | 'spazio' | 'http'; status: number };

const ATTESA_MS = 20_000;
const scadenza = (ms: number): { signal?: AbortSignal } => (typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(ms) } : {});

function base64(testo: string): string {
  let s = '';
  for (const b of new TextEncoder().encode(testo)) s += String.fromCharCode(b);
  return btoa(s);
}

/** Sostituisce il file con `busta` (JSON della busta cifrata). Se nel frattempo è cambiato (409, 422) rilegge e riprova. */
export async function inviaOnline(f: typeof fetch, permesso: string, busta: string): Promise<EsitoInvio> {
  const intestazioni = { Authorization: 'Bearer ' + permesso, Accept: 'application/vnd.github+json' };
  const contenuto = base64(busta);
  try {
    for (let giro = 0; ; giro++) {
      const r = await f(URL_ONLINE, { headers: intestazioni, cache: 'no-store', ...scadenza(ATTESA_MS) });
      if (r.status === 401) return { ok: false, motivo: 'permesso', status: 401 };
      if (!r.ok && r.status !== 404) return { ok: false, motivo: r.status === 403 ? 'spazio' : 'http', status: r.status };
      const sha = r.ok ? (await r.json() as { sha?: unknown }).sha : undefined;
      const w = await f(URL_ONLINE, {
        method: 'PUT', headers: { ...intestazioni, 'Content-Type': 'application/json' }, cache: 'no-store', ...scadenza(ATTESA_MS),
        body: JSON.stringify({ message: 'Storico aggiornato', content: contenuto, ...(typeof sha === 'string' ? { sha } : {}) }),
      });
      if (w.ok) return { ok: true };
      if ((w.status === 409 || w.status === 422) && giro === 0) continue;
      return { ok: false, motivo: w.status === 401 ? 'permesso' : w.status === 403 || w.status === 404 ? 'spazio' : 'http', status: w.status };
    }
  } catch (e) {
    annota('info', 'online', e);
    return { ok: false, motivo: 'offline', status: 0 };
  }
}

/** Impronta di ciò che si pubblica, senza la data di preparazione: uguale = niente di nuovo da inviare. */
export function improntaDi(archivio: object): string {
  const t = JSON.stringify(archivio, (k, v: unknown) => (k === 'aggiornato' ? undefined : v));
  let h = 0x811c9dc5, g = 0;
  for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0; g = (Math.imul(g, 31) + t.charCodeAt(i)) >>> 0; }
  return h.toString(36) + '-' + g.toString(36) + '-' + String(t.length);
}

/* ───────── il motore: quando inviare ───────── */

export type EsitoSincronia =
  | { tipo: 'inviato'; sedute: number } | { tipo: 'uguale' } | { tipo: 'spento' } | { tipo: 'vuoto' }
  /** Meno sedute dell'ultima volta (storico azzerato, telefono nuovo): da solo non sovrascrive ciò che vede Stefano. */
  | { tipo: 'calo'; prima: number; ora: number }
  | { tipo: 'errore'; motivo: 'offline' | 'permesso' | 'spazio' | 'http' | 'cifratura'; status: number };

export interface Sincronia {
  /** Invia se c'è qualcosa di nuovo. forza: anche con meno sedute di prima (scelta esplicita di chi usa l'app). */
  ora(forza?: boolean): Promise<EsitoSincronia>;
  /** Come ora(), fra poco e una volta sola anche se chiamata più volte; gli errori restano in ultimo(). */
  pianifica(): void;
  ultimo(): EsitoSincronia | null;
}

const RITARDO_MS = 2500;

export function creaSincronia(d: {
  fetch: typeof fetch; segreti: DepositoSegreti; stato: () => Readonly<Stato>; adesso: () => EpochMs; flush: () => Promise<void>;
  online: () => boolean; dopo?: (e: EsitoSincronia) => void;
  timer?: { metti(f: () => void, ms: number): unknown; togli(t: unknown): void };
}): Sincronia {
  const timer = d.timer ?? { metti: (f, ms) => globalThis.setTimeout(f, ms), togli: (t) => { globalThis.clearTimeout(t as number); } };
  let inCorso: Promise<EsitoSincronia> | null = null, ultimo: EsitoSincronia | null = null, attesa: unknown = null, ancora = false;

  async function giro(forza: boolean): Promise<EsitoSincronia> {
    const sg = await d.segreti.leggi();
    if (!sg.permessoOnline || !sg.chiaveTrainer) return { tipo: 'spento' };
    await d.flush();
    const adesso = d.adesso(), archivio = costruisciArchivioPubblico(d.stato(), adesso);
    if ('vuoto' in archivio) return { tipo: 'vuoto' };
    const n = archivio.sessioni.length, impronta = improntaDi(archivio) + '|' + String(n);
    if (impronta === sg.improntaOnline) return { tipo: 'uguale' };
    const prima = Number(sg.improntaOnline?.split('|')[1] ?? 0);
    if (!forza && n < prima) return { tipo: 'calo', prima, ora: n };
    if (!d.online()) return { tipo: 'errore', motivo: 'offline', status: 0 };
    let busta: string;
    try {
      const p = await preparaPubblicazione(d.stato(), sg.chiaveTrainer, adesso);
      if ('vuoto' in p) return { tipo: 'vuoto' };
      busta = JSON.stringify(p.busta);
    } catch (e) {
      annota('errore', 'online', e);
      return { tipo: 'errore', motivo: 'cifratura', status: 0 };
    }
    const r = await inviaOnline(d.fetch, sg.permessoOnline, busta);
    if (!r.ok) {
      annota('avviso', 'online', 'invio non riuscito: ' + r.motivo, { status: r.status });
      return { tipo: 'errore', motivo: r.motivo, status: r.status };
    }
    await d.segreti.scrivi({ improntaOnline: impronta, inviatoIl: adesso }).catch((e: unknown) => { annota('avviso', 'online', e); });
    return { tipo: 'inviato', sedute: n };
  }

  const ora = (forza = false): Promise<EsitoSincronia> => {
    if (inCorso) { ancora = true; return inCorso; }                  // un invio alla volta; il prossimo riparte in coda
    const p = giro(forza).catch((e: unknown): EsitoSincronia => { annota('errore', 'online', e); return { tipo: 'errore', motivo: 'http', status: 0 }; })
      .then((e) => {
        if (e.tipo !== 'uguale' || ultimo === null) ultimo = e;
        inCorso = null;
        if (ancora) { ancora = false; api.pianifica(); }
        return e;
      });
    inCorso = p;
    return p;
  };
  const api: Sincronia = {
    ora,
    pianifica() {
      if (attesa !== null) timer.togli(attesa);
      attesa = timer.metti(() => { attesa = null; void ora().then((e) => { d.dopo?.(e); }); }, RITARDO_MS);
    },
    ultimo: () => ultimo,
  };
  return api;
}
