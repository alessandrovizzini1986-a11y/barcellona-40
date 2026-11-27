// Cronometro dei push up a tempo (INV-130, INV-131): calcoli puri.
import { describe, expect, it } from 'vitest';
import { rtVeloce, secondiRT, testoMSS } from '../../src/dominio/rt.ts';

describe('secondiRT', () => {
  it('accumulati + corsa in atto (secondi interi per difetto)', () => {
    expect(secondiRT(undefined, 1000)).toBe(0);
    expect(secondiRT({ reps: null, sec: null, start: null }, 1000)).toBe(0);
    expect(secondiRT({ reps: 30, sec: 30, start: null }, 99_000)).toBe(30);
    expect(secondiRT({ reps: 30, sec: 30, start: 10_000 }, 15_900)).toBe(35);
    expect(secondiRT({ reps: null, sec: null, start: 10_000 }, 70_000)).toBe(60);
  });
});

describe('testoMSS e rtVeloce', () => {
  it('m:ss', () => {
    expect([testoMSS(0), testoMSS(5), testoMSS(60), testoMSS(479), testoMSS(600)]).toEqual(['0:00', '0:05', '1:00', '7:59', '10:00']);
  });
  it('sotto il limite stretto (480 s) e con secondi registrati', () => {
    expect([rtVeloce(479, 480), rtVeloce(480, 480), rtVeloce(0, 480), rtVeloce(1, 480)]).toEqual([true, false, false, true]);
  });
});
