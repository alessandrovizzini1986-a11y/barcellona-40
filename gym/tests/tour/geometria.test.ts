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

describe('fuoriDallaFascia (CRITICA G1, D-T13)', () => {
  it('testata aperta: va al bordo più vicino della fascia 61–130', () => {
    expect(fuoriDallaFascia(70, 5000, false)).toBe(60);
    expect(fuoriDallaFascia(100, 5000, false)).toBe(131);
    expect(fuoriDallaFascia(95, 5000, false)).toBe(60);
  });
  it('testata aperta, pagina corta: resta a 60', () => { expect(fuoriDallaFascia(100, 150, false)).toBe(60); });
  it('verso la testata compatta (R3): 131 da aperta, 61 da compatta, se la pagina lo regge (giro 2)', () => {
    expect(fuoriDallaFascia(70, 5000, false, true)).toBe(131);
    expect(fuoriDallaFascia(25, 5000, true, true)).toBe(61);
    expect(fuoriDallaFascia(70, 150, false, true)).toBe(60);
    expect(fuoriDallaFascia(25, 58, true, true)).toBe(0);
    for (const v of [0, 30, 60, 131, 5000]) expect(fuoriDallaFascia(v, 5000, false, true)).toBe(v);
  });
  it('testata aperta: fuori dalla fascia non cambia nulla', () => {
    for (const v of [0, 30, 60, 131, 200, 5000]) expect(fuoriDallaFascia(v, 5000, false)).toBe(v);
  });
  it('testata compatta: 1–60 la riaprirebbe e oscillerebbe (25↔85, 60↔120 del cancello), si va a 0 o a 61', () => {
    expect(fuoriDallaFascia(25, 5000, true)).toBe(0);
    expect(fuoriDallaFascia(30, 5000, true)).toBe(0);
    expect(fuoriDallaFascia(31, 5000, true)).toBe(61);
    expect(fuoriDallaFascia(55, 5000, true)).toBe(61);
    expect(fuoriDallaFascia(60, 5000, true)).toBe(61);
    expect(fuoriDallaFascia(55, 58, true)).toBe(0);                     // 61 oltre il massimo
  });
  it('testata compatta: 0 e ogni valore oltre 60 restano (la testata non cambia)', () => {
    for (const v of [0, 61, 71, 85, 120, 130, 131, 5000]) expect(fuoriDallaFascia(v, 5000, true)).toBe(v);
  });
  it('proprietà: il risultato non cambia mai la testata in modo instabile, da nessuno dei due stati', () => {
    for (const compatta of [false, true]) {
      for (let v = 0; v <= 400; v++) {
        const r = fuoriDallaFascia(v, 5000, compatta);
        // stabili: 0, ≥ 131, e i valori che lasciano la testata com'è (≤ 60 se aperta, > 60 se compatta)
        const stabile = r === 0 || r >= 131 || (compatta ? r > 60 : r <= 60);
        expect(stabile, `${compatta ? 'compatta' : 'aperta'} ${String(v)} → ${String(r)}`).toBe(true);
      }
    }
  });
});

