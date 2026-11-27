// esitoChiusura (INV-101, C-42): ferma il timer, UN solo obiettivo in ordine d'importanza, toast finale; scheda e
// settimana dalla seduta, non dal Contesto.
import { describe, expect, it } from 'vitest';
import type { EffettoSpunta, Sessione } from '../../src/types.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { esitoChiusura } from '../../src/dominio/chiusura.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, ms } from './aiuti.ts';

let n = 0;
const chiusa = (data: string, settimana: number, giorno: string, esercizi: Sessione['esercizi'], scheda = 2): Sessione =>
  seduta({ data, settimana, giorno, scheda, esercizi, seme: n++ });
/** Chiude `s` (come chiudiSeduta dopo modifica('chiusura')) e calcola gli effetti con il Contesto riletto. */
function chiudi(storico: Sessione[], s: Sessione, adesso: string, volPrec?: number): EffettoSpunta[] {
  const d0 = dominioSu(storico);
  const vp = volPrec ?? d0.record().recordVolume(s.id);
  s.chiusa = true;
  s.fine = ms(adesso);
  s.inizio ??= s.fine;
  const d = dominioSu([...storico, s]);
  return esitoChiusura(d, calcolaContesto(d, ms(adesso), null), { sessione: s, volPrec: vp, adesso: ms(adesso) });
}
const aperta = (data: string, settimana: number, giorno: string, esercizi: Sessione['esercizi'], scheda = 2): Sessione =>
  seduta({ data, settimana, giorno, scheda, esercizi, chiusa: false, seme: 'aperta' + String(n++), inizio: null });
const sotto = { 'hack-squat': [S(10, 6), S(10, 5)] };                     // aderenza 50 %, volume 110
const perfetta = { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] }; // 3×6 + MAX a 10 kg: aderenza 100 %, volume 260
const salvata = (testo: string): EffettoSpunta => ({ tipo: 'toast', testo: 'Sessione salvata · ' + testo, stile: 'good' });

