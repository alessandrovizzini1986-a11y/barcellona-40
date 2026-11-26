/* Estrazione dei dati del trainer dalla 1.0 congelata (bp-4 §3.2, contratto §3.2, C-01, C-12).
   Valuta i LETTERALI originali S1, S2, FIG, GUIDA di tests/oracolo-v1/index.html (solo moduli node:, nessun JSON
   importato) e scrive src/data/scheda-1.json, scheda-2.json, figure.json, guida.json più
   tests/oracolo-v1/estrazione-v1.json (provenienza).
   Uso: node gym/scripts/estrai-dati-v1.ts [--controlla]
     --controlla non scrive nulla ed esce con 1 solo se scheda-1.json o scheda-2.json differiscono dall'estrazione o se
     una chiave 1.0 di figure.json/guida.json manca o ha un valore diverso. Chiavi nuove e scheda-<id>.json con id >= 3
     sono ammesse: le controlla validaCatalogo nei test. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

/** sha256 di public/gym/index.html al commit 8bb76de (contratto, intestazione). */
export const SHA256_V1 = '29728c0677168dee2eff5bceb013869f7d2a340d29805b363d412bf0be9cf85e';
export const NOMI = ['S1', 'S2', 'FIG', 'GUIDA'] as const;
export type NomeLetterale = (typeof NOMI)[number];
export const FILE_DATI: Readonly<Record<NomeLetterale, string>> = {
  S1: 'scheda-1.json', S2: 'scheda-2.json', FIG: 'figure.json', GUIDA: 'guida.json',
};

/** Cartella gym/ (lo script sta in gym/scripts/). */
const GYM = fileURLToPath(new URL('..', import.meta.url));
export const PERCORSI = {
  sorgente: join(GYM, 'tests', 'oracolo-v1', 'index.html'),
  provenienza: join(GYM, 'tests', 'oracolo-v1', 'estrazione-v1.json'),
  dati: join(GYM, 'src', 'data'),
} as const;

export function sha256(dati: string | Uint8Array): string {
  return createHash('sha256').update(dati).digest('hex');
}

/** Trova il letterale che segue `\nconst NOME=` (una sola volta) e restituisce il sorgente e le righe (1-based). */
export function trovaLetterale(testo: string, nome: string): { src: string; riga: number; rigaFine: number } {
  const marca = '\nconst ' + nome + '=';
  const i0 = testo.indexOf(marca);
  if (i0 < 0) throw new Error('Dichiarazione assente: ' + nome);
  if (testo.indexOf(marca, i0 + 1) >= 0) throw new Error('Dichiarazione non unica: ' + nome);
  const inizio = i0 + marca.length;
  const apre = '{[(', chiude = '}])';
  if (!apre.includes(testo.charAt(inizio))) throw new Error('Non è un letterale: ' + nome);
  let prof = 0;
  let stringa = '';
  let i = inizio;
  let chiuso = false;
  for (; i < testo.length; i++) {
    const c = testo.charAt(i), d = testo.charAt(i + 1);
    if (stringa) {
      if (c === '\\') { i++; continue; }
      if (c === '\n') throw new Error('Stringa non chiusa in ' + nome);
      if (c === stringa) stringa = '';
      continue;
    }
    if (c === '/' && d === '/') {
      const a = testo.indexOf('\n', i);
      i = a < 0 ? testo.length : a;
      continue;
    }
    if (c === '/' && d === '*') {
      const a = testo.indexOf('*/', i + 2);
      if (a < 0) throw new Error('Commento non chiuso in ' + nome);
      i = a + 1;
      continue;
    }
    if (c === '`') throw new Error('Template literal non ammesso in ' + nome);
    if (c === '"' || c === "'") { stringa = c; continue; }
    if (apre.includes(c)) prof++;
    else if (chiude.includes(c)) {
      prof--;
      if (prof === 0) { i++; chiuso = true; break; }
    }
  }
  if (!chiuso) throw new Error('Letterale non chiuso: ' + nome);
  if (testo.charAt(i) !== ';') throw new Error('Atteso ; dopo ' + nome + ', trovato ' + JSON.stringify(testo.charAt(i)));
  return {
    src: testo.slice(inizio, i),
    riga: testo.slice(0, i0 + 1).split('\n').length,
    rigaFine: testo.slice(0, i).split('\n').length,
  };
}

