// Chiave del trainer e passphrase (bp-5 §4.3–§4.4, §9.7).
import { describe, expect, it } from 'vitest';
import {
  LUNGHEZZA_CHIAVE, RE_CHIAVE, chiaveDaFrammento, estraiChiave, generaChiave, linkTrainer, mascheraChiave, valutaPassphrase,
} from '../../../src/crypto/chiave.ts';

const K = 'Ab3dEf6hIj9lMn2pQr5tUv';

describe('generaChiave', () => {
  it('forma RE_CHIAVE, 22 caratteri, 200 chiavi distinte', () => {
    expect(LUNGHEZZA_CHIAVE).toBe(22);
    expect(RE_CHIAVE.source).toBe('^[A-Za-z0-9]{22}$');
    const tutte = new Set(Array.from({ length: 200 }, () => generaChiave()));
    expect(tutte.size).toBe(200);
    for (const k of tutte) expect(k).toMatch(RE_CHIAVE);
  });

  it('rigetto: i byte 248..255 non producono caratteri', () => {
    let giro = 0;
    const casuale = (n: number): Uint8Array => {
      giro++;
      // primo giro: solo byte da scartare; poi 0..61 (A..9)
      return giro === 1 ? Uint8Array.from({ length: n }, (_, i) => 248 + (i % 8)) : Uint8Array.from({ length: n }, (_, i) => i % 62);
    };
    const k = generaChiave(casuale);
    expect(giro).toBe(2);
    expect(k).toBe('ABCDEFGHIJKLMNOPQRSTUV');
  });

  it('x % 62 sotto 248: 62 → A, 247 → 9', () => {
    expect(generaChiave((n) => new Uint8Array(n).fill(62))).toBe('A'.repeat(22));
    expect(generaChiave((n) => new Uint8Array(n).fill(247))).toBe('9'.repeat(22));
  });
});

describe('frammento e testo incollato', () => {
  it('chiaveDaFrammento', () => {
    expect(chiaveDaFrammento('#k=' + K)).toBe(K);
    expect(chiaveDaFrammento('#k=' + K + '&v=report')).toBe(K);
    expect(chiaveDaFrammento('k=' + K)).toBe(K);
    expect(chiaveDaFrammento('')).toBeNull();
    expect(chiaveDaFrammento('#')).toBeNull();
    expect(chiaveDaFrammento('#k=')).toBeNull();
    expect(chiaveDaFrammento('#v=report')).toBeNull();
  });

  it('estraiChiave: link intero, link con &v=report, k= nel testo, chiave nuda con spazi e a capo', () => {
    expect(estraiChiave('https://esempio.test/gym/trainer.html#k=' + K)).toBe(K);
    expect(estraiChiave('  https://esempio.test/gym/trainer.html#k=' + K + '&v=report \n')).toBe(K);
    expect(estraiChiave('Ecco il link: https://esempio.test/gym/index.html?trainer k=' + K + ' ciao')).toBe(K);
    expect(estraiChiave('  Ab3dEf6h\nIj9lMn2p Qr5tUv  ')).toBe(K);
    expect(estraiChiave(K)).toBe(K);
    expect(estraiChiave('   ')).toBeNull();
    expect(estraiChiave('https://esempio.test/gym/trainer.html#')).toBeNull();
    // M-PQ-05: messaggio WhatsApp copiato per intero, col testo dopo il link (a capo o spazio)
    expect(estraiChiave('https://esempio.test/gym/trainer.html#k=' + K + '\nCiao! Qui trovi i miei allenamenti')).toBe(K);
    expect(estraiChiave('Ecco: https://esempio.test/gym/trainer.html#k=' + K + ' ciao a domani')).toBe(K);
    expect(estraiChiave('https://esempio.test/gym/trainer.html#k=Ab3dEf6h Ij9lMn2pQr5tUv')).toBe(K);
    // un testo qualunque resta com'è (la chiave sbagliata la scopre la decifratura)
    expect(estraiChiave('non è una chiave')).toBe('non è una chiave');
  });
});

describe('linkTrainer e mascheraChiave', () => {
  it('base con e senza / finale, pagina in coda, query e frammento ignorati', () => {
    const atteso = 'https://esempio.test/barcellona-40/gym/trainer.html#k=' + K;
    expect(linkTrainer('https://esempio.test/barcellona-40/gym/', K)).toBe(atteso);
    expect(linkTrainer('https://esempio.test/barcellona-40/gym', K)).toBe(atteso);
    expect(linkTrainer(new URL('https://esempio.test/barcellona-40/gym/index.html?trainer#k=vecchia'), K)).toBe(atteso);
    expect(linkTrainer('https://esempio.test/barcellona-40/gym/', K, 'report')).toBe(atteso + '&v=report');
  });

  it('mascheraChiave', () => {
    expect(mascheraChiave(K)).toBe('Ab3d…tUv');
    expect(mascheraChiave('corta')).toBe('…');
  });
});

describe('valutaPassphrase (solo backup)', () => {
  it('generata sempre ok; a mano almeno 16 caratteri e non ripetuta', () => {
    expect(valutaPassphrase(K)).toEqual({ ok: true, generata: true });
    expect(valutaPassphrase('a'.repeat(15)).ok).toBe(false);
    expect(valutaPassphrase('quindicicaratte').ok).toBe(false);
    expect(valutaPassphrase('sedici caratteri')).toEqual({ ok: true, generata: false });
    expect(valutaPassphrase('xxxxxxxxxxxxxxxxxxxx').ok).toBe(false);
    expect(valutaPassphrase('   corta con spazi   ').ok).toBe(false);
    const no = valutaPassphrase('breve');
    expect(no.ok ? '' : no.motivo).toBe('Almeno 16 caratteri: meglio usare quella generata');
    expect(valutaPassphrase('🐴🐴🐴🐴🐴🐴🐴🐴 cavalli in fila').ok).toBe(true);
  });
});
