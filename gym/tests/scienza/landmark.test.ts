// Landmark di volume RP (bp-4 §8): dati con fonte e data, zone ai bordi, serie dirette su S2.
import { describe, expect, it } from 'vitest';
import type { IdRP, Landmark, Sessione } from '../../src/types.ts';
import landmarkJson from '../../src/data/landmark-rp.json';
import { LANDMARK, MUSCOLI_RP, NOMI_RP, ORDINE_RP, serieDirette, testoZona, zonaRP } from '../../src/dominio/landmark.ts';
import { CONTRIBUTI, serieSettimanali } from '../../src/dominio/muscoli.ts';
import { aggiungiGiorni } from '../../src/catalogo/calendario.ts';
import { dominioSu, scheda, sedutaCompleta } from './aiuti.ts';

const RP: readonly IdRP[] = ['quadricipiti', 'femorali', 'glutei', 'dorso', 'pettorali', 'deltoidi-ant', 'deltoidi-lat', 'bicipiti', 'tricipiti', 'addominali'];

describe('data/landmark-rp.json (bp-4 §8.2)', () => {
  const grezzo = landmarkJson as Record<string, Record<string, unknown>>;
  it('i 10 muscoli RP, ognuno con quattro fasce, fonte, data e verificato', () => {
    expect(Object.keys(grezzo)).toEqual(RP);
    for (const [id, lm] of Object.entries(grezzo)) {
      expect(Object.keys(lm).sort(), id).toEqual(['data', 'fonte', 'mav', 'mev', 'mrv', 'mv', 'verificato']);
      for (const k of ['mv', 'mev', 'mav', 'mrv']) {
        const f = lm[k];
        expect(Array.isArray(f) && f.length === 2 && f.every((x) => typeof x === 'number' && x >= 0), id + ' › ' + k).toBe(true);
        const [a, b] = f as [number, number];
        expect(a, id + ' › ' + k).toBeLessThanOrEqual(b);
      }
      expect(lm.fonte, id).toMatch(/^https:\/\/rpstrength\.com\/\S+$/);
      expect(lm.data, id).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(Number.isNaN(new Date(String(lm.data) + 'T12:00').getTime()), id).toBe(false);
      expect(typeof lm.verificato, id).toBe('boolean');
    }
  });
  it('valori della tabella; glutei e deltoidi laterali da verificare', () => {
    const f = (lm: Landmark): string => [lm.mv, lm.mev, lm.mav, lm.mrv].map((x) => x.join('-')).join(' ');
    expect(Object.fromEntries(RP.map((id) => [id, f(LANDMARK[id])]))).toEqual({
      quadricipiti: '2-4 4-6 6-14 14-18', femorali: '0-2 2-4 2-8 8-14', glutei: '2-6 6-8 8-24 24-30',
      dorso: '2-6 6-8 8-20 20-26', pettorali: '2-4 4-6 6-16 16-24', 'deltoidi-ant': '0-2 0-2 4-8 8-12',
      'deltoidi-lat': '2-6 6-8 8-24 24-30', bicipiti: '6-8 8-10 14-20 20-26', tricipiti: '0-4 4-6 6-16 16-20',
      addominali: '0-4 0-4 4-12 12-20',
    });
    expect(RP.filter((id) => !LANDMARK[id].verificato)).toEqual(['glutei', 'deltoidi-lat']);
    expect(Object.isFrozen(LANDMARK.dorso.mav)).toBe(true);
  });
  it('MUSCOLI_RP: dorso = dorsali + dorso alto, addominali = addominali + obliqui, gli altri uno a uno', () => {
    expect(ORDINE_RP).toEqual(RP);
    expect(Object.keys(NOMI_RP)).toEqual(RP);
    expect(MUSCOLI_RP.dorso).toEqual(['dorsali', 'dorso-alto']);
    expect(MUSCOLI_RP.addominali).toEqual(['addominali', 'obliqui']);
    for (const id of RP.filter((x) => x !== 'dorso' && x !== 'addominali')) expect(MUSCOLI_RP[id]).toEqual([id]);
  });
});

