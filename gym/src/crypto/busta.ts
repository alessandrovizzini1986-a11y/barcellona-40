/* Busta cifrata v1 (bp-5 §4.2–§4.4, contratto §3.8): PBKDF2-HMAC-SHA-256 → AES-256-GCM, IV 96 bit, tag 128 bit in coda
   a `dati`, intestazione autenticata come AAD, binari in base64url senza padding, passphrase normalizzata NFC.
   Solo WebCrypto (browser e Node ≥ 22 hanno globalThis.crypto.subtle): lo stesso file gira in Vite, Vitest e negli
   script. Importa solo da crypto/ e, come tipi, da types.ts. */
import type { BustaCifrataV1, CodiceErroreCifratura, ContenutoBusta } from '../types.ts';
import { aBase64url, daBase64url } from './base64url.ts';
import { messaggioCifratura } from './messaggi.ts';

export const FORMATO_BUSTA = 'ironhorse-cifrato';
export const ITERAZIONI_PREDEFINITE = 600_000;
export const ITERAZIONI_MIN = 100_000;
export const ITERAZIONI_MAX = 5_000_000;
/** Caratteri base64url di `dati`: ≈ 10 MB, lo stesso limite dei file di bp-1 §13.2. */
export const DATI_MAX = 14_000_000;
const BYTE_SALE = 16;
const BYTE_IV = 12;
const BIT_TAG = 128;
/** 16 byte di tag in base64url: il minimo di `dati` (testo vuoto). */
const DATI_MIN = 22;

/** Il messaggio è il testo per l'utente (bp-5 §4.5, contesto app-backup) con il dettaglio tecnico fra parentesi. */
export class ErroreCifratura extends Error {
  readonly codice: CodiceErroreCifratura;
  constructor(codice: CodiceErroreCifratura, messaggio: string) {
    super(messaggio);
    this.name = 'ErroreCifratura';
    this.codice = codice;
  }
}

const errore = (codice: CodiceErroreCifratura, dettaglio?: string): ErroreCifratura =>
  new ErroreCifratura(codice, messaggioCifratura(codice, 'app-backup') + (dettaglio ? ' (' + dettaglio + ')' : ''));

export type EsitoLetturaBusta = { ok: true; busta: BustaCifrataV1 } | { ok: false; errore: ErroreCifratura };

const eOggetto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const B64URL = /^[A-Za-z0-9_-]*$/;

/** Solo `formato === FORMATO_BUSTA`: il test veloce per riconosciFormato (bp-1). */
export function eBusta(x: unknown): boolean {
  return eOggetto(x) && x.formato === FORMATO_BUSTA;
}

const iterazioniValide = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= ITERAZIONI_MIN && n <= ITERAZIONI_MAX;

function lunghezzaBinaria(s: unknown, attesi: number): boolean {
  if (typeof s !== 'string' || !B64URL.test(s)) return false;
  try {
    return daBase64url(s).length === attesi;
  } catch {
    return false;                                  // RangeError: alfabeto, lunghezza o forma non canonica
  }
}

/** Validazione completa senza eccezioni (ordine di bp-5 §4.4); restituisce una copia con i soli campi noti. */
export function leggiBusta(x: unknown): EsitoLetturaBusta {
  const no = (c: CodiceErroreCifratura, d: string): EsitoLetturaBusta => ({ ok: false, errore: errore(c, d) });
  if (!eOggetto(x)) return no('busta-non-valida', 'non è un oggetto JSON');
  if (x.formato !== FORMATO_BUSTA) return no('busta-non-valida', 'non è un file cifrato di IronHorse');
  if (typeof x.v === 'number' && x.v > 1) return no('versione-futura', 'v=' + String(x.v));
  if (x.v !== 1) return no('busta-non-valida', 'versione non riconosciuta');
  if (x.contenuto !== 'backup' && x.contenuto !== 'archivio') return no('busta-non-valida', 'contenuto sconosciuto');
  const k = x.kdf;
  if (!eOggetto(k) || k.nome !== 'PBKDF2' || k.hash !== 'SHA-256') return no('busta-non-valida', 'derivazione della chiave non supportata');
  if (!iterazioniValide(k.iterazioni)) return no('parametri-fuori-limite', 'iterazioni fuori dai limiti');
  if (!lunghezzaBinaria(k.sale, BYTE_SALE)) return no('busta-non-valida', 'campo sale non valido');
  if (!lunghezzaBinaria(x.iv, BYTE_IV)) return no('busta-non-valida', 'campo iv non valido');
  const dati = x.dati;
  if (typeof dati !== 'string' || !B64URL.test(dati) || dati.length < DATI_MIN || dati.length % 4 === 1) {
    return no('busta-non-valida', 'dati cifrati mancanti o troncati');
  }
  if (dati.length > DATI_MAX) return no('parametri-fuori-limite', 'dati cifrati troppo grandi');
  return {
    ok: true,
    busta: {
      formato: FORMATO_BUSTA, v: 1, contenuto: x.contenuto,
      kdf: { nome: 'PBKDF2', hash: 'SHA-256', iterazioni: k.iterazioni, sale: k.sale as string },
      iv: x.iv as string, dati,
    },
  };
}

