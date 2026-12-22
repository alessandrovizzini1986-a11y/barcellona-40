/* Busta cifrata v1 costruita con node:crypto, indipendente da src/crypto/ (contratto §7.4, bp-5 §4.2, §9.6):
   PBKDF2-HMAC-SHA-256 → AES-256-GCM, IV 12 byte, tag 16 byte in coda ai dati, AAD = intestazione, base64url senza
   padding, passphrase NFC. Solo per i test: 100.000 iterazioni. */
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import type { BustaCifrataV1, ContenutoBusta } from '../../src/types.ts';

/** 22 caratteri [A-Za-z0-9], solo test. */
export const CHIAVE_PROVA = 'ProvaIronHorse2026xyzQ';
export const ITERAZIONI_PROVA = 100_000;
/** URL dell'archivio chiesto dalla pagina (con ?t=…) e dal SW (senza query), C-44. */
export const RE_ARCHIVIO = /\/storico\.enc\.json(\?[^/]*)?$/;

function aad(contenuto: ContenutoBusta, iterazioni: number, sale: string): Buffer {
  return Buffer.from(['ironhorse-cifrato', '1', contenuto, 'PBKDF2', 'SHA-256', String(iterazioni), sale].join('|'), 'utf8');
}

function chiaveAes(passphrase: string, sale: Buffer, iterazioni: number): Buffer {
  return pbkdf2Sync(Buffer.from(passphrase.normalize('NFC'), 'utf8'), sale, iterazioni, 32, 'sha256');
}

/** Cifra JSON.stringify(o) come farebbe l'app. */
export function bustaDiProva(o: unknown, chiave: string = CHIAVE_PROVA, contenuto: ContenutoBusta = 'archivio'): Promise<BustaCifrataV1> {
  const sale = randomBytes(16), iv = randomBytes(12);
  const saleTxt = sale.toString('base64url');
  const c = createCipheriv('aes-256-gcm', chiaveAes(chiave, sale, ITERAZIONI_PROVA), iv, { authTagLength: 16 });
  c.setAAD(aad(contenuto, ITERAZIONI_PROVA, saleTxt));
  const dati = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final(), c.getAuthTag()]);
  return Promise.resolve({
    formato: 'ironhorse-cifrato', v: 1, contenuto,
    kdf: { nome: 'PBKDF2', hash: 'SHA-256', iterazioni: ITERAZIONI_PROVA, sale: saleTxt },
    iv: iv.toString('base64url'), dati: dati.toString('base64url'),
  });
}

/** Decifra una busta (per esempio un file scaricato dall'app) e restituisce il testo in chiaro. Lancia se è sbagliata. */
export function apriBusta(b: BustaCifrataV1, chiave: string = CHIAVE_PROVA): string {
  const tutto = Buffer.from(b.dati, 'base64url');
  const d = createDecipheriv('aes-256-gcm', chiaveAes(chiave, Buffer.from(b.kdf.sale, 'base64url'), b.kdf.iterazioni),
    Buffer.from(b.iv, 'base64url'), { authTagLength: 16 });
  d.setAAD(aad(b.contenuto, b.kdf.iterazioni, b.kdf.sale));
  d.setAuthTag(tutto.subarray(tutto.length - 16));
  return Buffer.concat([d.update(tutto.subarray(0, tutto.length - 16)), d.final()]).toString('utf8');
}

/**
 * Intercetta SEMPRE storico.enc.json (C-11): una busta, una risposta vuota con lo stato dato (es. { status: 404 }) o
 * 'offline' (richiesta abortita). Una seconda chiamata sostituisce la prima. Mai il file su disco.
 */
/** Il repository dei dati (condivisione/online.ts): mai la rete vera nei test. */
export const RE_ONLINE = /^https:\/\/api\.github\.com\//;

export async function serviArchivio(ctx: BrowserContext, r: BustaCifrataV1 | { status: number } | 'offline'): Promise<void> {
  await ctx.unroute(RE_ARCHIVIO);
  await ctx.route(RE_ARCHIVIO, async (route) => {
    if (r === 'offline') await route.abort('internetdisconnected');
    else if ('status' in r) await route.fulfill({ status: r.status });
    else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) });
  });
  // registrata per ultima: vince su RE_ARCHIVIO, che per il nome del file prenderebbe anche l'indirizzo di GitHub
  await ctx.unroute(RE_ONLINE);
  await ctx.route(RE_ONLINE, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } }));
}
