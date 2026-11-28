// Geometria della mappa muscolare (contratto §3.12, bp-3 §9.5, §14.1 mappa-geometria.test.ts): ogni muscolo nelle
// viste dichiarate, specchio involutivo, metà disegnata tutta con x ≥ 100, baricentri distinti di almeno 6 unità fra
// regioni della stessa vista, «tocco vicino» entro il raggio.
import { describe, expect, it } from 'vitest';
import { MUSCOLI } from '../../src/dominio/muscoli.ts';
import {
  ORIGINE, REGIONI, SAGOMA, VIEWBOX, baricentro, muscoloVicino, poligono, specchia, type Punto,
} from '../../src/ui/storico/mappa-geometria.ts';

const distanza = (a: Punto, b: Punto): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('REGIONI (bp-3 §9.5)', () => {
  it('ogni muscolo è presente esattamente nelle viste dichiarate in MUSCOLI, una regione per vista', () => {
    for (const m of MUSCOLI) {
      const viste = REGIONI.filter((r) => r.m === m.id).map((r) => r.vista).sort();
      expect(viste, m.id).toEqual([...m.viste].sort());
    }
    expect(REGIONI.every((r) => MUSCOLI.some((m) => m.id === r.m))).toBe(true);
  });

  it('specchia(specchia(p)) == p e lo specchio sta tutto con x ≤ 100', () => {
    for (const r of REGIONI) {
      expect(specchia(specchia(r.punti)), r.m).toEqual(r.punti);
      expect(specchia(r.punti).every(([x]) => x <= 100), r.m).toBe(true);
      expect(specchia(r.punti)).toHaveLength(r.punti.length);
    }
  });

  it('la metà disegnata ha tutti i punti con x ≥ 100 e dentro il riquadro 200×440', () => {
    for (const r of REGIONI) {
      for (const [x, y] of r.punti) {
        expect(x, r.m).toBeGreaterThanOrEqual(100);
        expect(x, r.m).toBeLessThanOrEqual(200);
        expect(y, r.m).toBeGreaterThanOrEqual(0);
        expect(y, r.m).toBeLessThanOrEqual(440);
      }
      expect(r.punti.length, r.m).toBeGreaterThanOrEqual(3);
    }
  });

  it('baricentri distinti di almeno 6 unità tra regioni della stessa vista (niente sovrapposizioni grossolane)', () => {
    for (const vista of ['davanti', 'dietro'] as const) {
      const centri = REGIONI.filter((r) => r.vista === vista).map((r) => ({ m: r.m, c: baricentro(r.punti) }));
      for (const [i, a] of centri.entries()) {
        for (const b of centri.slice(i + 1)) expect(distanza(a.c, b.c), vista + ' ' + a.m + '/' + b.m).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('poligono() scrive «x,y x,y …»; sagoma per entrambe le viste; le due figure stanno nel viewBox', () => {
    expect(poligono([[1, 2], [3.5, 4]])).toBe('1,2 3.5,4');
    expect(SAGOMA.davanti).toMatch(/^M80 34a20 24/);
    expect(SAGOMA.dietro.length).toBeGreaterThan(0);
    expect(ORIGINE.dietro[0] + 200).toBeLessThanOrEqual(VIEWBOX.w);
    expect(ORIGINE.davanti[1] + 440).toBeLessThanOrEqual(VIEWBOX.h);
  });
});

describe('muscoloVicino (bp-3 §9.6, «tocco vicino»)', () => {
  it('il baricentro più vicino entro il raggio, su entrambe le metà; fuori dal raggio null', () => {
    const [tx, ty] = baricentro(REGIONI.find((r) => r.m === 'trapezio' && r.vista === 'davanti')!.punti);
    expect(muscoloVicino('davanti', tx + 3, ty + 2, 22)).toBe('trapezio');
    expect(muscoloVicino('davanti', 200 - tx, ty, 22)).toBe('trapezio');               // metà specchiata
    expect(muscoloVicino('dietro', tx, ty, 22)).toBe('trapezio');                      // il trapezio c'è anche dietro
    expect(muscoloVicino('davanti', 100, 430, 22)).toBeNull();                         // ai piedi non c'è nulla
    const [px, py] = baricentro(REGIONI.find((r) => r.m === 'polpacci')!.punti);
    expect(muscoloVicino('dietro', px, py, 1)).toBe('polpacci');
    expect(muscoloVicino('davanti', px, py, 1)).toBeNull();                            // i polpacci stanno solo dietro
  });
});
