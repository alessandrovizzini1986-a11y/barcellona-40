// esitoSpunta ed esitoMaxSenzaReps (inventario §8.8, INV-089…098, INV-095, INV-116, INV-129): ordine e testi della
// 1.0 (numeri col punto), una sola vibrazione per spunta.
import { describe, expect, it } from 'vitest';
import type { EffettoSpunta, IngressoSpunta, Serie, Sessione } from '../../src/types.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { giornoCorrente } from '../../src/dominio/esercizi.ts';
import { esitoMaxSenzaReps, esitoSpunta } from '../../src/dominio/spunta.ts';
import { S, mulberry32, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, ms } from './aiuti.ts';

const ORA = '2026-11-03T18:00:00';                         // S2, settimana 4, martedì
let n = 0;
const chiusa = (data: string, settimana: number, giorno: string, esercizi: Sessione['esercizi']): Sessione =>
  seduta({ data, settimana, giorno, scheda: 2, esercizi, seme: n++ });
const oggi = (esercizi: Sessione['esercizi'], giorno = 'A'): Sessione =>
  seduta({ data: '2026-11-03', settimana: 4, giorno, scheda: 2, esercizi, chiusa: false, seme: 'oggi' });

function spunta(storico: Sessione[], s: Sessione, exId: string, i: number, extra: Partial<IngressoSpunta> = {}): EffettoSpunta[] {
  const d = dominioSu([...storico, s]);
  const ctx = calcolaContesto(d, ms(ORA), s);
  const g = giornoCorrente(ctx, s.giorno);
  const ex = g?.esercizi.find((e) => e.id === exId);
  const serie = s.esercizi[exId]?.[i];
  if (!g || !ex || !serie) throw new Error('ingresso');
  return esitoSpunta(d, ctx, {
    giorno: g, ex, i, sessione: s, kg: serie.kg, reps: serie.reps, inizioEraVuoto: false, geoConsenso: false, luogoNoto: true,
    focusAperto: false, origine: 'tocco', adesso: ms(ORA), ...extra,
  });
}
const vibrazioni = (e: readonly EffettoSpunta[]): string[] =>
  e.flatMap((x) => (x.tipo === 'vibra' ? [x.firma] : x.tipo === 'festa' && x.firma ? [x.firma] : []));
const hack = (...serie: Serie[]): Sessione['esercizi'] => ({ 'hack-squat': serie });