describe('esitoChiusura: un solo obiettivo, in ordine', () => {
  it('seduta perfetta (aderenza 100 %): festa 🎯 (obiettivo, 56) e toast con «🎯 100%»', () => {
    const s = aperta('2026-11-03', 4, 'A', { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] });
    s.inizio = ms('2026-11-03T18:00:00');
    expect(chiudi([chiusa('2026-10-13', 1, 'A', {}), chiusa('2026-10-14', 1, 'B', {})], s, '2026-11-03T19:02:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '🎯', testo: 'SEDUTA PERFETTA · 100% DEI TARGET', firma: 'obiettivo', n: 56 },
      { tipo: 'toast', testo: '🎯 Tutte le serie a target: esattamente quello che c\'era scritto', stile: 'goal' },
      { tipo: 'toast', testo: 'Sessione salvata · 4 serie · 62 min · 🎯 100%', stile: 'good' },
    ]);
  });
  it('settimana piena con streak: «SETTIMANA COMPLETA · 2 DI FILA» e «Settimana 4 completa»', () => {
    const storico = [chiusa('2026-10-27', 3, 'A', sotto), chiusa('2026-10-28', 3, 'B', { 'dip-assistiti': [S(-35, 6)] }),
      chiusa('2026-11-03', 4, 'A', sotto)];
    const s = aperta('2026-11-05', 4, 'B', { 'dip-assistiti': [S(-35, 6), S(-35, 2)] });
    const e = chiudi(storico, s, '2026-11-05T19:00:00');
    expect(e.slice(1, 3)).toEqual([
      { tipo: 'festa', icona: '📅', testo: 'SETTIMANA COMPLETA · 2 DI FILA', firma: 'obiettivo', n: 50 },
      { tipo: 'toast', testo: '📅 Settimana 4 completa: tutti i giorni della scheda fatti', stile: 'goal' },
    ]);
  });
  it('record di volume (> precedente > 0), arrotondato con toLocaleString it-IT (4 cifre senza punto, come Chromium)', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', { 'leg-curl-mono': [S(15, 12)] }), chiusa('2026-10-20', 2, 'A', { 'leg-curl-mono': [S(15, 12)] })];
    const s = aperta('2026-10-27', 3, 'A', { 'leg-curl-mono': [S(100, 12), S(5, 1)] });
    expect(chiudi(storico, s, '2026-11-20T19:00:00').slice(1, 3)).toEqual([
      { tipo: 'festa', icona: '💪', testo: 'RECORD DI VOLUME · 1205 kg', firma: 'volume', n: 50 },
      { tipo: 'toast', testo: '💪 Sessione più pesante di sempre: 1205 kg', stile: 'pr' },
    ]);
  });
  it('traguardo: 1ª sessione «si comincia!»', () => {
    const s = aperta('2026-10-13', 1, 'A', sotto);
    const e = chiudi([], s, '2026-10-13T19:00:00');
    expect(e.slice(1, 3)).toEqual([
      { tipo: 'festa', icona: '🥇', testo: 'ALLENAMENTO N° 1', firma: 'obiettivo', n: 52 },
      { tipo: 'toast', testo: '🥇 Traguardo: 1ª sessione, si comincia!', stile: 'goal' },
    ]);
    expect(e.at(-1)).toEqual({ tipo: 'toast', testo: 'Sessione salvata · 2 serie · 1 min · 🎯 50%', stile: 'good' });
  });
  it('traguardo: 5ª sessione (nSess ≠ 1), senza «si comincia!»', () => {
    const storico = ['2026-10-13', '2026-10-20', '2026-10-27', '2026-11-03'].map((data, k) => chiusa(data, k + 1, 'A', sotto));
    const s = aperta('2026-11-10', 5, 'A', sotto);                       // stesso volume: niente record di volume
    expect(chiudi(storico, s, '2026-11-10T19:00:00').slice(1, 3)).toEqual([
      { tipo: 'festa', icona: '🥇', testo: 'ALLENAMENTO N° 5', firma: 'obiettivo', n: 52 },
      { tipo: 'toast', testo: '🥇 Traguardo: 5ª sessione', stile: 'goal' },
    ]);
  });
  it('ritmo: ≥ 3 sedute chiuse negli ultimi 7 giorni', () => {
    const storico = [chiusa('2026-10-12', 1, 'A', sotto), chiusa('2026-10-13', 1, 'A', sotto)];
    const s = aperta('2026-10-14', 1, 'A', { 'hack-squat': [S(10, 5)] });
    expect(chiudi(storico, s, '2026-10-14T19:00:00').slice(1, 3)).toEqual([
      { tipo: 'festa', icona: '🔥', testo: '3 ALLENAMENTI QUESTA SETTIMANA', firma: 'obiettivo', n: 46 },
      { tipo: 'toast', testo: '🔥 3 allenamenti in 7 giorni: che ritmo', stile: 'goal' },
    ]);
  });
  it('nessun obiettivo: solo la vibrazione sessione; niente «🎯» senza aderenza', () => {
    const storico = [chiusa('2026-09-01', 1, 'A', sotto, 1), chiusa('2026-09-15', 3, 'A', sotto, 1)];
    const s = aperta('2026-10-14', 1, 'A', { 'chin-up': [S(null, 1)] });
    const e = chiudi(storico, s, '2026-10-14T19:00:00');
    expect(e.slice(1)).toEqual([
      { tipo: 'vibra', firma: 'sessione' },
      { tipo: 'toast', testo: 'Sessione salvata · 1 serie · 1 min · 🎯 0%', stile: 'good' },
    ]);
  });
});

