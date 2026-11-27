// esitoEs, valoreProg, punteggio, segnaliFatica (INV-154, INV-160, INV-161): casi limite con i numeri.
import { describe, expect, it } from 'vitest';
import type { EsercizioDef, Rir, Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { esitoEs, punteggio, segnaliFatica, valoreProg } from '../../src/dominio/esiti.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, htmlDaSegnale } from './aiuti.ts';

const def = (id: string): EsercizioDef => {
  const e = catalogo.defById(id);
  if (!e) throw new Error(id);
  return e;
};
const s2 = catalogo.schedaPerId(2);
if (!s2) throw new Error('S2');
let n = 0;
const sed = (data: string, settimana: number, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ data, settimana, giorno: 'A', scheda: 2, esercizi, seme: n++ }), ...extra });
const ORA = '2026-11-20T18:00:00';

describe('esitoEs (INV-154)', () => {
  it('RT e sconosciuti → null', () => {
    const d = dominioSu([]), ctx = contestoA(d, ORA), s = sed('2026-10-13', 1, {});
    expect(esitoEs(d, ctx, s, 'push-up-ginocchia')).toBeNull();
    expect(esitoEs(d, ctx, s, 'non-esiste')).toBeNull();
  });
  it('skip, part, down (kg e reps contano entrambi), up', () => {
    const d = dominioSu([]), ctx = contestoA(d, ORA);
    const e = (es: Sessione['esercizi'], id: string) => esitoEs(d, ctx, sed('2026-10-20', 2, es), id);
    expect(e({}, 'leg-ext-mono')).toMatchObject({ cls: 'skip', fatte: 0, tot: 3, txt: '' });
    expect(e({ 'leg-ext-mono': [S(20, 11)] }, 'leg-ext-mono')).toMatchObject({ cls: 'part', fatte: 1, tot: 3 });
    expect(e({ 'leg-ext-mono': [S(19, 10), S(22.5, 9), S(25, 7)] }, 'leg-ext-mono')).toMatchObject({ cls: 'down', down: 2, up: 0 });
    expect(e({ 'leg-ext-mono': [S(20, 12), S(22.5, 9), S(25, 7)] }, 'leg-ext-mono')).toMatchObject({ cls: 'up', up: 1, down: 0, txt: '20×12 · 22.5×9 · 25×7' });
    expect(e({ 'push-down-corda': [S(12.5, 10), S(12.5, 9), S(12.5, 8)] }, 'push-down-corda')).toMatchObject({ cls: 'ok', up: 0, down: 0 });
  });
  it('maxR contro la serie MAX dell\'ultima seduta chiusa con data PRECEDENTE', () => {
    const prima = sed('2026-10-13', 1, { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] });
    const stessoGiorno = sed('2026-10-20', 2, { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 20)] });
    // in settimana 2 il target è 12,5 (max 8 in settimana 1)
    const oggi = sed('2026-10-20', 2, { 'hack-squat': [S(12.5, 6), S(12.5, 6), S(12.5, 6), S(12.5, 9)] }, { rir: { 'hack-squat': 1 } });
    const d = dominioSu([prima, stessoGiorno, oggi]);
    expect(esitoEs(d, contestoA(d, ORA), oggi, 'hack-squat')).toEqual({
      id: 'hack-squat', fatte: 4, tot: 4, cls: 'up', up: 0, down: 0, txt: '3× 12.5+12.5×6 · 12.5+12.5×9', maxR: 9, maxPrima: 8, pr: true, rir: 1,
    });
  });
  it('pr: oltre tutte le chiuse con data ≤ (stesso giorno compreso), mai per gli assistiti', () => {
    const a = sed('2026-10-13', 1, { 'leg-curl-mono': [S(15, 12)], 'dip-assistiti': [S(-35, 6)] });
    const b = sed('2026-10-20', 2, { 'leg-curl-mono': [S(17.5, 12)], 'dip-assistiti': [S(-30, 6)] });
    const d = dominioSu([a, b]), ctx = contestoA(d, ORA);
    expect(esitoEs(d, ctx, b, 'leg-curl-mono')?.pr).toBe(true);
    expect(esitoEs(d, ctx, b, 'dip-assistiti')?.pr).toBe(false);
    expect(esitoEs(d, ctx, a, 'leg-curl-mono')?.pr).toBe(false);
    expect(esitoEs(d, ctx, a, 'leg-curl-mono')?.rir).toBeNull();
  });
  it('tempo: secondi sotto/sopra il target', () => {
    const d = dominioSu([]), ctx = contestoA(d, ORA);
    const s = seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { plank: [S(0, 35), S(0, 30), S(0, 25)] } });
    expect(esitoEs(d, ctx, s, 'plank')).toMatchObject({ cls: 'down', up: 1, down: 1, txt: '35" · 30" · 25"' });
  });
});