describe('esitoSpunta: la sequenza della 1.0', () => {
  it('prima spunta: toast d\'inizio, gps (consenso e nessun luogo), vibrazione serie, recupero col nome', () => {
    const s = oggi(hack(S(10, 6)));
    s.inizio = ms(ORA);
    expect(spunta([], s, 'hack-squat', 0, { inizioEraVuoto: true, geoConsenso: true, luogoNoto: false })).toEqual([
      { tipo: 'toast', testo: 'Sessione iniziata alle 18:00 ⏱️', stile: 'good' },
      { tipo: 'gps' },
      { tipo: 'vibra', firma: 'serie' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: false, timer: 'recupero' },
    ]);
    expect(spunta([], s, 'hack-squat', 0, { inizioEraVuoto: true, geoConsenso: true, luogoNoto: true }).some((e) => e.tipo === 'gps')).toBe(false);
  });
  it('1. record di carico: festa 🏆 (pr, 44) + toast pr con Δ a un decimale, nessuna vibrazione serie', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', hack(S(12.5, 6)))];
    expect(spunta(storico, oggi(hack(S(15, 6))), 'hack-squat', 0)).toEqual([
      { tipo: 'festa', icona: '🏆', testo: 'RECORD · Hack squat 15 kg', firma: 'pr', n: 44 },
      { tipo: 'toast', testo: '🏆 Nuovo record: 15 kg (+2.5) su Hack squat', stile: 'pr' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: false, timer: 'recupero' },
    ]);
  });
  it('record degli assistiti (−30 oltre −35), numeri col punto', () => {
    const storico = [chiusa('2026-10-15', 1, 'B', { 'dip-assistiti': [S(-35, 6)] })];
    const e = spunta(storico, oggi({ 'dip-assistiti': [S(-30, 6)] }, 'B'), 'dip-assistiti', 0);
    expect(e[0]).toEqual({ tipo: 'festa', icona: '🏆', testo: 'RECORD · Dip assistiti -30 kg', firma: 'pr', n: 44 });
    expect(e[1]).toEqual({ tipo: 'toast', testo: '🏆 Nuovo record: -30 kg (+5) su Dip assistiti', stile: 'pr' });
  });
  it('nessun record senza storico (la prima volta non è un PR)', () => {
    expect(spunta([], oggi(hack(S(50, 6))), 'hack-squat', 0).some((e) => e.tipo === 'festa')).toBe(false);
  });
  it('2. progresso sulla stessa serie (senza record): vibrazione pr + toast «💥»', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', hack(S(20, 6), S(12.5, 6)))];
    expect(spunta(storico, oggi(hack(S(10, 6, true), S(15, 6))), 'hack-squat', 1)).toEqual([
      { tipo: 'vibra', firma: 'pr' },
      { tipo: 'toast', testo: '💥 +2.5 kg su Hack squat rispetto all\'ultima volta', stile: 'pr' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: false, timer: 'recupero' },
    ]);
  });
  it('2b. record di ripetizioni sulla serie MAX + esercizio finito: una sola vibrazione (pr), niente «✔ completato»', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', hack(S(10, 6), S(10, 6), S(10, 6), S(10, 7)))];
    const e = spunta(storico, oggi(hack(S(10, 6), S(10, 6), S(10, 6), S(10, 12))), 'hack-squat', 3);
    expect(e).toEqual([
      { tipo: 'festa', icona: '🏆', testo: 'RECORD · Hack squat 12 RIP', firma: 'pr', n: 44 },
      { tipo: 'toast', testo: '🏆 Nuovo massimale: 12 rip (+5) su Hack squat', stile: 'pr' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: true, timer: 'recupero' },
    ]);
  });
  it('3. esercizio finito senza feste: vibrazione esercizio + «✔ … completato»; il cavallo col recupero', () => {
    expect(spunta([], oggi(hack(S(10, 6), S(10, 6), S(10, 6), S(10, 5))), 'hack-squat', 3)).toEqual([
      { tipo: 'vibra', firma: 'esercizio' },
      { tipo: 'toast', testo: '✔ Hack squat completato', stile: 'good' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: true, timer: 'recupero' },
    ]);
  });
  it('4. allenamento completato: festa 🎉 (sessione, 60), nessun timer; il record perde la vibrazione (INV-095)', () => {
    const d0 = dominioSu([]);
    const g = giornoCorrente(calcolaContesto(d0, ms(ORA), null), 'A');
    if (!g) throw new Error('A');
    const tutto: Sessione['esercizi'] = Object.fromEntries(g.esercizi.map((e) => [e.id, Array.from({ length: e.serie }, () => S(e.corpo ? null : 10, 8))]));
    tutto['hack-squat'] = [S(10, 6), S(10, 6), S(10, 6), S(30, 9)];
    const storico = [chiusa('2026-10-13', 1, 'A', hack(S(12.5, 6)))];
    const e = spunta(storico, oggi(tutto), 'hack-squat', 3);
    expect(e).toEqual([
      { tipo: 'festa', icona: '🏆', testo: 'RECORD · Hack squat 30 kg', firma: null, n: 44 },
      { tipo: 'toast', testo: '🏆 Nuovo record: 30 kg (+17.5) su Hack squat', stile: 'pr' },
      { tipo: 'festa', icona: '🎉', testo: 'ALLENAMENTO COMPLETATO', firma: 'sessione', n: 60 },
      { tipo: 'toast', testo: '🎉 Tutte le serie fatte: chiudi la sessione e sei a posto', stile: 'goal' },
    ]);
  });
  it('superset, primo esercizio: «⇄ Subito …», nessun timer; in modalità trainer focusIdx sul partner', () => {
    const s = oggi({ 'australian-pull-up': [S(null, 8), S(null, null, false), S(null, null, false)] });
    expect(spunta([], s, 'australian-pull-up', 0, { focusAperto: true })).toEqual([
      { tipo: 'vibra', firma: 'serie' },
      { tipo: 'toast', testo: '⇄ Subito Push up alla sbarra · giro 1 di 3', stile: 'good' },
      { tipo: 'focusIdx', idx: 5 },
    ]);
  });
  it('superset, secondo esercizio: «Giro N fatto · recupero» (rec del secondo); cavallo all\'ultimo giro', () => {
    const s = oggi({ 'australian-pull-up': [S(null, 8), S(null, 8), S(null, 8)], 'push-up-sbarra': [S(null, 8), S(null, 8), S(null, 8)] });
    expect(spunta([], s, 'push-up-sbarra', 1, { focusAperto: true }).slice(2)).toEqual([
      { tipo: 'timer', sec: 90, label: 'Giro 2 fatto · recupero', cavallo: true, timer: 'recupero' },
      { tipo: 'focusIdx', idx: 4 },
    ]);
    // ultimo giro (i + 1 = giri, r.2496): recupero col cavallo, ma niente ritorno al partner
    expect(spunta([], s, 'push-up-sbarra', 2, { focusAperto: true })).toEqual([
      { tipo: 'vibra', firma: 'esercizio' },
      { tipo: 'toast', testo: '✔ Push up alla sbarra completato', stile: 'good' },
      { tipo: 'timer', sec: 90, label: 'Giro 3 fatto · recupero', cavallo: true, timer: 'recupero' },
    ]);
    const meta = oggi({ 'australian-pull-up': [S(null, 8)], 'push-up-sbarra': [S(null, 8)] });
    expect(spunta([], meta, 'push-up-sbarra', 0)).toEqual([
      { tipo: 'vibra', firma: 'serie' },
      { tipo: 'timer', sec: 90, label: 'Giro 1 fatto · recupero', cavallo: false, timer: 'recupero' },
    ]);
  });
  it('plank (INV-129): stessi effetti ma nessun timer (il recupero lo avvia il motore)', () => {
    const s = oggi({ 'leg-curl-mono': [S(15, 12)] });
    const tocco = spunta([], s, 'leg-curl-mono', 0), plank = spunta([], s, 'leg-curl-mono', 0, { origine: 'plank' });
    expect(tocco.some((e) => e.tipo === 'timer')).toBe(true);
    expect(plank).toEqual(tocco.filter((e) => e.tipo !== 'timer'));
  });
  it('rec 0 (primo del superset): nessun timer; record col decimale e «⇄ Subito …» verbatim (§24, numeri col punto)', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', { 'curl-ez': [S(5, 8)] })];
    expect(spunta(storico, oggi({ 'curl-ez': [S(7.5, 8)] }), 'curl-ez', 0)).toEqual([
      { tipo: 'festa', icona: '🏆', testo: 'RECORD · Curl con asta EZ 7.5 kg', firma: 'pr', n: 44 },
      { tipo: 'toast', testo: '🏆 Nuovo record: 7.5 kg (+2.5) su Curl con asta EZ', stile: 'pr' },
      { tipo: 'toast', testo: '⇄ Subito French press con asta EZ · giro 1 di 3', stile: 'good' },
    ]);
  });
});

