// Live PR durante l'inserimento (bp-4 §9.3, §9.4).
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { valutaLive } from '../../src/dominio/live-pr.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, piatto } from './aiuti.ts';

const sed = (id: string, data: string, esercizi: Sessione['esercizi'], chiusa = true): Sessione =>
  seduta({ id, data, settimana: 1, giorno: 'A', scheda: 2, esercizi, chiusa });

describe('valutaLive', () => {
  it('nessun record precedente → nessun badge (la prima volta non è un PR)', () => {
    const d = dominioSu([]);
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 50, 10)).toEqual({
      carico: false, e1rm: false, rip: false, e1rmNuovo: 66.7, e1rmRecord: null, deltaKg: null,
    });
  });
  it('22,5 su record 20 → carico, con il delta', () => {
    const d = dominioSu([sed('a', '2026-10-13', { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] })]);
    const r = valutaLive(d, piatto(d, 'hack-squat'), 0, 22.5, 6);
    expect(r).toMatchObject({ carico: true, deltaKg: 2.5 });
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 20, 6)).toMatchObject({ carico: false, deltaKg: 0 });
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, null, 6)).toMatchObject({ carico: false, deltaKg: null, e1rmNuovo: null });
  });
  it('20×10 contro il record Epley 26,0 (20×9) → e1rm (26,67 > 26,0), senza PR di carico', () => {
    const d = dominioSu([sed('a', '2026-10-13', { 'hack-squat': [S(20, 9)] })]);
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 20, 10)).toEqual({
      carico: false, e1rm: true, rip: false, e1rmNuovo: 26.7, e1rmRecord: 26, deltaKg: 0,
    });
  });
  it('confronto a un decimale: niente falsi PR da rumore', () => {
    const d = dominioSu([sed('a', '2026-10-13', { 'hack-squat': [S(20, 9)] })]);
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 19.5, 10).e1rm).toBe(false);       // 26,0 = 26,0
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 20.03, 9).e1rm).toBe(false);       // 26,039 → 26,0
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 20.1, 9).e1rm).toBe(true);         // 26,13 → 26,1
  });
  it('reps 16: Epley non valido → nessun PR di 1RM', () => {
    const d = dominioSu([sed('a', '2026-10-13', { 'hack-squat': [S(20, 9)] })]);
    expect(valutaLive(d, piatto(d, 'hack-squat'), 0, 20, 16)).toMatchObject({ e1rm: false, e1rmNuovo: null, e1rmRecord: 26 });
  });
  it('assistito −30 su record −35 → carico (meno assistenza)', () => {
    const d = dominioSu([seduta({ id: 'b', data: '2026-10-15', settimana: 1, giorno: 'B', scheda: 2,
      esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6), S(-35, 8)] } })]);
    const r = valutaLive(d, piatto(d, 'dip-assistiti'), 0, -30, 6);
    expect(r).toMatchObject({ carico: true, deltaKg: 5, e1rm: false, e1rmNuovo: null, e1rmRecord: null });
    expect(valutaLive(d, piatto(d, 'dip-assistiti'), 0, -40, 6).carico).toBe(false);
  });
  it('ripetizioni: solo sulla serie MAX e sopra il record di ripetizioni', () => {
    const d = dominioSu([sed('a', '2026-10-13', { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 10)] })]);
    const hack = piatto(d, 'hack-squat');
    expect(hack.target[3]).toMatchObject({ max: true });
    expect(valutaLive(d, hack, 3, 10, 11).rip).toBe(true);
    expect(valutaLive(d, hack, 3, 10, 10).rip).toBe(false);
    expect(valutaLive(d, hack, 0, 10, 11).rip).toBe(false);
    expect(valutaLive(d, hack, 9, 10, 11).rip).toBe(false);                               // indice fuori dal target
  });
  it('contano solo le sedute chiuse: quella in corso non è un record', () => {
    const d = dominioSu([
      sed('a', '2026-10-13', { 'hack-squat': [S(20, 6)] }),
      sed('oggi', '2026-10-20', { 'hack-squat': [S(30, 6)] }, false),
    ]);
    expect(valutaLive(d, piatto(d, 'hack-squat'), 1, 25, 6)).toMatchObject({ carico: true, deltaKg: 5 });
  });
  it('nessuna scrittura: le sedute restano identiche', () => {
    const ss = [sed('a', '2026-10-13', { 'hack-squat': [S(20, 9)] })];
    const prima = JSON.stringify(ss);
    const d = dominioSu(ss);
    valutaLive(d, piatto(d, 'hack-squat'), 0, 40, 10);
    expect(JSON.stringify(ss)).toBe(prima);
  });
});