/** AAD: 'ironhorse-cifrato|1|<contenuto>|PBKDF2|SHA-256|<iterazioni>|<sale>', campo per campo (mai JSON.stringify). */
export function aadDi(b: Pick<BustaCifrataV1, 'v' | 'contenuto' | 'kdf'>): Uint8Array<ArrayBuffer> {
  const s = [FORMATO_BUSTA, String(b.v), b.contenuto, b.kdf.nome, b.kdf.hash, String(b.kdf.iterazioni), b.kdf.sale].join('|');
  return new TextEncoder().encode(s);
}

/** Il tipo DOM dichiara crypto sempre presente: fuori da https (o localhost) non c'è (R6). */
function sottile(): SubtleCrypto {
  const s = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (!s) throw errore('crypto-assente');
  return s;
}

async function derivaChiave(passphrase: string, sale: Uint8Array<ArrayBuffer>, iterazioni: number, usi: KeyUsage[]): Promise<CryptoKey> {
  const s = sottile();
  const base = await s.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: iterazioni },
    base, { name: 'AES-GCM', length: 256 }, false, usi);
}

export interface OpzioniCifra {
  /** Solo test ed E2E: 100_000 per velocità. */
  iterazioni?: number;
  /** Solo test: vettori deterministici. */
  casuale?: (n: number) => Uint8Array<ArrayBuffer>;
}

/** Chiamata solo dopo sottile(): crypto esiste. */
const casualeVero = (n: number): Uint8Array<ArrayBuffer> => globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));

export async function cifra(testo: string, passphrase: string, contenuto: ContenutoBusta, opz: OpzioniCifra = {}): Promise<BustaCifrataV1> {
  if (passphrase === '') throw errore('passphrase-vuota');
  const iterazioni = opz.iterazioni ?? ITERAZIONI_PREDEFINITE;
  if (!iterazioniValide(iterazioni)) throw errore('parametri-fuori-limite', 'iterazioni fuori dai limiti');
  const s = sottile();
  const casuale = opz.casuale ?? casualeVero;
  const sale = casuale(BYTE_SALE);
  const iv = casuale(BYTE_IV);
  const intest = { v: 1 as const, contenuto, kdf: { nome: 'PBKDF2' as const, hash: 'SHA-256' as const, iterazioni, sale: aBase64url(sale) } };
  const chiave = await derivaChiave(passphrase, sale, iterazioni, ['encrypt']);
  const cifrato = await s.encrypt({ name: 'AES-GCM', iv, tagLength: BIT_TAG, additionalData: aadDi(intest) },
    chiave, new TextEncoder().encode(testo));
  return { formato: FORMATO_BUSTA, ...intest, iv: aBase64url(iv), dati: aBase64url(new Uint8Array(cifrato)) };
}

/** Rivalida la busta (anche se arriva già letta): un oggetto alterato non fa lavorare PBKDF2 per minuti. */
export async function decifra(busta: BustaCifrataV1, passphrase: string): Promise<string> {
  const l = leggiBusta(busta);
  if (!l.ok) throw l.errore;
  if (passphrase === '') throw errore('passphrase-vuota');
  const b = l.busta;
  // leggiBusta controlla di `dati` alfabeto e lunghezza, non la forma canonica: un base64url rotto è un file danneggiato
  // (bp-5 §4.2), non una passphrase errata, e si scopre prima di far lavorare PBKDF2
  let cifrato: Uint8Array<ArrayBuffer>;
  try {
    cifrato = daBase64url(b.dati);
  } catch (e) {
    throw errore('busta-non-valida', 'dati cifrati non validi (' + (e instanceof Error ? e.name : 'base64url') + ')');
  }
  const chiave = await derivaChiave(passphrase, daBase64url(b.kdf.sale), b.kdf.iterazioni, ['decrypt']);
  let chiaro: ArrayBuffer;
  try {
    chiaro = await sottile().decrypt({ name: 'AES-GCM', iv: daBase64url(b.iv), tagLength: BIT_TAG, additionalData: aadDi(b) },
      chiave, cifrato);
  } catch (e) {
    // OperationError: AES-GCM non distingue la chiave sbagliata dal file alterato (NIST SP 800-132 §5.4)
    throw errore('passphrase-errata', e instanceof Error ? e.name : 'decrypt');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(chiaro);
  } catch (e) {
    throw errore('testo-non-utf8', e instanceof Error ? e.name : 'utf-8');
  }
}

/** cifra + leggiBusta del JSON di andata e ritorno + decifra e confronto: mai consegnare un file che non si riapre. */
export async function cifraVerificata(testo: string, passphrase: string, contenuto: ContenutoBusta, opz: OpzioniCifra = {}): Promise<BustaCifrataV1> {
  const busta = await cifra(testo, passphrase, contenuto, opz);
  const l = leggiBusta(JSON.parse(JSON.stringify(busta)) as unknown);
  if (!l.ok) throw l.errore;
  if (await decifra(l.busta, passphrase) !== testo) throw errore('busta-non-valida', 'verifica di ritorno fallita');
  return busta;
}