describe('zonaRP ai bordi esatti (bp-4 §8.6)', () => {
  it('bicipiti: 7,99 sotto · 8 mev · 14 mav · 20 mav · 26 verso · 26,5 oltre', () => {
    const b = LANDMARK.bicipiti;
    expect([7.99, 8, 13.99, 14, 20, 20.01, 26, 26.5].map((x) => zonaRP(x, b)))
      .toEqual(['sotto-mev', 'mev', 'mev', 'mav', 'mav', 'verso-mrv', 'verso-mrv', 'oltre-mrv']);
  });
  it.each(RP)('%s', (id) => {
    const lm = LANDMARK[id], e = 0.01;
    expect(zonaRP(lm.mev[0] - e, lm)).toBe('sotto-mev');
    if (lm.mev[0] < lm.mav[0]) {
      expect(zonaRP(lm.mev[0], lm)).toBe('mev');
      expect(zonaRP(lm.mav[0] - e, lm)).toBe('mev');
    }
    expect(zonaRP(lm.mav[0], lm)).toBe('mav');
    expect(zonaRP(lm.mav[1], lm)).toBe('mav');
    expect(zonaRP(lm.mav[1] + e, lm)).toBe('verso-mrv');
    expect(zonaRP(lm.mrv[1], lm)).toBe('verso-mrv');
    expect(zonaRP(lm.mrv[1] + e, lm)).toBe('oltre-mrv');
  });
  it('testi neutri (bp-4 §8.5)', () => {
    expect((['sotto-mev', 'mev', 'mav', 'verso-mrv', 'oltre-mrv'] as const).map(testoZona)).toEqual([
      'sotto il minimo indicativo', 'intorno al minimo efficace', 'nella fascia adattiva', 'verso il massimo recuperabile',
      'oltre il massimo indicativo',
    ]);
  });
});

/** Una seduta A e una B in 7 giorni, con tutte le serie del target della settimana w. */
function settimanaCompleta(idScheda: number, w: number): { mappa: ReturnType<typeof serieSettimanali>; sedute: Sessione[] } {
  const d0 = dominioSu([]);
  const inizio = scheda(idScheda).inizio;
  const giorno = (n: number): string => aggiungiGiorni(inizio, (w - 1) * 7 + n);
  const sedute = [sedutaCompleta(d0, idScheda, 'A', w, giorno(1)), sedutaCompleta(d0, idScheda, 'B', w, giorno(3))];
  return { mappa: serieSettimanali(dominioSu(sedute), giorno(6), '7g', null), sedute };
}

describe('serieDirette (bp-4 §8.4)', () => {
  it('S2 completa, settimana 1 = tabella di bp-4 §8.4', () => {
    const r = serieDirette(settimanaCompleta(2, 1).mappa);
    expect(Object.fromEntries(RP.map((id) => [id, r[id].serie]))).toEqual({
      quadricipiti: 7, femorali: 7, glutei: 0, dorso: 13, pettorali: 11, 'deltoidi-ant': 3, 'deltoidi-lat': 0,
      bicipiti: 6, tricipiti: 6, addominali: 0,
    });
    expect(Object.fromEntries(RP.map((id) => [id, r[id].serie ? zonaRP(r[id].serie, LANDMARK[id]) : null]))).toEqual({
      quadricipiti: 'mav', femorali: 'mav', glutei: null, dorso: 'mav', pettorali: 'mav', 'deltoidi-ant': 'mev',
      'deltoidi-lat': null, bicipiti: 'sotto-mev', tricipiti: 'mav', addominali: null,
    });
  });
  it('indirette a parte, con peso ½, una volta per esercizio e riga RP', () => {
    const r = serieDirette(settimanaCompleta(2, 1).mappa);
    expect(r.glutei.indirette).toBe((4 + 4) * 0.5);                   // hack squat e stacchi
    expect(r.bicipiti.indirette).toBe((4 + 3 + 3 + 3) * 0.5);          // chin up, australian, lat monobraccio, rematore
    expect(r.dorso.indirette).toBe(0);                                  // australian e rematore sono già dirette per il dorso
    expect(r['deltoidi-lat'].indirette).toBe(1.5);
    expect(r.dorso.da.map((c) => c.exId).sort()).toEqual(['australian-pull-up', 'chin-up', 'lat-monobraccio', 'rematore-inclinata']);
    expect(r.dorso.da.every((c) => c.peso === 1)).toBe(true);
  });
  it('S1 e S2, tutte le settimane: dirette = somma delle serie del target degli esercizi con primario nella riga', () => {
    for (const idScheda of [1, 2]) {
      for (let w = 1; w <= 6; w++) {
        const { mappa, sedute } = settimanaCompleta(idScheda, w);
        const r = serieDirette(mappa);
        for (const rp of RP) {
          let atteso = 0;
          for (const s of sedute) {
            for (const [id, arr] of Object.entries(s.esercizi)) {
              const c = CONTRIBUTI[id] ?? {};
              if (MUSCOLI_RP[rp].some((m) => c[m] === 1)) atteso += arr.filter((x) => x.fatta).length;
            }
          }
          expect(r[rp].serie, `S${idScheda} sett. ${w} ${rp}`).toBe(atteso);
        }
      }
    }
    expect(serieDirette(settimanaCompleta(1, 1).mappa).quadricipiti.serie).toBe(3 + 3 + 4);   // leg press, leg ext, affondi
  });
  it('gli RT restano fuori anche dalle dirette', () => {
    const { mappa } = settimanaCompleta(1, 1);
    expect(mappa.esclusi.map((x) => x.motivo)).toEqual(['rt']);
    const r = serieDirette(mappa);
    expect(r.pettorali.serie).toBe(4);                                  // chest press; il push up a tempo non conta
  });
});