describe('valoreProg e punteggio (INV-161)', () => {
  const s = (es: Sessione['esercizi']) => sed('2026-10-13', 1, es);
  it('assistiti: max kg; altrimenti max 1RM stimato; altrimenti max reps; niente fatto → null', () => {
    expect(valoreProg(s({ 'dip-assistiti': [S(-35, 8), S(-30, 4)] }), def('dip-assistiti'))).toBe(-30);
    expect(valoreProg(s({ 'leg-curl-mono': [S(15, 12), S(20, 8)] }), def('leg-curl-mono'))).toBeCloseTo(25.333, 3);
    expect(valoreProg(s({ 'chin-up': [S(null, 4), S(null, 6)] }), def('chin-up'))).toBe(6);
    expect(valoreProg(s({ 'chin-up': [S(null, 4, false)] }), def('chin-up'))).toBeNull();
  });
  it('punteggio degli assistiti: kgMax·100 + reps massime a quel kg; tutti kg null → −Infinity', () => {
    expect(punteggio(s({ 'dip-assistiti': [S(-35, 10), S(-35, 8), S(-40, 12)] }), def('dip-assistiti'))).toBe(-3500 + 10);
    expect(punteggio(s({ 'dip-assistiti': [S(null, 10)] }), def('dip-assistiti'))).toBe(-Infinity);
    expect(punteggio(s({ 'leg-curl-mono': [S(15, 12)] }), def('leg-curl-mono'))).toBe(21);
  });
});

describe('segnaliFatica (INV-160): solo osservazioni', () => {
  const serie = (kg: number, rir?: Rir) => sed('2026-10-13', 1, { 'leg-curl-mono': [S(kg, 10)] }, rir === undefined ? {} : { rir: { 'leg-curl-mono': rir } });
  const segnali = (mie: Sessione[]) => {
    const d = dominioSu(mie);
    return segnaliFatica(d, contestoA(d, ORA), s2, mie).map(htmlDaSegnale);
  };
  it('stallo: ≥ 4 valori e max degli ultimi 3 ≤ il 4° dall\'ultimo (pareggio esatto compreso)', () => {
    expect(segnali([serie(20), serie(18), serie(19), serie(20)])).toContain('<b>Leg curl monogamba in piedi</b>: fermo da 3 sedute → valuta scarico o variante');
    expect(segnali([serie(20), serie(18), serie(19), serie(20.5)]).some((t) => t.includes('fermo'))).toBe(false);
    expect(segnali([serie(18), serie(19), serie(20)]).some((t) => t.includes('fermo'))).toBe(false);
  });
  it('cedimento: RIR 0 in ≥ 2 delle ultime 3; RIR assente non conta', () => {
    expect(segnali([serie(10, 0), serie(11, 2), serie(12, 0)])).toContain('<b>Leg curl monogamba in piedi</b>: a cedimento (RIR 0) in 2 delle ultime 3 sedute → fatica');
    expect(segnali([serie(10, 0), serie(11), serie(12, 1), serie(13, 0)]).some((t) => t.includes('cedimento'))).toBe(false);
  });
  it('aderenza: ultime 2 sotto l\'80% → scarico; dato strutturato con nome e id', () => {
    const sotto = (kg: number) => sed('2026-10-20', 2, { 'leg-ext-mono': [S(kg, 5), S(kg, 5), S(kg, 5)] });
    const d = dominioSu([sotto(30), sotto(31)]);
    const x = segnaliFatica(d, contestoA(d, ORA), s2, d.sessioni());
    expect(x).toContainEqual({ tipo: 'aderenza', exId: null, nome: null, testo: 'Ultime 2 sedute sotto l\'80% a target → valuta una settimana di scarico' });
    const st = segnaliFatica(dominioSu([]), contestoA(dominioSu([]), ORA), s2, [serie(20), serie(18), serie(19), serie(20)]);
    expect(st[0]).toEqual({ tipo: 'stallo', exId: 'leg-curl-mono', nome: 'Leg curl monogamba in piedi', testo: ': fermo da 3 sedute → valuta scarico o variante' });
  });
  it('nessun segnale', () => {
    expect(segnali([])).toEqual([]);
  });
});
