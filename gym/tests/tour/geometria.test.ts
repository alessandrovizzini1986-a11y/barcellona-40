// Spotlight Tour, geometria pura (SPEC-TOUR §2.7–2.9, CRITICA G1): buco gonfiato e stretto, piano di scorrimento R1/R2/R3
// fuori dalla fascia instabile della testata, card sopra/sotto/sovrapposta senza mai coprire il buco, velo evenodd.
import { describe, expect, it } from 'vitest';
import {
  GEOMETRIA, buco, fuoriDallaFascia, pianoScorrimento, posizionaCard, raggioDi, tracciaVelo, unisci, type Rett, type Zone,
} from '../../src/app/tour/geometria.ts';

const Z360: Zone = { vw: 360, vh: 640, alto: 8, basso: 556, testata: 63, cimaBuco: 65, fondoBuco: 562 };
const Z360FB: Zone = { ...Z360, basso: 470, fondoBuco: 476 };
const Z844: Zone = { vw: 844, vh: 390, alto: 8, basso: 306, testata: 63, cimaBuco: 65, fondoBuco: 312 };

const interseca = (a: Rett, b: Rett): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('buco', () => {
  it('gonfia il bersaglio di 8 px per lato', () => {
    expect(buco({ x: 40, y: 200, w: 100, h: 50 }, Z360)).toEqual({ x: 32, y: 192, w: 116, h: 66 });
  });
  it('mai a meno di 6 px dai lati', () => {
    const b = buco({ x: 0, y: 200, w: 360, h: 50 }, Z360);
    expect(b?.x).toBe(6);
    expect((b?.x ?? 0) + (b?.w ?? 0)).toBe(354);
  });
  it('taglia sotto la testata e sopra nav o Focus Bar', () => {
    expect(buco({ x: 20, y: 30, w: 100, h: 100 }, Z360)?.y).toBe(65);
    const b = buco({ x: 20, y: 400, w: 100, h: 200 }, Z360FB);
    expect((b?.y ?? 0) + (b?.h ?? 0)).toBe(476);
  });
  it('null quando ne restano meno di 16 px', () => {
    expect(buco({ x: 20, y: 20, w: 100, h: 30 }, Z360)).toBeNull();     // tutto sotto la testata
    expect(buco({ x: 20, y: 555, w: 100, h: 60 }, Z360FB)).toBeNull();   // tutto sotto la Focus Bar
  });
});

describe('fuoriDallaFascia (CRITICA G1)', () => {
  it('va al bordo più vicino della fascia 61–130', () => {
    expect(fuoriDallaFascia(70, 5000)).toBe(60);
    expect(fuoriDallaFascia(100, 5000)).toBe(131);
    expect(fuoriDallaFascia(95, 5000)).toBe(60);
  });
  it('con una pagina corta resta a 60', () => { expect(fuoriDallaFascia(100, 150)).toBe(60); });
  it('fuori dalla fascia non cambia nulla', () => {
    for (const v of [0, 30, 60, 131, 200, 5000]) expect(fuoriDallaFascia(v, 5000)).toBe(v);
  });
});

describe('pianoScorrimento', () => {
  it('R1: card sotto, gruppo centrato sotto la testata', () => {
    expect(pianoScorrimento({ x: 17, y: 500, w: 326, h: 87 }, Z360, 196, 1000, 5000)).toBe(1334);
  });
  it('R2: card sopra, anche sulla testata velata (figura a 360)', () => {
    expect(pianoScorrimento({ x: 33, y: 700, w: 294, h: 315 }, Z360, 196, 2000, 5000)).toBe(2472);
  });
  it('R3: bersaglio troppo alto, se ne mostra la cima (rampa con la Focus Bar)', () => {
    expect(pianoScorrimento({ x: 34, y: 600, w: 294, h: 239 }, Z360FB, 196, 1000, 5000)).toBe(1521);
  });
  it('mai sotto 0, mai oltre il massimo', () => {
    expect(pianoScorrimento({ x: 17, y: 100, w: 326, h: 87 }, Z360, 196, 0, 5000)).toBe(0);
    expect(pianoScorrimento({ x: 17, y: 3000, w: 326, h: 87 }, Z360, 196, 4000, 5000)).toBe(5000);
  });
  it('mai nella fascia instabile 61–130, in nessuna delle tre regole', () => {
    for (const h of [40, 87, 315, 600]) {
      for (let y = 0; y <= 900; y += 7) {
        for (const z of [Z360, Z360FB, Z844]) {
          const v = pianoScorrimento({ x: 17, y, w: 326, h }, z, 196, 0, 5000);
          expect(v > 60 && v < 131, `h ${String(h)} y ${String(y)} → ${String(v)}`).toBe(false);
        }
      }
    }
  });
});

