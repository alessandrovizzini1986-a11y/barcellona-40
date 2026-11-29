// Cronometro dei blocchi EMOM/AMRAP (dominio/blocco.ts, Scheda 3): minuti, serie da segnare, segnali con la tolleranza
// di 3 s, restante, validazione della chiave salvata.
import { describe, expect, it } from 'vitest';
import {
  daSegnare, finito, leggiBlocco, minutiPassati, restanteMs, segnaliTra, serieDelMinuto, tempo, type StatoBlocco,
} from '../../src/dominio/blocco.ts';

const T0 = new Date('2026-12-01T18:00:00+01:00').getTime();
const emom = (o: Partial<StatoBlocco> = {}): StatoBlocco => ({
  v: 1, tipo: 'emom', giorno: 'B', data: '2026-12-01', ex: ['alzate-laterali-emom', 'curl-hammer'], idx: [0, 0], inizio: T0,
  min: 8, ripRound: 1, rip: 0, segnati: 0, ...o,
});
const amrap = (o: Partial<StatoBlocco> = {}): StatoBlocco => ({ ...emom(), tipo: 'amrap', ex: ['chin-up-fronte-amrap'], idx: [1], min: 10, ...o });

describe('EMOM', () => {
  it('superset alternato: minuti pari al primo esercizio, dispari al secondo, serie che avanzano di una ogni due minuti', () => {
    const b = emom({ idx: [1, 1] });
    expect([0, 1, 2, 3, 7].map((m) => serieDelMinuto(b, m))).toEqual([
      { k: 0, exId: 'alzate-laterali-emom', i: 1 }, { k: 1, exId: 'curl-hammer', i: 1 }, { k: 0, exId: 'alzate-laterali-emom', i: 2 },
      { k: 1, exId: 'curl-hammer', i: 2 }, { k: 1, exId: 'curl-hammer', i: 4 },
    ]);
  });
  it('a ogni minuto finito una serie da segnare, anche quelle passate a pagina nascosta; niente oltre la fine', () => {
    const b = emom();
    expect(daSegnare(b, T0 + 59_999)).toEqual([]);
    expect(daSegnare(b, T0 + 60_000)).toEqual([{ m: 0, k: 0, exId: 'alzate-laterali-emom', i: 0 }]);
    expect(daSegnare(emom({ segnati: 1 }), T0 + 3 * 60_000 + 5).map((x) => x.m)).toEqual([1, 2]);
    expect(daSegnare(b, T0 + 99 * 60_000)).toHaveLength(8);
    expect(minutiPassati(b, T0 - 1000)).toBe(0);
  });
  it('segnali: «minuto» all\'inizio di ogni minuto dopo il primo e «fine»; mai quelli in ritardo di oltre 3 s', () => {
    const b = emom();
    expect(segnaliTra(b, T0 + 59_000, T0 + 60_500)).toEqual([{ k: 'minuto', m: 1 }]);
    expect(segnaliTra(b, T0 + 59_000, T0 + 64_000)).toEqual([]);                       // pagina nascosta: segnale perso
    expect(segnaliTra(b, T0 + 479_000, T0 + 480_100)).toEqual([{ k: 'fine' }]);
    expect(segnaliTra(b, T0 + 60_000, T0 + 61_000)).toEqual([]);                       // non si ripete
  });
  it('restante del minuto in corso; finito a min minuti', () => {
    const b = emom();
    expect(tempo(restanteMs(b, T0 + 15_000))).toBe('0:45');
    expect(finito(b, T0 + 480_000 - 1)).toBe(false);
    expect(finito(b, T0 + 480_000)).toBe(true);
    expect(restanteMs(b, T0 + 500_000)).toBe(0);
  });
});

describe('AMRAP', () => {
  it('avvisi a 60 e 10 secondi dalla fine, poi «fine»; restante del blocco intero; niente serie da segnare a minuti', () => {
    const b = amrap();
    expect(segnaliTra(b, T0 + 539_000, T0 + 540_200)).toEqual([{ k: 'avviso', sec: 60 }]);
    expect(segnaliTra(b, T0 + 589_500, T0 + 590_000)).toEqual([{ k: 'avviso', sec: 10 }]);
    expect(segnaliTra(b, T0 + 599_900, T0 + 600_000)).toEqual([{ k: 'fine' }]);
    expect(tempo(restanteMs(b, T0 + 61_000))).toBe('8:59');
    expect(daSegnare(b, T0 + 300_000)).toEqual([]);
  });
});

describe('chiave salvata', () => {
  it('rilegge lo stato giusto; scarta JSON rotto, forme sbagliate e blocchi vecchi di oltre 12 ore', () => {
    const b = emom({ segnati: 3 });
    expect(leggiBlocco(JSON.stringify(b), T0 + 1000)).toEqual(b);
    expect(leggiBlocco('{rotto', T0)).toBeNull();
    expect(leggiBlocco(null, T0)).toBeNull();
    expect(leggiBlocco(JSON.stringify({ ...b, tipo: 'tabata' }), T0)).toBeNull();
    expect(leggiBlocco(JSON.stringify({ ...b, idx: [0] }), T0)).toBeNull();
    expect(leggiBlocco(JSON.stringify(amrap({ ex: ['a', 'b'], idx: [0, 0] })), T0)).toBeNull();
    expect(leggiBlocco(JSON.stringify(b), T0 + 8 * 60_000 + 12 * 3600_000 + 1)).toBeNull();
    expect(leggiBlocco(JSON.stringify({ ...b, segnati: 99 }), T0)?.segnati).toBe(8);
  });
});
