// Contrasti WCAG 2.x dei token (bp-3 §3.3, §12.1; INV-234, INV-236): token.css letto da disco, rapporti ricalcolati e
// confrontati con la tabella del blueprint (±0,01) e con le soglie (testo ≥ 4,5, grafica e confini ≥ 3, mappa ≥ 2).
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
/** bp-3 §3.3: testo e accenti su e0…e4. */
const TABELLA: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  testo: [14.19, 12.63, 11.91, 11.61, 11.32],
  'testo-2': [7.16, 6.38, 6.01, 5.86, 5.71],
  'testo-3': [5.72, 5.09, 4.80, 4.68, 4.56],
  acc: [14.39, 12.81, 12.07, 11.77, 11.47],
  'acc-2': [10.46, 9.31, 8.78, 8.56, 8.34],
  ciano: [10.33, 9.20, 8.67, 8.46, 8.24],
  c2: [10.33, 9.20, 8.67, 8.46, 8.24],
  c3: [6.95, 6.18, 5.83, 5.68, 5.54],
  c4: [9.33, 8.30, 7.83, 7.63, 7.44],
  c5: [7.15, 6.36, 6.00, 5.85, 5.70],
  ok: [10.20, 9.08, 8.56, 8.35, 8.13],
  c6: [10.20, 9.08, 8.56, 8.35, 8.13],
  c7: [13.01, 11.58, 10.92, 10.65, 10.38],
  err: [6.53, 5.81, 5.48, 5.35, 5.21],
  c8: [6.53, 5.81, 5.48, 5.35, 5.21],
  warn: [10.89, 9.69, 9.14, 8.91, 8.68],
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

  it('sul riempimento dei tasti: --testo-2 e --err sì, --testo-3 NO (4,15: non dichiarato)', () => {
    expect(rapporto('testo-2', 'tasto')).toBeCloseTo(5.19, 2);
    expect(rapporto('err', 'tasto')).toBeCloseTo(4.74, 2);
    expect(rapporto('testo-3', 'tasto')).toBeCloseTo(4.15, 2);
    expect(rapporto('testo-3', 'tasto')).toBeLessThan(4.5);
    expect(rapporto('acc', 'tasto')).toBeCloseTo(10.43, 2);   // anello di fuoco
  });

  it('testo sugli accenti: --inchiostro su lime, --inchiostro-n sugli altri', () => {
    expect(rapporto('inchiostro', 'acc')).toBeCloseTo(13.77, 2);
    expect(rapporto('inchiostro', 'acc-2')).toBeCloseTo(10.01, 2);
    for (const [acc, atteso] of [['ok', 10.2], ['c3', 6.95], ['c5', 7.15], ['err', 6.53]] as const) {
      expect(rapporto('inchiostro-n', acc), acc).toBeCloseTo(atteso, 2);
    }
  });

  it('identità piena (C-27): --inchiostro su --lime-id e i due colori sullo sfondo restano leggibili', () => {
    expect(T.get('lime-id')).toBe('#D6FF3E');
    expect(T.get('ciano-id')).toBe('#33D6FF');
    expect(rapporto('inchiostro', 'lime-id')).toBeGreaterThanOrEqual(4.5);
    expect(rapporto('lime-id', 'e0')).toBeGreaterThanOrEqual(3);
    expect(rapporto('ciano-id', 'e0')).toBeGreaterThanOrEqual(3);
  });

  it('confini --linea-ui ≥ 3:1 su e0 ed e1 (1.4.11), non su e4', () => {
    expect(rapporto('linea-ui', 'e1')).toBeCloseTo(3.27, 2);
    expect(rapporto('linea-ui', 'e0')).toBeCloseTo(3.67, 2);
    expect(rapporto('linea-ui', 'e4')).toBeLessThan(3);
  });

  it('superfici tinte (accento al 10–14 % su --e1): testo dello stesso accento come la tabella e ≥ 4,5, --testo ≥ 9,25', () => {
    /** accento·p + base·(1−p) per canale, arrotondato a esadecimale come calc/extra.py (= color-mix(in srgb) su sfondo pieno). */
    const miscela = (acc: string, base: string, p: number): string => {
      const canali = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const a = canali(T.get(acc) ?? acc), b = canali(T.get(base) ?? base);
      return '#' + a.map((v, i) => Math.round(v * p + (b[i] ?? 0) * (1 - p)).toString(16).padStart(2, '0')).join('');
    };
    const DICHIARATE = [['ok', 0.12, 7.10], ['warn', 0.14, 7.10], ['err', 0.14, 4.71], ['acc', 0.10, 9.92],
      ['c5', 0.14, 5.07], ['ciano', 0.10, 7.48]] as const;
    for (const [acc, p, atteso] of DICHIARATE) {
      const sfondo = miscela(acc, 'e1', p);
      expect(rapporto(acc, sfondo), `${acc} al ${String(Math.round(p * 100))} %`).toBeCloseTo(atteso, 2);
      expect(rapporto('testo', sfondo), `--testo su ${acc} al ${String(Math.round(p * 100))} %`).toBeGreaterThanOrEqual(9.25);
      // tutta la fascia 10–14 %: err al 14 % (4,71) è la coppia più vicina alla soglia
      for (const q of [0.10, 0.11, 0.12, 0.13, 0.14]) {
        expect(rapporto(acc, miscela(acc, 'e1', q)), `${acc} al ${String(Math.round(q * 100))} %`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('rampa della mappa: monotona e l\'estremo scuro ≥ 2:1 su e1 (bp-3 §9.4)', () => {
    const r = ['m1', 'm2', 'm3'].map((m) => rapporto(m, 'e1'));
    expect(r[0]).toBeCloseTo(2.38, 2);
    expect(r[1]).toBeCloseTo(5.53, 2);
    expect(r[2]).toBeCloseTo(11.95, 2);
    expect(r[0]!).toBeGreaterThanOrEqual(2);
    expect(r[0]! < r[1]! && r[1]! < r[2]!).toBe(true);
  });

  it('prefers-contrast: more (INV-236) schiarisce i testi secondari e resta sopra 4,5 ovunque', () => {
    expect(ALTO.get('testo-2')).toBe('#C2C2C2');
    expect(ALTO.get('testo-3')).toBe('#ABABAB');
    for (const s of [...SUPERFICI, 'tasto']) {
      expect(rapporto('testo-2', s, ALTO)).toBeGreaterThan(rapporto('testo-2', s));
      expect(rapporto('testo-3', s, ALTO), s).toBeGreaterThanOrEqual(4.5);
    }
  });
});