/** Valuta in un contesto senza globali (niente funzioni, niente require). Non è una sandbox: l'ingresso ha hash fisso. */
export function valutaLetterale(src: string): unknown {
  return runInNewContext('(' + src + ')', Object.create(null) as object, { timeout: 1000 });
}

/** Rifiuta ciò che JSON non rappresenta fedelmente. Funziona anche su oggetti di un altro realm (node:vm). */
export function soloJson(v: unknown, percorso: string): void {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || Object.is(v, -0)) throw new Error('Numero non JSON in ' + percorso);
    return;
  }
  if (Array.isArray(v)) {
    for (let k = 0; k < v.length; k++) {
      if (!(k in v)) throw new Error('Buco in ' + percorso + '[' + k + ']');
      const x: unknown = v[k];
      if (x === undefined) throw new Error('undefined in ' + percorso + '[' + k + ']');
      soloJson(x, percorso + '[' + k + ']');
    }
    return;
  }
  if (typeof v === 'object') {
    const proto: unknown = Object.getPrototypeOf(v);
    const semplice = Object.prototype.toString.call(v) === '[object Object]'
      && (proto === null || Object.getPrototypeOf(proto) === null);
    if (!semplice) throw new Error('Oggetto non JSON in ' + percorso);
    for (const [k, x] of Object.entries(v)) {
      if (x === undefined) throw new Error('undefined in ' + percorso + '.' + k);
      soloJson(x, percorso + '.' + k);
    }
    return;
  }
  throw new Error('Tipo non JSON in ' + percorso + ': ' + typeof v);
}

/** JSON leggibile e deterministico: oggetti indentati di 2, array di primitivi (o di array di primitivi) su una riga. */
export function formatta(v: unknown, rientro = ''): string {
  const primitivo = (x: unknown): boolean => x === null || typeof x !== 'object';
  const inRiga = (x: unknown): string =>
    Array.isArray(x) ? '[' + x.map((y) => JSON.stringify(y)).join(', ') + ']' : JSON.stringify(x);
  if (primitivo(v)) return JSON.stringify(v);
  const dentro = rientro + '  ';
  if (Array.isArray(v)) {
    const a: readonly unknown[] = v;
    if (!a.length) return '[]';
    if (a.every(primitivo) || a.every((x) => Array.isArray(x) && (x as unknown[]).every(primitivo))) {
      return '[' + a.map(inRiga).join(', ') + ']';
    }
    return '[\n' + a.map((x) => dentro + formatta(x, dentro)).join(',\n') + '\n' + rientro + ']';
  }
  const o = v as Record<string, unknown>;
  const chiavi = Object.keys(o);
  if (!chiavi.length) return '{}';
  return '{\n' + chiavi.map((c) => dentro + JSON.stringify(c) + ': ' + formatta(o[c], dentro)).join(',\n')
    + '\n' + rientro + '}';
}

/** Testo del file: formattato + a capo finale, con la garanzia di andata e ritorno. */
export function testoFile(v: unknown): string {
  const t = formatta(v) + '\n';
  if (JSON.stringify(JSON.parse(t)) !== JSON.stringify(v)) throw new Error('Formattazione infedele');
  return t;
}

export interface Estratto { json: string; riga: number; rigaFine: number }
export type Estrazione = Readonly<Record<NomeLetterale, Estratto>>;

/** Estrae i quattro letterali dalla 1.0 congelata; si ferma se la sorgente non ha lo sha256 atteso. */
export function estrai(sorgente: Uint8Array): Estrazione {
  const sha = sha256(sorgente);
  if (sha !== SHA256_V1) throw new Error('Sorgente diversa dalla 1.0 congelata: ' + sha);
  const testo = new TextDecoder('utf-8', { fatal: true }).decode(sorgente);
  const out: Partial<Record<NomeLetterale, Estratto>> = {};
  for (const nome of NOMI) {
    const l = trovaLetterale(testo, nome);
    const v = valutaLetterale(l.src);
    soloJson(v, nome);
    const json = JSON.stringify(v);
    if (JSON.stringify(JSON.parse(json)) !== json) throw new Error('Andata e ritorno JSON diversi: ' + nome);
    out[nome] = { json, riga: l.riga, rigaFine: l.rigaFine };
  }
  return out as Estrazione;
}