describe('una sola vibrazione per spunta (INV-095, D-08)', () => {
  it('su 500 spunte casuali: sempre esattamente una firma; le feste senza firma solo sotto una firma più importante', () => {
    const r = mulberry32(95);
    const ids = ['hack-squat', 'chin-up', 'leg-curl-mono', 'distensioni-manubri'];
    const PRIORITA = ['sessione', 'pr', 'esercizio', 'serie'];
    for (let k = 0; k < 500; k++) {
      const id = ids[Math.floor(r() * ids.length)] ?? 'hack-squat';
      const serie = (): Serie => S(Math.floor(r() * 8) * 2.5, 1 + Math.floor(r() * 12), r() < 0.7);
      const storico = [chiusa('2026-10-13', 1, 'A', { [id]: [serie(), serie(), serie(), serie()] }), chiusa('2026-10-20', 2, 'A', { [id]: [serie(), serie(), serie(), serie()] })];
      const s = oggi({ [id]: [serie(), serie(), serie(), serie()] });
      const i = Math.floor(r() * 4);
      const x = s.esercizi[id]?.[i];
      if (!x) continue;
      x.fatta = true;
      const e = spunta(storico, s, id, i);
      const v = vibrazioni(e);
      expect(v).toHaveLength(1);
      expect(e.filter((y) => y.tipo === 'vibra').length).toBeLessThanOrEqual(1);
      const mute = e.filter((y) => y.tipo === 'festa' && y.firma === null);
      if (mute.length) expect(PRIORITA.indexOf(v[0] ?? '')).toBe(0);
    }
  });
});

describe('esitoMaxSenzaReps (INV-089)', () => {
  it('vibrazione annulla, cassetto sulle ripetizioni, toast warn con l\'ultima volta se nota', () => {
    const storico = [chiusa('2026-10-13', 1, 'A', hack(S(10, 6), S(10, 6), S(10, 6), S(10, 9)))];
    expect(esitoMaxSenzaReps(dominioSu(storico), 'hack-squat', 3)).toEqual([
      { tipo: 'vibra', firma: 'annulla' },
      { tipo: 'chiediReps', exId: 'hack-squat', i: 3 },
      { tipo: 'toast', testo: 'Serie MAX: scrivi quante ripetizioni hai fatto (ultima volta 9)', stile: 'warn' },
    ]);
    expect(esitoMaxSenzaReps(dominioSu([]), 'hack-squat', 3)[2]).toEqual({ tipo: 'toast', testo: 'Serie MAX: scrivi quante ripetizioni hai fatto', stile: 'warn' });
  });
});