// r.2530–2544: la catena if/else if della 1.0. Ogni caso ha veri DUE obiettivi vicini nell'ordine (o tutti): vince il
// primo e gli altri non compaiono; toEqual sulla lista intera.
describe('esitoChiusura: obiettivi in concorrenza, vince il primo', () => {
  it('🎯 batte tutti: perfetta, settimana piena, record di volume, 5ª seduta e 3 in 7 giorni insieme', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', sotto), chiusa('2026-10-20', 2, 'A', sotto),
      chiusa('2026-10-26', 3, 'B', { 'dip-assistiti': [S(-35, 6)] }), chiusa('2026-10-27', 3, 'B', { 'dip-assistiti': [S(-35, 6)] })];
    expect(chiudi(storico, aperta('2026-10-28', 3, 'A', perfetta), '2026-10-28T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '🎯', testo: 'SEDUTA PERFETTA · 100% DEI TARGET', firma: 'obiettivo', n: 56 },
      { tipo: 'toast', testo: '🎯 Tutte le serie a target: esattamente quello che c\'era scritto', stile: 'goal' },
      salvata('4 serie · 1 min · 🎯 100%'),
    ]);
  });
  it('🎯 batte 📅: la seduta perfetta che chiude la settimana', () => {
    const storico = [chiusa('2026-10-13', 1, 'B', { 'dip-assistiti': [S(-35, 6)] })];   // volume 0: niente record
    expect(chiudi(storico, aperta('2026-10-14', 1, 'A', perfetta), '2026-10-14T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '🎯', testo: 'SEDUTA PERFETTA · 100% DEI TARGET', firma: 'obiettivo', n: 56 },
      { tipo: 'toast', testo: '🎯 Tutte le serie a target: esattamente quello che c\'era scritto', stile: 'goal' },
      salvata('4 serie · 1 min · 🎯 100%'),
    ]);
  });
  it('🎯 batte 🥇: la prima seduta chiusa al 100 % non festeggia il traguardo', () => {
    expect(chiudi([], aperta('2026-10-13', 1, 'A', perfetta), '2026-10-13T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '🎯', testo: 'SEDUTA PERFETTA · 100% DEI TARGET', firma: 'obiettivo', n: 56 },
      { tipo: 'toast', testo: '🎯 Tutte le serie a target: esattamente quello che c\'era scritto', stile: 'goal' },
      salvata('4 serie · 1 min · 🎯 100%'),
    ]);
  });
  it('📅 batte 💪: la settimana piena con il record di volume', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', sotto), chiusa('2026-10-20', 2, 'A', sotto)];
    const s = aperta('2026-10-22', 2, 'B', { 'stacchi-rumeni': [S(14, 6), S(14, 6)] });   // volume 168 > 110
    expect(chiudi(storico, s, '2026-10-22T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '📅', testo: 'SETTIMANA COMPLETA', firma: 'obiettivo', n: 50 },
      { tipo: 'toast', testo: '📅 Settimana 2 completa: tutti i giorni della scheda fatti', stile: 'goal' },
      salvata('2 serie · 1 min · 🎯 0%'),
    ]);
  });
  it('📅 batte 🥇: la settimana piena che è anche la 5ª seduta', () => {
    const storico = ['2026-10-13', '2026-10-20', '2026-10-27', '2026-11-03'].map((data, k) => chiusa(data, k + 1, 'A', sotto));
    const s = aperta('2026-11-05', 4, 'B', { 'dip-assistiti': [S(-35, 6), S(-35, 2)] });
    expect(chiudi(storico, s, '2026-11-05T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '📅', testo: 'SETTIMANA COMPLETA', firma: 'obiettivo', n: 50 },
      { tipo: 'toast', testo: '📅 Settimana 4 completa: tutti i giorni della scheda fatti', stile: 'goal' },
      salvata('2 serie · 1 min · 🎯 50%'),
    ]);
  });
  it('💪 batte 🥇: il record di volume alla 10ª seduta', () => {
    const s1 = ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06']
      .map((data, k) => chiusa(data, k + 1, 'A', { 'leg-press': [S(11, 10)] }, 1));          // volume 110, una a settimana
    const s2 = ['2026-10-13', '2026-10-20', '2026-10-27'].map((data, k) => chiusa(data, k + 1, 'A', sotto));
    const s = aperta('2026-11-03', 4, 'A', { ...sotto, 'leg-curl-mono': [S(15, 12)] });    // volume 290
    expect(chiudi([...s1, ...s2], s, '2026-11-03T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '💪', testo: 'RECORD DI VOLUME · 290 kg', firma: 'volume', n: 50 },
      { tipo: 'toast', testo: '💪 Sessione più pesante di sempre: 290 kg', stile: 'pr' },
      salvata('3 serie · 1 min · 🎯 33%'),
    ]);
  });
  it('🥇 batte 🔥: la 5ª seduta è anche la 3ª in 7 giorni', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', sotto), chiusa('2026-10-20', 2, 'A', sotto),
      chiusa('2026-10-26', 3, 'A', sotto), chiusa('2026-10-27', 3, 'A', sotto)];
    expect(chiudi(storico, aperta('2026-10-28', 3, 'A', sotto), '2026-10-28T19:00:00')).toEqual([
      { tipo: 'stopTimer' },
      { tipo: 'festa', icona: '🥇', testo: 'ALLENAMENTO N° 5', firma: 'obiettivo', n: 52 },
      { tipo: 'toast', testo: '🥇 Traguardo: 5ª sessione', stile: 'goal' },
      salvata('2 serie · 1 min · 🎯 50%'),
    ]);
  });
});

describe('C-42: scheda e settimana dalla seduta, MAI dal Contesto', () => {
  it('seduta S1 settimana 6 chiusa dopo mezzanotte (Contesto già su S2 settimana 1): settimana piena di S1', () => {
    const storico = [chiusa('2026-10-09', 6, 'A', { 'leg-press': [S(90, 10)] }, 1)];
    const s = aperta('2026-10-11', 6, 'B', { 'lat-prona': [S(30, 5)] }, 1);
    s.inizio = ms('2026-10-11T23:50:00');
    const e = chiudi(storico, s, '2026-10-12T00:20:00');
    expect(e[1]).toEqual({ tipo: 'festa', icona: '📅', testo: 'SETTIMANA COMPLETA', firma: 'obiettivo', n: 50 });
    expect(e[2]).toEqual({ tipo: 'toast', testo: '📅 Settimana 6 completa: tutti i giorni della scheda fatti', stile: 'goal' });
    expect(e.at(-1)).toMatchObject({ testo: 'Sessione salvata · 1 serie · 30 min · 🎯 0%' });
  });
});