describe('pianoScorrimento', () => {
  it('R1: card sotto, gruppo centrato sotto la testata', () => {
    expect(pianoScorrimento({ x: 17, y: 500, w: 326, h: 87 }, Z360, 196, 1000, 5000, true)).toBe(1334);
  });
  it('R2: card sopra, anche sulla testata velata (figura a 360)', () => {
    expect(pianoScorrimento({ x: 33, y: 700, w: 294, h: 315 }, Z360, 196, 2000, 5000, true)).toBe(2472);
  });
  it('R3: bersaglio troppo alto, se ne mostra la cima (rampa più alta con la Focus Bar)', () => {
    expect(pianoScorrimento({ x: 34, y: 600, w: 294, h: 250 }, Z360FB, 196, 1000, 5000, true)).toBe(1521);
  });
  it('R2 col gap stretto: alla rampa da 239 px mancava 1 px (463 > 462), con gap 8 sta (459) e la card non la copre', () => {
    // yb = max(71, 8 + (462 − 459) / 2 + 196 + 8) = 213,5 → 1000 + 600 − 221,5 = 1378,5 → 1379
    expect(pianoScorrimento({ x: 34, y: 600, w: 294, h: 239 }, Z360FB, 196, 1000, 5000, true)).toBe(1379);
    const b = buco({ x: 34, y: 600 - 379, w: 294, h: 239 }, Z360FB);
    expect(b).not.toBeNull();
    const p = posizionaCard(b, Z360FB, 196);
    expect(p.lato).toBe('sopra');
    expect(p.buco).toEqual(b);
  });
  it('margine verticale ridotto: il buco gonfia di mv in alto e in basso, sempre di 8 ai lati', () => {
    expect(buco({ x: 40, y: 200, w: 100, h: 50 }, Z360, 3)).toEqual({ x: 32, y: 197, w: 116, h: 56 });
    // R1 con mv 3: hb 93, gruppo 301, yb = 71 + (485 − 301) / 2 = 163 → 1000 + 500 − 166 = 1334
    expect(pianoScorrimento({ x: 17, y: 500, w: 326, h: 87 }, Z360, 196, 1000, 5000, true, 3)).toBe(1334);
  });
  it('mai sotto 0, mai oltre il massimo', () => {
    expect(pianoScorrimento({ x: 17, y: 100, w: 326, h: 87 }, Z360, 196, 0, 5000, false)).toBe(0);
    expect(pianoScorrimento({ x: 17, y: 3000, w: 326, h: 87 }, Z360, 196, 4000, 5000, true)).toBe(5000);
  });
  it('mai nella fascia instabile della testata, in nessuna delle tre regole e da nessuno dei due stati', () => {
    for (const h of [40, 87, 239, 315, 600]) {
      for (let y = 0; y <= 900; y += 7) {
        for (const z of [Z360, Z360FB, Z844]) {
          const v = pianoScorrimento({ x: 17, y, w: 326, h }, z, 196, 0, 5000, false);
          expect(v > 60 && v < 131, `aperta h ${String(h)} y ${String(y)} → ${String(v)}`).toBe(false);
          // testata compatta (scrollY 131): mai fra 1 e 60, che la riaprirebbero
          const w = pianoScorrimento({ x: 17, y, w: 326, h }, z, 196, 131, 5000, true);
          expect(w > 0 && w <= 60, `compatta h ${String(h)} y ${String(y)} → ${String(w)}`).toBe(false);
        }
      }
    }
  });
  it('R3 nella fascia: testata compatta, così la cima dell\'hero resta scoperta (360×640, safe area 47/34, Focus Bar)', () => {
    // hero da 203 (227 px) a scrollY 60, card 196: non sta; cima 185 → voluto 60 + 203 − 193 = 70, nella fascia → 131
    const z: Zone = { vw: 360, vh: 640, alto: 55, basso: 436, testata: 177, cimaBuco: 179, fondoBuco: 442 };
    expect(pianoScorrimento({ x: 33, y: 203, w: 294, h: 227 }, z, 196, 60, 5000, false)).toBe(131);
  });
  it('il caso del cancello (trainer passo 3 a 390×664): da 71 a testata compatta il piano voleva 25, ora va a 0', () => {
    // cima 71, lc 577, hb 136, gruppo 344 → yb = 71 + (577 − 344) / 2 = 187,5; 71 + 149,5 − 195,5 = 25
    const z: Zone = { vw: 390, vh: 664, alto: 8, basso: 648, testata: 63, cimaBuco: 65, fondoBuco: 662 };
    const t = { x: 17, y: 149.5, w: 356, h: 120 };
    expect(pianoScorrimento(t, z, 196, 71, 5000, true)).toBe(0);
    expect(pianoScorrimento(t, z, 196, 71, 5000, false)).toBe(25);   // a testata aperta 25 è stabile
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
  it('bersaglio «cima»: in basso se in cima restano almeno 64 px, anche se in alto se ne vedrebbe di più (giro 2, D-T6)', () => {
    // 844×390, hero da 79 a 306 (passo 1): in basso restano 178 − 71 = 107 px di cima (l'anello), in alto 312 − 136 = 176
    const b = { x: 121, y: 71, w: 602, h: 241 };
    expect(posizionaCard(b, Z844, 116).lato).toBe('sovrapposta-alto');
    const p = posizionaCard(b, Z844, 116, true);
    expect(p.lato).toBe('sovrapposta-basso');
    expect(p.y).toBe(306 - 116);
    expect(p.buco).toEqual({ ...b, h: 306 - 116 - 12 - 71 });
  });
  it('bersaglio «cima» con meno di 64 px in cima: il lato che lascia vedere di più', () => {
    // card da 300: visBasso = (556 − 300 − 12) − 200 = 44; visAlto = 540 − 320 = 220
    const b = { x: 9, y: 200, w: 342, h: 340 };
    const p = posizionaCard(b, Z360, 300, true);
    expect(p.lato).toBe('sovrapposta-alto');
    expect(p.buco).toEqual({ ...b, y: 8 + 300 + 12, h: 540 - 320 });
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
