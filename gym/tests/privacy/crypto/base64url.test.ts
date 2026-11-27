// base64url senza padding (bp-5 §9.7): andata e ritorno 0..64, vettori RFC 4648, forme rifiutate.
import { describe, expect, it } from 'vitest';
import { aBase64url, daBase64url } from '../../../src/crypto/base64url.ts';

const byte = (s: string): Uint8Array => new TextEncoder().encode(s);

describe('base64url', () => {
  it('andata e ritorno per lunghezze 0..64, uguale a Buffer base64url', () => {
    for (let n = 0; n <= 64; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n * 11) & 0xff);
      const s = aBase64url(b);
      expect(s).toBe(Buffer.from(b).toString('base64url'));
      expect(Array.from(daBase64url(s))).toEqual(Array.from(b));
    }
  });

  it('vettori RFC 4648 senza padding', () => {
    expect(aBase64url(byte(''))).toBe('');
    expect(aBase64url(byte('f'))).toBe('Zg');
    expect(aBase64url(byte('fo'))).toBe('Zm8');
    expect(aBase64url(byte('foo'))).toBe('Zm9v');
    expect(aBase64url(byte('foobar'))).toBe('Zm9vYmFy');
    expect(aBase64url(Uint8Array.from([0xfb, 0xff]))).toBe('-_8');
    expect(Array.from(daBase64url('-_8'))).toEqual([0xfb, 0xff]);
  });

  it('rifiuta padding, alfabeto standard, lunghezza impossibile e forma non canonica', () => {
    for (const s of ['Zg==', 'Zm9v=', '+/8', 'ab/c', 'Z', 'Zm9vY', 'Zh', 'Zm9', ' Zg']) {
      expect(() => daBase64url(s), s).toThrow(RangeError);
    }
    expect(Array.from(daBase64url('Zm8'))).toEqual(Array.from(byte('fo')));
  });

  it('restituisce un Uint8Array su ArrayBuffer della lunghezza giusta', () => {
    const b = daBase64url('AAECAwQFBgcICQoLDA0ODw');
    expect(b.buffer).toBeInstanceOf(ArrayBuffer);
    expect(b.length).toBe(16);
    expect(Array.from(b)).toEqual(Array.from({ length: 16 }, (_, i) => i));
  });
});
