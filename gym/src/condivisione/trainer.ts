/* Vista trainer (bp-5 §6.3, INV-008, INV-010, INV-188, INV-192): chiave dal frammento #k=, storico.enc.json dalla rete,
   decifratura e migrazione con la pipeline unica di import (bp-1 §15), motivi d'errore distinti. Nessun IndexedDB,
   nessun localStorage: mai dati locali, nemmeno in errore. C-44 (D-48): l'URL chiesto porta ?t=<adesso> con cache
   no-store, così il SW 1.0 ancora attivo e il vecchio SW di radice (C-24) vanno in rete; il SW 2.0 toglie la query.
   condivisione/ non importa ui/testi.ts (§3.0): i testi non crittografici sono quelli di ui/testi.ts (trainer.*,
   ripristino.offline), ripetuti qui alla lettera; quelli di cifratura vengono da crypto/messaggi.ts (C-39). */
import type { CatalogoMinimo, EpochMs, ModoApp, Stato } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { eBusta } from '../crypto/busta.ts';
import { chiaveDaFrammento } from '../crypto/chiave.ts';
import { messaggioCifratura } from '../crypto/messaggi.ts';
import { annota } from '../errori/diagnostica.ts';
import { preparaImport } from '../persistenza/importa.ts';
import { decifraPerImport } from './backup.ts';
import { URL_ONLINE } from './online.ts';

/** INV-010: ?trainer (anche vuoto) → trainer; ?trainer=report, senza badare alle maiuscole → Report, sennò Storico. */
export function modoDaUrl(loc: { search: string; hash: string }): { modo: ModoApp; vista: 'storico' | 'report' } {
  const q = new URLSearchParams(loc.search);
  return {
    modo: q.has('trainer') ? 'trainer' : 'proprietario',
    vista: (q.get('trainer') ?? '').toLowerCase() === 'report' ? 'report' : 'storico',
  };
}

export type MotivoTrainer = 'chiave-mancante' | 'chiave-errata' | 'non-pubblicato' | 'offline' | 'http'
  | 'danneggiato' | 'versione-futura' | 'crypto-assente' | 'contenuto-sbagliato';
export type EsitoTrainer =
  | { tipo: 'ok'; stato: Stato; aggiornato: string | null; daCache: boolean; msDecifra: number }
  | { tipo: 'errore'; motivo: MotivoTrainer; titolo: string; testo: string };

/** Intestazione messa dal SW 2.0 sulle risposte dei dati ('rete' | 'cache', sw/logica.ts INTESTAZIONE_ORIGINE). */
const ORIGINE = 'X-IH-Origine';

/** Testi per chi guarda (vista trainer) e per il proprietario (ripristino dal sito): non crittografici. */
export const TESTI_RETE = {
  nonPubblicato: 'Nessuno storico pubblicato per ora.',
  offlineTrainer: 'Sei offline e non ho una copia dello storico: riprova con la rete.',
  offlineApp: 'Non riesco a leggere lo storico dal sito: sei online?',
  http: (status: number): string => 'Il sito ha risposto ' + String(status) + ': riprova tra poco.',
  contenutoSbagliato: 'Sul sito c\'è un file che non è per il trainer: avvisa Alessandro.',
} as const;

export type EsitoScarico =
  | { ok: true; url: string; testo: string; daCache: boolean }
  | { ok: false; motivo: 'non-pubblicato' | 'offline' | 'http' | 'danneggiato'; status: number };

/** storico.enc.json?t=<adesso> no-store (C-44). TypeError di rete, 503 «offline» del SW senza copia → offline; 404 →
 *  non pubblicato; altro !ok → http; più di 10 MB o JSON che non è una busta → danneggiato. Condivisa col ripristino. */
export function scaricaArchivio(f: typeof fetch, base: URL, adesso: EpochMs): Promise<EsitoScarico> {
  return scarica(f, new URL('storico.enc.json?t=' + String(adesso), base).href, { cache: 'no-store' });
}

/** Lo stesso file dal repository dei dati (condivisione/online.ts, 22/12): pubblico in lettura, nessun permesso. */
export function scaricaOnline(f: typeof fetch): Promise<EsitoScarico> {
  return scarica(f, URL_ONLINE, {
    cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' },
    ...(typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(COSTANTI.online.attesaLetturaMs) } : {}),
  });
}

async function scarica(f: typeof fetch, url: string, init: RequestInit): Promise<EsitoScarico> {
  let r: Response;
  try {
    r = await f(url, init);
  } catch (e) {
    annota('info', 'archivio', e);
    return { ok: false, motivo: 'offline', status: 0 };
  }
  if (r.status === 404) return { ok: false, motivo: 'non-pubblicato', status: 404 };
  let testo: string;
  try {
    const lunghezza = Number(r.headers.get('content-length') ?? '0');
    if (lunghezza > COSTANTI.limiteFileByte) return { ok: false, motivo: 'danneggiato', status: r.status };
    testo = await r.text();
  } catch (e) {
    annota('info', 'archivio', e);
    return { ok: false, motivo: 'offline', status: 0 };
  }
  if (!r.ok) {
    // il SW 2.0 risponde 503 {"errore":"offline"} quando è senza rete e senza copia (sw/logica.ts dati())
    if (r.status === 503 && /"errore"\s*:\s*"offline"/.test(testo)) return { ok: false, motivo: 'offline', status: 503 };
    return { ok: false, motivo: 'http', status: r.status };
  }
  if (testo.length > COSTANTI.limiteFileByte) return { ok: false, motivo: 'danneggiato', status: r.status };
  let x: unknown;
  try {
    x = JSON.parse(testo) as unknown;
  } catch (e) {
    annota('avviso', 'archivio', e);
    return { ok: false, motivo: 'danneggiato', status: r.status };
  }
  if (!eBusta(x)) return { ok: false, motivo: 'danneggiato', status: r.status };
  return { ok: true, url, testo, daCache: r.headers.get(ORIGINE) === 'cache' };
}