/** Contenuto di estrazione-v1.json. */
export function provenienza(e: Estrazione): unknown {
  const letterali: Record<string, unknown> = {};
  for (const nome of NOMI) letterali[nome] = { righe: [e[nome].riga, e[nome].rigaFine], sha256Compatto: sha256(e[nome].json) };
  return { sorgente: 'public/gym/index.html', commit: '8bb76de', sha256: SHA256_V1, letterali };
}

function oggetto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Regola di --controlla (C-12): S1 e S2 identiche; per FIG e GUIDA ogni chiave della 1.0 presente con lo stesso valore
 * (sovrainsieme). `presenti[nome]` = contenuto letto dal file, undefined se il file manca. Restituisce i problemi.
 */
export function differenze(e: Estrazione, presenti: Readonly<Record<NomeLetterale, unknown>>): string[] {
  const problemi: string[] = [];
  for (const nome of ['S1', 'S2'] as const) {
    if (JSON.stringify(presenti[nome]) !== e[nome].json) problemi.push(FILE_DATI[nome] + ' manca o differisce dalla 1.0');
  }
  for (const nome of ['FIG', 'GUIDA'] as const) {
    const p = presenti[nome];
    if (!oggetto(p)) { problemi.push(FILE_DATI[nome] + ' manca o non è un oggetto'); continue; }
    const v1 = JSON.parse(e[nome].json) as Record<string, unknown>;
    for (const [k, x] of Object.entries(v1)) {
      if (!Object.hasOwn(p, k)) problemi.push(FILE_DATI[nome] + ': manca la chiave della 1.0 «' + k + '»');
      else if (JSON.stringify(p[k]) !== JSON.stringify(x)) problemi.push(FILE_DATI[nome] + ': la chiave della 1.0 «' + k + '» è cambiata');
    }
  }
  return problemi;
}

function leggiJson(percorso: string): unknown {
  if (!existsSync(percorso)) return undefined;
  return JSON.parse(readFileSync(percorso, 'utf8'));
}

function leggiPresenti(cartella: string): Record<NomeLetterale, unknown> {
  const out: Partial<Record<NomeLetterale, unknown>> = {};
  for (const nome of NOMI) out[nome] = leggiJson(join(cartella, FILE_DATI[nome]));
  return out as Record<NomeLetterale, unknown>;
}

/** Ciò che la scrittura mette nei file: S1/S2 dall'estrazione; FIG/GUIDA dall'estrazione (chiavi 1.0 per prime, con i
 *  valori 1.0) più le chiavi nuove già presenti, nel loro ordine (non si perdono, C-12). */
export function daScrivere(e: Estrazione, presenti: Readonly<Record<NomeLetterale, unknown>>): Record<NomeLetterale, unknown> {
  const out: Partial<Record<NomeLetterale, unknown>> = {};
  for (const nome of NOMI) {
    let v: unknown = JSON.parse(e[nome].json);
    const p = presenti[nome];
    if ((nome === 'FIG' || nome === 'GUIDA') && oggetto(p) && oggetto(v)) {
      const v1 = v;
      v = { ...v1, ...Object.fromEntries(Object.entries(p).filter(([k]) => !Object.hasOwn(v1, k))) };
    }
    out[nome] = v;
  }
  return out as Record<NomeLetterale, unknown>;
}

function scriviTutto(e: Estrazione): void {
  mkdirSync(PERCORSI.dati, { recursive: true });
  const v = daScrivere(e, leggiPresenti(PERCORSI.dati));
  for (const nome of NOMI) writeFileSync(join(PERCORSI.dati, FILE_DATI[nome]), testoFile(v[nome]));
  writeFileSync(PERCORSI.provenienza, testoFile(provenienza(e)));
}

export function principale(argomenti: readonly string[]): number {
  const e = estrai(readFileSync(PERCORSI.sorgente));
  if (argomenti.includes('--controlla')) {
    const problemi = differenze(e, leggiPresenti(PERCORSI.dati));
    for (const p of problemi) console.error('✗ ' + p);
    if (problemi.length) return 1;
    process.stdout.write('Dati del trainer coerenti con la 1.0 congelata (S1, S2, chiavi 1.0 di FIG e GUIDA).\n');
    return 0;
  }
  scriviTutto(e);
  process.stdout.write('Scritti ' + NOMI.map((n) => FILE_DATI[n]).join(', ') + ' ed estrazione-v1.json.\n');
  return 0;
}

const avviato = process.argv[1];
if (avviato !== undefined && import.meta.url === pathToFileURL(avviato).href) {
  process.exitCode = principale(process.argv.slice(2));
}
