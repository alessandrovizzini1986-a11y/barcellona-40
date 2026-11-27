// Busta cifrata v1 (bp-5 §4, §9.7): andata e ritorno, NFC, vettore di riferimento OpenSSL, alterazioni, AAD, letture
// rifiutate, crypto assente, verifica di ritorno, interoperabilità con node:crypto (OpenSSL) nei due sensi.
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aBase64url, daBase64url } from '../../../src/crypto/base64url.ts';
import {
  DATI_MAX, ErroreCifratura, ITERAZIONI_MAX, ITERAZIONI_MIN, ITERAZIONI_PREDEFINITE, aadDi, cifra, cifraVerificata, decifra,
  eBusta, leggiBusta,
} from '../../../src/crypto/busta.ts';
import type { BustaCifrataV1 } from '../../../src/types.ts';

const IT = 100_000;
const PASS = 'Ab3dEf6hIj9lMn2pQr5tUv';

afterEach(() => { vi.unstubAllGlobals(); });

async function codice(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return e instanceof ErroreCifratura ? e.codice : 'altro:' + String(e);
  }
  return 'nessun errore';
}

/** Cambia un bit del campo base64url (byte i). */
function alterato(s: string, i = 0): string {
  const b = daBase64url(s);
  b[i] = (b[i] ?? 0) ^ 1;
  return aBase64url(b);
}

describe('costanti (contratto §3.8)', () => {
  it('600.000 iterazioni, limiti 100.000–5.000.000, dati ≤ 14.000.000', () => {
    expect([ITERAZIONI_PREDEFINITE, ITERAZIONI_MIN, ITERAZIONI_MAX, DATI_MAX]).toEqual([600_000, 100_000, 5_000_000, 14_000_000]);
  });
});

describe('cifra / decifra', () => {
  it('andata e ritorno con accenti ed emoji; IV e sale nuovi a ogni chiamata', async () => {
    const testo = JSON.stringify({ nota: 'Più carico 🐴, perché sì', n: [1, 2.5, -35] });
    const a = await cifra(testo, 'Più carico 🐴 passphrase lunga', 'backup', { iterazioni: IT });
    const b = await cifra(testo, 'Più carico 🐴 passphrase lunga', 'backup', { iterazioni: IT });
    expect(a.formato).toBe('ironhorse-cifrato');
    expect(a.kdf).toMatchObject({ nome: 'PBKDF2', hash: 'SHA-256', iterazioni: IT });
    expect(a.kdf.sale).toHaveLength(22);
    expect(a.iv).toHaveLength(16);
    expect(a.iv).not.toBe(b.iv);
    expect(a.kdf.sale).not.toBe(b.kdf.sale);
    expect(await decifra(a, 'Più carico 🐴 passphrase lunga')).toBe(testo);
  });

  it('predefinito: 600.000 iterazioni', async () => {
    const b = await cifra('x', PASS, 'archivio');
    expect(b.kdf.iterazioni).toBe(600_000);
  });

  it('NFC: la passphrase composta e quella decomposta danno la stessa chiave', async () => {
    const composta = 'Più carico 🐴', decomposta = 'Più carico 🐴';
    expect(composta).not.toBe(decomposta);
    const b = await cifra('ciao', composta, 'backup', { iterazioni: IT });
    expect(await decifra(b, decomposta)).toBe('ciao');
  });

  it('testo vuoto ammesso: dati = solo tag (22 caratteri)', async () => {
    const b = await cifra('', PASS, 'archivio', { iterazioni: IT });
    expect(b.dati).toHaveLength(22);
    expect(await decifra(b, PASS)).toBe('');
  });

  it('passphrase errata, bit cambiato in dati, iv, sale → passphrase-errata', async () => {
    const b = await cifra('segreto', PASS, 'archivio', { iterazioni: IT });
    expect(await codice(decifra(b, PASS + 'x'))).toBe('passphrase-errata');
    expect(await codice(decifra({ ...b, dati: alterato(b.dati, 3) }, PASS))).toBe('passphrase-errata');
    expect(await codice(decifra({ ...b, iv: alterato(b.iv) }, PASS))).toBe('passphrase-errata');
    expect(await codice(decifra({ ...b, kdf: { ...b.kdf, sale: alterato(b.kdf.sale) } }, PASS))).toBe('passphrase-errata');
    const e = await decifra(b, 'altra').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErroreCifratura);
    expect((e as Error).message).toMatch(/^Passphrase sbagliata o file danneggiato\./);
  });

  it('intestazione autenticata (AAD): contenuto o iterazioni cambiati → passphrase-errata', async () => {
    const b = await cifra('segreto', PASS, 'archivio', { iterazioni: IT });
    expect(await codice(decifra({ ...b, contenuto: 'backup' }, PASS))).toBe('passphrase-errata');
    expect(await codice(decifra({ ...b, kdf: { ...b.kdf, iterazioni: IT + 1 } }, PASS))).toBe('passphrase-errata');
  });

  it('passphrase vuota e iterazioni fuori limite rifiutate prima di lavorare', async () => {
    expect(await codice(cifra('x', '', 'backup'))).toBe('passphrase-vuota');
    expect(await codice(cifra('x', PASS, 'backup', { iterazioni: 99_999 }))).toBe('parametri-fuori-limite');
    expect(await codice(cifra('x', PASS, 'backup', { iterazioni: 1e9 }))).toBe('parametri-fuori-limite');
    const b = await cifra('x', PASS, 'backup', { iterazioni: IT });
    expect(await codice(decifra(b, ''))).toBe('passphrase-vuota');
  });

  it('crypto-assente con globalThis.crypto rimosso', async () => {
    vi.stubGlobal('crypto', undefined);
    expect(await codice(cifra('x', PASS, 'backup', { iterazioni: IT }))).toBe('crypto-assente');
  });

  it('cifraVerificata lancia se la decifratura restituisce altro (spia)', async () => {
    vi.spyOn(globalThis.crypto.subtle, 'decrypt').mockResolvedValue(new TextEncoder().encode('altro').buffer);
    expect(await codice(cifraVerificata('vero', PASS, 'archivio', { iterazioni: IT }))).toBe('busta-non-valida');
  });

  it('cifraVerificata restituisce una busta che si riapre', async () => {
    const b = await cifraVerificata('{"a":1}', PASS, 'archivio', { iterazioni: IT });
    expect(await decifra(b, PASS)).toBe('{"a":1}');
  });
});

