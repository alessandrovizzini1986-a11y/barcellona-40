// Contrasti WCAG 2.x dei token (bp-3 §3.3, §12.1; INV-234, INV-236): token.css letto da disco, rapporti ricalcolati e
// confrontati con la tabella (±0,01) e con le soglie (testo ≥ 4,5, grafica e confini ≥ 3, mappa ≥ 2). Valori della palette
// «Tactical Dark Forge» (P14): quelli che stampa forge/contrasto.mjs (SPEC Forge, appendice A, «Valori attesi»), stessi
// casi e stesse soglie di bp-3; in più la distanza percettiva delle tinte per esercizio dal brand (SPEC §1.3, §9).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const TOKEN = readFileSync(new URL('../../src/ui/stile/token.css', import.meta.url), 'utf8');
const [radice = '', contrasto = ''] = TOKEN.split('@media (prefers-contrast:more)');

function tokenDi(css: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const x of css.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})\b/g)) m.set(x[1]!, x[2]!);
  return m;
}
const T = tokenDi(radice);
const ALTO = new Map([...T, ...tokenDi(contrasto)]);

function luminanza(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function rapporto(a: string, b: string, tok: Map<string, string> = T): number {
  const x = luminanza(tok.get(a) ?? a), y = luminanza(tok.get(b) ?? b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SUPERFICI = ['e0', 'e1', 'e2', 'e3', 'e4'] as const;
/** Testo e accenti su e0…e4 (bp-3 §3.3, valori Forge di SPEC appendice A). */
const TABELLA: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  testo: [17.64, 16.08, 14.39, 12.95, 11.54],
  'testo-2': [7.54, 6.87, 6.15, 5.53, 4.93],
  'testo-3': [7.01, 6.39, 5.72, 5.15, 4.59],
  acc: [9.00, 8.20, 7.34, 6.61, 5.89],
  'acc-2': [13.41, 12.22, 10.93, 9.84, 8.77],
  ciano: [9.02, 8.22, 7.36, 6.62, 5.90],
  c2: [9.02, 8.22, 7.36, 6.62, 5.90],
  c3: [7.85, 7.16, 6.40, 5.77, 5.14],
  c4: [10.66, 9.72, 8.69, 7.82, 6.97],
  c5: [7.10, 6.47, 5.79, 5.21, 4.65],
  ok: [7.62, 6.95, 6.21, 5.59, 4.99],
  c6: [10.05, 9.16, 8.20, 7.38, 6.58],
  c7: [12.82, 11.69, 10.45, 9.41, 8.39],
  err: [7.18, 6.55, 5.86, 5.27, 4.70],
  c8: [7.18, 6.55, 5.86, 5.27, 4.70],
  warn: [7.69, 7.01, 6.27, 5.65, 5.03],
  c1: [13.33, 12.15, 10.87, 9.79, 8.73],
};

describe('contrasti dei token (bp-3 §3.3)', () => {
  it('token.css contiene tutti i colori della tabella', () => {
    for (const k of [...SUPERFICI, ...Object.keys(TABELLA), 'tasto', 'inchiostro', 'inchiostro-n', 'linea-ui', 'lime-id', 'ciano-id']) {
      expect(T.has(k), k).toBe(true);
    }
  });

  for (const [tok, attesi] of Object.entries(TABELLA)) {
    it(`--${tok} su e0…e4: valori della tabella e almeno 4,5:1`, () => {
      SUPERFICI.forEach((s, i) => {
        const r = rapporto(tok, s);
        expect(r, `${tok} su ${s}`).toBeCloseTo(attesi[i]!, 2);
        expect(r, `${tok} su ${s}`).toBeGreaterThanOrEqual(4.5);
      });
    });
  }

  it('sul riempimento dei tasti: --testo-2 e --err sì, --testo-3 NO (4,47: non dichiarato)', () => {
    expect(rapporto('testo-2', 'tasto')).toBeCloseTo(4.80, 2);
    expect(rapporto('err', 'tasto')).toBeCloseTo(4.57, 2);
    expect(rapporto('testo-3', 'tasto')).toBeCloseTo(4.47, 2);
    expect(rapporto('testo-3', 'tasto')).toBeLessThan(4.5);
    expect(rapporto('acc', 'tasto')).toBeCloseTo(5.73, 2);   // anello di fuoco
  });

  it('testo sugli accenti: --inchiostro sull\'ambra del brand, --inchiostro-n sugli altri', () => {
    expect(rapporto('inchiostro', 'acc')).toBeCloseTo(9.00, 2);
    expect(rapporto('inchiostro', 'acc-2')).toBeCloseTo(13.41, 2);
    for (const [acc, atteso] of [['ok', 7.62], ['c3', 7.85], ['c5', 7.1], ['err', 7.18]] as const) {
      expect(rapporto('inchiostro-n', acc), acc).toBeCloseTo(atteso, 2);
    }
  });

  it('identità piena (C-27): --inchiostro su --lime-id e i due colori sullo sfondo restano leggibili', () => {
    expect(T.get('lime-id')).toBe('#F59E0B');
    expect(T.get('ciano-id')).toBe('#10B981');
    expect(rapporto('inchiostro', 'lime-id')).toBeCloseTo(9.00, 2);
    expect(rapporto('lime-id', 'e0')).toBeCloseTo(9.00, 2);
    expect(rapporto('ciano-id', 'e0')).toBeCloseTo(7.62, 2);
    expect(rapporto('inchiostro', 'lime-id')).toBeGreaterThanOrEqual(4.5);
    expect(rapporto('lime-id', 'e0')).toBeGreaterThanOrEqual(3);
    expect(rapporto('ciano-id', 'e0')).toBeGreaterThanOrEqual(3);
  });

  it('confini --linea-ui ≥ 3:1 su e0 ed e1 (1.4.11), non su e4', () => {
    expect(rapporto('linea-ui', 'e1')).toBeCloseTo(4.13, 2);
    expect(rapporto('linea-ui', 'e0')).toBeCloseTo(4.53, 2);
    expect(rapporto('linea-ui', 'e4')).toBeCloseTo(2.96, 2);
    expect(rapporto('linea-ui', 'e4')).toBeLessThan(3);
  });

  it('superfici tinte (accento al 10–14 % su --e1): testo dello stesso accento come la tabella e ≥ 4,5, --testo ≥ 9,25', () => {
    /** accento·p + base·(1−p) per canale, arrotondato a esadecimale come calc/extra.py (= color-mix(in srgb) su sfondo pieno). */
    const miscela = (acc: string, base: string, p: number): string => {
      const canali = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const a = canali(T.get(acc) ?? acc), b = canali(T.get(base) ?? base);
      return '#' + a.map((v, i) => Math.round(v * p + (b[i] ?? 0) * (1 - p)).toString(16).padStart(2, '0')).join('');
    };
    const DICHIARATE = [['ok', 0.12, 5.80], ['warn', 0.14, 5.69], ['err', 0.14, 5.37], ['acc', 0.10, 6.98],
      ['c5', 0.14, 5.19], ['ciano', 0.10, 6.95]] as const;
    for (const [acc, p, atteso] of DICHIARATE) {
      const sfondo = miscela(acc, 'e1', p);
      expect(rapporto(acc, sfondo), `${acc} al ${String(Math.round(p * 100))} %`).toBeCloseTo(atteso, 2);
      expect(rapporto('testo', sfondo), `--testo su ${acc} al ${String(Math.round(p * 100))} %`).toBeGreaterThanOrEqual(9.25);
      // tutta la fascia 10–14 %: c5 al 14 % (5,19) è la coppia più vicina alla soglia
      for (const q of [0.10, 0.11, 0.12, 0.13, 0.14]) {
        expect(rapporto(acc, miscela(acc, 'e1', q)), `${acc} al ${String(Math.round(q * 100))} %`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('rampa della mappa: monotona e l\'estremo scuro ≥ 2:1 su e1 (bp-3 §9.4)', () => {
    const r = ['m1', 'm2', 'm3'].map((m) => rapporto(m, 'e1'));
    expect(r[0]).toBeCloseTo(3.29, 2);
    expect(r[1]).toBeCloseTo(6.95, 2);
    expect(r[2]).toBeCloseTo(10.55, 2);
    expect(r[0]!).toBeGreaterThanOrEqual(2);
    expect(r[0]! < r[1]! && r[1]! < r[2]!).toBe(true);
  });

  it('tinte per esercizio lontane dal brand (SPEC Forge §1.3): ΔE OKLab ≥ 0,10 da --acc e --acc-2; c1 e c4 anche dagli stati', () => {
    /** OKLab (Björn Ottosson), come forge/contrasto.mjs. */
    const oklab = (hex: string): [number, number, number] => {
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
    };
    const deltaE = (a: string, b: string): number => {
      const x = oklab(T.get(a) ?? a), y = oklab(T.get(b) ?? b);
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    };
    for (const c of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) {
      for (const x of ['acc', 'acc-2']) expect(deltaE(c, x), `${c} da ${x}`).toBeGreaterThanOrEqual(0.10);
    }
    for (const c of ['c1', 'c4']) {
      for (const x of ['ok', 'ciano', 'err']) expect(deltaE(c, x), `${c} da ${x}`).toBeGreaterThanOrEqual(0.10);
    }
    expect(deltaE('c1', 'ciano')).toBeCloseTo(0.127, 3);   // la coppia obbligatoria più vicina
  });

  it('prefers-contrast: more (INV-236) schiarisce i testi secondari e resta sopra 4,5 ovunque', () => {
    expect(ALTO.get('testo-2')).toBe('#CBD5E1');
    expect(ALTO.get('testo-3')).toBe('#B6C2D2');
    for (const s of [...SUPERFICI, 'tasto']) {
      expect(rapporto('testo-2', s, ALTO)).toBeGreaterThan(rapporto('testo-2', s));
      expect(rapporto('testo-3', s, ALTO), s).toBeGreaterThanOrEqual(4.5);
    }
  });
});