describe('posizionaCard', () => {
  it('senza buco: al centro della zona', () => {
    expect(posizionaCard(null, Z360, 196)).toEqual({ y: 8 + Math.round((548 - 196) / 2), lato: 'centro', buco: null });
  });
  it('sotto, se c\'è spazio', () => {
    const b = { x: 9, y: 150, w: 342, h: 100 };
    expect(posizionaCard(b, Z360, 196)).toEqual({ y: 262, lato: 'sotto', buco: b });
  });
  it('sopra, se sotto non c\'è spazio', () => {
    const b = { x: 9, y: 400, w: 342, h: 100 };
    expect(posizionaCard(b, Z360, 196)).toEqual({ y: 192, lato: 'sopra', buco: b });
  });
  it('Focus Bar come bersaglio: sopra, a 262', () => {
    const b = { x: 6, y: 470, w: 348, h: 92 };
    expect(posizionaCard(b, Z360, 196)).toMatchObject({ y: 262, lato: 'sopra' });
  });
  it('sovrapposta in basso: il buco si taglia al bordo della card', () => {
    const b = { x: 9, y: 100, w: 342, h: 300 };
    const p = posizionaCard(b, Z360, 196);
    expect(p.lato).toBe('sovrapposta-basso');
    expect(p.y).toBe(556 - 196);
    expect(p.buco).toEqual({ ...b, h: 360 - 12 - 100 });
  });
  it('sovrapposta in alto quando lascia vedere più bersaglio', () => {
    const b = { x: 9, y: 200, w: 342, h: 340 };
    const p = posizionaCard(b, Z360, 196);
    expect(p.lato).toBe('sovrapposta-alto');
    expect(p.y).toBe(8);
    expect(p.buco).toEqual({ ...b, y: 8 + 196 + 12, h: 540 - 216 });
  });
  it('a parità (±8 px) va in basso', () => {
    // visBasso = (556 − 196 − 12) − 200 = 148; visAlto = (200 + h) − 216: h = 172 → 156 (entro 8) → in basso; 174 → 158
    expect(posizionaCard({ x: 9, y: 200, w: 342, h: 172 }, Z360, 196).lato).toBe('sovrapposta-basso');
    expect(posizionaCard({ x: 9, y: 200, w: 342, h: 174 }, Z360, 196).lato).toBe('sovrapposta-alto');
  });
  it('buco null se ne restano meno di 24 px', () => {
    // in orizzontale con la card da 216: in alto resterebbero 100 + 150 − (8 + 216 + 12) = 14 px
    const p = posizionaCard({ x: 9, y: 100, w: 342, h: 150 }, Z844, 216);
    expect(p.lato).toBe('sovrapposta-alto');
    expect(p.buco).toBeNull();
  });
  it('proprietà su una griglia: card sempre nella zona e mai sopra il buco', () => {
    for (const z of [Z360, Z360FB, Z844]) {
      for (const c of [116, 167, 196, 216]) {
        for (let h = 10; h <= 600; h += 10) {
          for (let y = -200; y <= 900; y += 50) {
            const b = buco({ x: 17, y, w: 326, h }, z);
            const p = posizionaCard(b, z, c);
            const caso = `z ${String(z.vw)}×${String(z.basso)} c ${String(c)} h ${String(h)} y ${String(y)}`;
            expect(p.y, caso).toBeGreaterThanOrEqual(z.alto);
            expect(p.y, caso).toBeLessThanOrEqual(Math.max(z.alto, z.basso - c));
            if (p.buco) {
              expect(interseca({ x: 12, y: p.y, w: z.vw - 24, h: c }, p.buco), caso).toBe(false);
              expect(p.buco.h, caso).toBeGreaterThanOrEqual(GEOMETRIA.minBuco);
            }
          }
        }
      }
    }
  });
});

describe('tracciaVelo e unisci', () => {
  it('null → velo pieno', () => { expect(tracciaVelo(null, 360, 640)).toBe(''); });
  it('l\'esempio della SPEC carattere per carattere', () => {
    expect(tracciaVelo({ x: 10, y: 20, w: 100, h: 50 }, 360, 640)).toBe(
      'path(evenodd, "M0 0H360V640H0ZM24 20H96A14 14 0 0 1 110 34V56A14 14 0 0 1 96 70H24A14 14 0 0 1 10 56V34A14 14 0 0 1 24 20Z")');
  });
  it('raggio ridotto sui buchi bassi; numeri a una cifra decimale', () => {
    expect(raggioDi({ x: 0, y: 0, w: 100, h: 20 })).toBe(10);
    const v = tracciaVelo({ x: 10.04, y: 20.26, w: 100.33, h: 20 }, 360.5, 640);
    expect(v).toContain('M0 0H360.5V640H0Z');
    expect(v).toContain('M20 20.3H100.4A10 10 0 0 1 110.4 30.3');
    expect(v).not.toMatch(/\d\.\d\d/);
  });
  it('unisci: il più piccolo rettangolo che li contiene', () => {
    expect(unisci({ x: 10, y: 10, w: 50, h: 20 }, { x: 30, y: 50, w: 50, h: 10 })).toEqual({ x: 10, y: 10, w: 70, h: 50 });
  });
});