describe('vettore di riferimento (bp-5 §9.7, OpenSSL via node:crypto)', () => {
  const testo = '{"prova":"IronHorse àè 🐴"}';
  const sale = Uint8Array.from({ length: 16 }, (_, i) => i);
  const iv = Uint8Array.from({ length: 12 }, (_, i) => 0xa0 + i);
  const ATTESO = 'ftErpMBBOzRB3v9WktBNzsOSzj2ib9BR8-r3oUiZpP-CPMr8K5b22uwRO37vOBM';

  it('AAD verbatim', () => {
    const aad = aadDi({ v: 1, contenuto: 'archivio', kdf: { nome: 'PBKDF2', hash: 'SHA-256', iterazioni: 100000, sale: 'AAECAwQFBgcICQoLDA0ODw' } });
    expect(new TextDecoder().decode(aad)).toBe('ironhorse-cifrato|1|archivio|PBKDF2|SHA-256|100000|AAECAwQFBgcICQoLDA0ODw');
  });

  it('il modulo produce esattamente i byte attesi', async () => {
    const seq = [sale, iv];
    let k = 0;
    const b = await cifra(testo, PASS, 'archivio', { iterazioni: IT, casuale: () => Uint8Array.from(seq[k++] ?? []) });
    expect(b.kdf.sale).toBe('AAECAwQFBgcICQoLDA0ODw');
    expect(b.iv).toBe('oKGio6Slpqeoqaqr');
    expect(b.dati).toBe(ATTESO);
    expect(await decifra(b, PASS)).toBe(testo);
  });

  it('OpenSSL, indipendente dal modulo, dà lo stesso valore', () => {
    const chiave = pbkdf2Sync(Buffer.from(PASS, 'utf8'), sale, IT, 32, 'sha256');
    const c = createCipheriv('aes-256-gcm', chiave, iv);
    c.setAAD(Buffer.from('ironhorse-cifrato|1|archivio|PBKDF2|SHA-256|100000|AAECAwQFBgcICQoLDA0ODw', 'utf8'));
    const dati = Buffer.concat([c.update(testo, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
    expect(dati).toBe(ATTESO);
  });
});

describe('interoperabilità node:crypto ↔ Web Crypto', () => {
  const aad = (b: Pick<BustaCifrataV1, 'contenuto' | 'kdf'>): Buffer =>
    Buffer.from(['ironhorse-cifrato', '1', b.contenuto, 'PBKDF2', 'SHA-256', String(b.kdf.iterazioni), b.kdf.sale].join('|'));

  it('busta fatta con OpenSSL → decifra del modulo', async () => {
    const s = randomBytes(16), v = randomBytes(12);
    const kdf = { nome: 'PBKDF2' as const, hash: 'SHA-256' as const, iterazioni: IT, sale: s.toString('base64url') };
    const c = createCipheriv('aes-256-gcm', pbkdf2Sync(PASS.normalize('NFC'), s, IT, 32, 'sha256'), v);
    c.setAAD(aad({ contenuto: 'backup', kdf }));
    const dati = Buffer.concat([c.update('dal lato Node ✓', 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
    const b: BustaCifrataV1 = { formato: 'ironhorse-cifrato', v: 1, contenuto: 'backup', kdf, iv: v.toString('base64url'), dati };
    expect(await decifra(b, PASS)).toBe('dal lato Node ✓');
  });

  it('busta del modulo → decifrata con OpenSSL', async () => {
    const b = await cifra('dal modulo ✓', PASS, 'archivio', { iterazioni: IT });
    const tutto = Buffer.from(b.dati, 'base64url');
    const dc = createDecipheriv('aes-256-gcm', pbkdf2Sync(PASS, Buffer.from(b.kdf.sale, 'base64url'), IT, 32, 'sha256'), Buffer.from(b.iv, 'base64url'));
    dc.setAAD(aad(b));
    dc.setAuthTag(tutto.subarray(tutto.length - 16));
    expect(Buffer.concat([dc.update(tutto.subarray(0, tutto.length - 16)), dc.final()]).toString('utf8')).toBe('dal modulo ✓');
  });
});

describe('leggiBusta', () => {
  const base = async (): Promise<Record<string, unknown>> =>
    JSON.parse(JSON.stringify(await cifra('x', PASS, 'archivio', { iterazioni: IT }))) as Record<string, unknown>;
  const cod = (x: unknown): string => { const l = leggiBusta(x); return l.ok ? 'ok' : l.errore.codice; };

  it('busta buona: copia con i soli campi noti (campi extra ignorati)', async () => {
    const b = { ...(await base()), extra: 'metadato', kdf: { ...((await base()).kdf as object) } };
    const l = leggiBusta(b);
    expect(l.ok).toBe(true);
    if (l.ok) expect(Object.keys(l.busta).sort()).toEqual(['contenuto', 'dati', 'formato', 'iv', 'kdf', 'v']);
    expect(eBusta(b)).toBe(true);
    expect(eBusta({ formato: 'altro' })).toBe(false);
    expect(eBusta(null)).toBe(false);
  });

  it('v futura, iterazioni fuori limite, iv corto, dati corti, forme sbagliate', async () => {
    const b = await base();
    const kdf = b.kdf as Record<string, unknown>;
    expect(cod({ ...b, v: 2 })).toBe('versione-futura');
    expect(cod({ ...b, v: '1' })).toBe('busta-non-valida');
    expect(cod({ ...b, kdf: { ...kdf, iterazioni: 1e9 } })).toBe('parametri-fuori-limite');
    expect(cod({ ...b, kdf: { ...kdf, iterazioni: 99_999 } })).toBe('parametri-fuori-limite');
    expect(cod({ ...b, kdf: { ...kdf, iterazioni: 100_000.5 } })).toBe('parametri-fuori-limite');
    expect(cod({ ...b, iv: aBase64url(Uint8Array.from([1, 2, 3])) })).toBe('busta-non-valida');
    expect(cod({ ...b, kdf: { ...kdf, sale: 'AAAA' } })).toBe('busta-non-valida');
    expect(cod({ ...b, dati: 'AAAA' })).toBe('busta-non-valida');
    expect(cod({ ...b, dati: 'A'.repeat(DATI_MAX + 4) })).toBe('parametri-fuori-limite');
    expect(cod({ ...b, contenuto: 'altro' })).toBe('busta-non-valida');
    expect(cod({ ...b, kdf: { ...kdf, hash: 'SHA-1' } })).toBe('busta-non-valida');
    expect(cod({ ...b, iv: 'abc+' })).toBe('busta-non-valida');
    expect(cod({ ...b, formato: 'ironhorse-backup' })).toBe('busta-non-valida');
    expect(cod('stringa')).toBe('busta-non-valida');
    expect(cod([])).toBe('busta-non-valida');
  });

  it('decifra rivalida: un oggetto con iterazioni enormi non fa partire PBKDF2', async () => {
    const b = await base();
    const spia = vi.spyOn(globalThis.crypto.subtle, 'deriveKey');
    expect(await codice(decifra({ ...(b as unknown as BustaCifrataV1), kdf: { ...(b.kdf as BustaCifrataV1['kdf']), iterazioni: 1e9 } }, PASS)))
      .toBe('parametri-fuori-limite');
    expect(spia).not.toHaveBeenCalled();
  });

  it('dati non canonici (bit avanzati nell\'ultimo carattere): leggiBusta ok, decifra → busta-non-valida senza PBKDF2', async () => {
    const ALFA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const b = await cifra('segreto', PASS, 'archivio', { iterazioni: IT });
    expect(b.dati.length % 4).not.toBe(0);                     // 23 byte → 31 caratteri, 2 bit avanzati
    const rotta = { ...b, dati: b.dati.slice(0, -1) + ALFA.charAt(ALFA.indexOf(b.dati.slice(-1)) | 1) };
    expect(leggiBusta(rotta).ok).toBe(true);
    const spia = vi.spyOn(globalThis.crypto.subtle, 'deriveKey');
    expect(await codice(decifra(rotta, PASS))).toBe('busta-non-valida');
    expect(spia).not.toHaveBeenCalled();
  });
});