const TITOLI: Readonly<Record<MotivoTrainer, string>> = {
  'chiave-mancante': 'Manca la chiave',
  'chiave-errata': 'Chiave non valida',
  'non-pubblicato': 'Niente di pubblicato',
  offline: 'Sei offline',
  http: 'Sito non raggiungibile',
  danneggiato: 'Storico danneggiato',
  'versione-futura': 'Versione più nuova',
  'crypto-assente': 'Decifratura non disponibile',
  'contenuto-sbagliato': 'File sbagliato',
};

function testoTrainer(motivo: MotivoTrainer, status: number): string {
  switch (motivo) {
    case 'chiave-mancante': return 'Apri il link completo che ti ha mandato Alessandro (quello che finisce con #k=…).';
    case 'chiave-errata': return messaggioCifratura('passphrase-errata', 'trainer');
    case 'non-pubblicato': return TESTI_RETE.nonPubblicato;
    case 'offline': return TESTI_RETE.offlineTrainer;
    case 'http': return TESTI_RETE.http(status);
    case 'danneggiato': return messaggioCifratura('busta-non-valida', 'trainer');
    case 'versione-futura': return messaggioCifratura('versione-futura', 'trainer');
    case 'crypto-assente': return messaggioCifratura('crypto-assente', 'trainer');
    case 'contenuto-sbagliato': return TESTI_RETE.contenutoSbagliato;
  }
}

const errore = (motivo: MotivoTrainer, status = 0, testo = testoTrainer(motivo, status)): EsitoTrainer =>
  ({ tipo: 'errore', motivo, titolo: TITOLI[motivo], testo });

const ora = (): number => globalThis.performance.now();

/** Nessuna richiesta di rete senza chiave (copre anche il vecchio link 1.0). msDecifra va in diagnostica (M-PQ-01). */
export async function caricaVistaTrainer(d: { fetch: typeof fetch; hash: string; base: URL; cat: CatalogoMinimo; adesso: EpochMs;
  /** 22/12: legge anche il repository dei dati e tiene la versione più recente fra le due. */ online?: boolean }): Promise<EsitoTrainer> {
  const k = chiaveDaFrammento(d.hash);
  if (k === null) return errore('chiave-mancante');
  const apri = (p: Promise<EsitoScarico>): Promise<EsitoTrainer> => p.then((s) => valuta(s, k, d));
  if (!d.online) return apri(scaricaArchivio(d.fetch, d.base, d.adesso));
  const [sito, spazio] = await Promise.all([apri(scaricaArchivio(d.fetch, d.base, d.adesso)), apri(scaricaOnline(d.fetch))]);
  if (spazio.tipo !== 'ok') return sito;
  return sito.tipo !== 'ok' || (spazio.aggiornato ?? '') >= (sito.aggiornato ?? '') ? spazio : sito;
}

async function valuta(s: EsitoScarico, k: string, d: { cat: CatalogoMinimo; adesso: EpochMs }): Promise<EsitoTrainer> {
  if (!s.ok) return errore(s.motivo, s.status);
  const t0 = ora();
  const esito = await preparaImport({ tipo: 'sito', url: s.url, testo: s.testo },
    { cat: d.cat, adesso: d.adesso, passphrase: k, decifra: decifraPerImport });
  const msDecifra = Math.round(ora() - t0);
  switch (esito.esito) {
    case 'serve-passphrase':
      return errore('chiave-errata');
    case 'rifiutato':
      annota('avviso', 'trainer', esito.titolo + ': ' + esito.righe.join(' '));
      // MotivoTrainer non ha un valore per i parametri anomali: motivo 'danneggiato', testo della riga di bp-5 §4.5
      if (esito.codice === 'parametri') return errore('danneggiato', 0, messaggioCifratura('parametri-fuori-limite', 'trainer'));
      return errore(esito.codice === 'futuro' ? 'versione-futura' : esito.codice === 'crypto-assente' ? 'crypto-assente' : 'danneggiato');
    case 'pronto': {
      const p = esito.preparato;
      if (p.contenuto !== 'archivio') return errore('contenuto-sbagliato');
      annota('info', 'crypto', 'decifra: ' + String(msDecifra) + ' ms', { ms: msDecifra, daCache: s.daCache });
      return { tipo: 'ok', stato: p.stato, aggiornato: p.aggiornato, daCache: s.daCache, msDecifra };
    }
  }
}
