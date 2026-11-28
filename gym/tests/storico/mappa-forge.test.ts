// Geometria «Forge» della mappa (P14, SPEC §4.9): parti neutre e solchi decorativi con le due metà dentro il riquadro,
// regioni della stessa vista che non si sovrappongono (campionamento a 0,5 unità, come forge/lavoro/verifica-mappa.mjs).
import { describe, expect, it } from 'vitest';
import { NEUTRE, REGIONI, SOLCHI, specchia, type Punto, type VistaMappa } from '../../src/ui/storico/mappa-geometria.ts';

const VISTE: readonly VistaMappa[] = ['davanti', 'dietro'];
const PASSO = 0.5;

/** Punto dentro il poligono (regola pari-dispari), come lo script di verifica della fase design. */
function dentro(p: readonly Punto[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i]!, [xj, yj] = p[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const riquadro = (p: readonly Punto[]): [number, number, number, number] =>
  [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

/** Area comune di due poligoni sulla griglia a passo 0,5 (centro della cella), solo dove i riquadri si toccano. */
function areaComune(a: readonly Punto[], b: readonly Punto[]): number {
  const [ax0, ay0, ax1, ay1] = riquadro(a), [bx0, by0, bx1, by1] = riquadro(b);
  const x0 = Math.floor(Math.max(ax0, bx0) / PASSO) * PASSO, y0 = Math.floor(Math.max(ay0, by0) / PASSO) * PASSO;
  const x1 = Math.min(ax1, bx1), y1 = Math.min(ay1, by1);
  let area = 0;
  for (let y = y0; y <= y1; y += PASSO) {
    for (let x = x0; x <= x1; x += PASSO) {
      if (dentro(a, x + PASSO / 2, y + PASSO / 2) && dentro(b, x + PASSO / 2, y + PASSO / 2)) area += PASSO * PASSO;
    }
  }
  return area;
}

/** Le coppie di numeri di un path (M, C, A, Z): le coordinate dei punti, saltando i parametri degli archi. */
function coordinate(d: string): Punto[] {
  const out: Punto[] = [];
  for (const [, cmd, arg] of d.matchAll(/([MCLA])([^MCLAZa]*)/g)) {
    const n = (arg ?? '').trim().split(/[\s,]+|(?=-)/).filter((x) => x !== '').map(Number);
    const passo = cmd === 'A' ? 7 : 2;
    for (let i = 0; i + passo <= n.length; i += passo) out.push([n[i + passo - 2]!, n[i + passo - 1]!]);
  }
  return out;
}

describe('NEUTRE e SOLCHI (SPEC §4.9)', () => {
  it('ci sono per entrambe le viste: neutre chiuse, solchi aperti, punti dentro il riquadro 200×440', () => {
    for (const v of VISTE) {
      expect(NEUTRE[v].length, v).toBeGreaterThan(0);
      expect(SOLCHI[v].length, v).toBeGreaterThan(0);
      for (const d of NEUTRE[v]) expect(d, v).toMatch(/^M[\d.]+ [\d.]+C.*Z$/);
      for (const d of SOLCHI[v]) expect(d, v).toMatch(/^M[\d.]+ [\d.]+C[^Z]*$/);
      for (const d of [...NEUTRE[v], ...SOLCHI[v]]) {
        const pts = coordinate(d);
        expect(pts.length, d).toBeGreaterThanOrEqual(2);
        for (const [x, y] of pts) {
          expect(x, d).toBeGreaterThanOrEqual(0);
          expect(x, d).toBeLessThanOrEqual(200);
          expect(y, d).toBeGreaterThanOrEqual(0);
          expect(y, d).toBeLessThanOrEqual(440);
        }
      }
    }
  });

  it('già con le due metà: ogni path ha il suo specchio (x\' = 200 − x) nella stessa vista, a meno dell\'arrotondamento', () => {
    // a meno di 0,15 unità: le coordinate sono arrotondate a un decimale (200 − 102,75 può diventare 97,2 o 97,3)
    const vicino = (a: Punto, b: Punto): boolean => Math.abs(a[0] - b[0]) <= 0.15 && Math.abs(a[1] - b[1]) <= 0.15;
    const copre = (a: readonly Punto[], b: readonly Punto[]): boolean => a.every((q) => b.some((r) => vicino(q, r)));
    for (const v of VISTE) {
      for (const lista of [NEUTRE[v], SOLCHI[v]]) {
        for (const d of lista) {
          const specchio = coordinate(d).map(([x, y]): Punto => [200 - x, y]);
          expect(lista.some((e) => e !== d && copre(specchio, coordinate(e)) && copre(coordinate(e), specchio)), d).toBe(true);
        }
      }
    }
  });
});

describe('REGIONI senza sovrapposizioni (SPEC §4.9)', () => {
  it('nessuna coppia di regioni della stessa vista (metà e specchi) ha area comune', () => {
    for (const v of VISTE) {
      const poli = REGIONI.filter((r) => r.vista === v)
        .flatMap((r) => [{ id: r.m + '·d', p: r.punti }, { id: r.m + '·s', p: specchia(r.punti) }]);
      const comuni: string[] = [];
      for (const [i, a] of poli.entries()) {
        for (const b of poli.slice(i + 1)) {
          const area = areaComune(a.p, b.p);
          if (area > 0) comuni.push(v + ': ' + a.id + ' + ' + b.id + ' ' + String(area) + ' u²');
        }
      }
      expect(comuni).toEqual([]);
    }
  });

  it('il campionamento vede davvero una sovrapposizione (controllo del controllo)', () => {
    const q: Punto[] = [[100, 100], [110, 100], [110, 110], [100, 110]];
    expect(areaComune(q, q.map(([x, y]): Punto => [x + 5, y]))).toBe(50);
    expect(areaComune(q, q.map(([x, y]): Punto => [x + 11, y]))).toBe(0);
  });
});
