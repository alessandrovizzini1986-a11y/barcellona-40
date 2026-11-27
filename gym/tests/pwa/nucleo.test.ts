// Nucleo puro del timer (bp-2 §8.2, T-TM-01…09; INV-120…124, INV-134, N-02, N-11/C-13).
import { describe, expect, it } from 'vitest';
import { COSTANTI } from '../../src/costanti.ts';
import { aggiungi, avvia, canonico, frazione, leggiTimer, testoTempo, valuta } from '../../src/timer/nucleo.ts';
import type { EffettoTimer } from '../../src/timer/nucleo.ts';
import type { StatoTimer } from '../../src/types.ts';

const T0 = new Date('2026-11-20T18:00:00').getTime();
const rec = (sec = 90, extra: Partial<Parameters<typeof avvia>[0]> = {}): StatoTimer =>
  avvia({ sec, label: 'Hack squat', tipo: 'recupero', ora: T0, id: 'id1', ...extra });
const tipi = (e: EffettoTimer[]): string[] => e.map((x) => x.k);
const vis = (ora: number) => ({ ora, visibile: true });

describe('T-TM-01 avvia', () => {
  it('fine = inizio + sec·1000, campi della 1.0 presenti, v 2', () => {
    const t = rec(150);
    expect(t).toMatchObject({ fine: T0 + 150_000, tot: 150, label: 'Hack squat', v: 2, id: 'id1', tipo: 'recupero', inizio: T0 });
    expect(t.beep).toBeUndefined();
    expect(t.dieci).toBeUndefined();
    expect(t.esito).toBeUndefined();
  });
  it('plank con modo/exId/idx (compatibile 1.0); sessId e annuncio conservati', () => {
    const t = avvia({ sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'plank', idx: 1 }, sessId: 's1', ora: T0, id: 'p' });
    expect(t).toMatchObject({ modo: 'plank', exId: 'plank', idx: 1, sessId: 's1', tipo: 'plank' });
    const r = avvia({ sec: 60, label: 'Rampa · Hack', tipo: 'rampa', cavallo: true, ora: T0, id: 'r',
      annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' } });
    expect(r.annuncio).toEqual({ testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' });
    expect(r.cavallo).toBeUndefined();                                // C-18: mai cavallo nella rampa
    expect(rec(90, { cavallo: true }).cavallo).toBe(true);
  });
  it('ancoraggio: inizio dato (recupero dopo un plank scaduto)', () => {
    const t = rec(60, { inizio: T0 - 5000 });
    expect(t.inizio).toBe(T0 - 5000);
    expect(t.fine).toBe(T0 + 55_000);
  });
  it('forma canonica: rileggere ciò che si è scritto dà lo stesso testo', () => {
    const t = avvia({ sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'plank', idx: 0 }, sessId: 's', ora: T0, id: 'x' });
    expect(JSON.stringify(leggiTimer(JSON.stringify(t), T0))).toBe(JSON.stringify(t));
    expect(JSON.stringify(canonico({ ...t, dieci: 1 }))).toBe(JSON.stringify(leggiTimer(JSON.stringify({ ...t, dieci: 1 }), T0)));
  });
});

describe('T-TM-02 testoTempo (ceil, m:ss)', () => {
  it.each([[90_000, '1:30'], [89_001, '1:30'], [89_000, '1:29'], [1, '0:01'], [0, '0:00'], [-500, '0:00'], [600_000, '10:00']])(
    '%i → %s', (ms, atteso) => { expect(testoTempo(ms)).toBe(atteso); });
});

describe('T-TM-03 frazione', () => {
  it('con inizio e senza (timer 1.0: inizio = fine − tot)', () => {
    const t = rec(100);
    expect(frazione(t, T0)).toBe(1);
    expect(frazione(t, T0 + 25_000)).toBeCloseTo(0.75);
    expect(frazione(t, T0 + 200_000)).toBe(0);
    const v1: StatoTimer = { fine: T0 + 50_000, tot: 100, label: 'x' };
    expect(frazione(v1, T0)).toBeCloseTo(0.5);
    expect(frazione({ fine: T0, tot: 0, label: 'x' }, T0)).toBe(0);
  });
});

describe('T-TM-04 avviso dei 10 secondi (INV-122)', () => {
  const t = rec(90);
  const a = (rest: number, x: StatoTimer = t, visibile = true) => valuta(x, { ora: x.fine - rest, visibile });
  it('a 10000 e a 9000 una volta sola', () => {
    const r = a(10_000);
    expect(tipi(r.effetti)).toEqual(['mostra', 'avviso-dieci']);
    expect(r.stato?.dieci).toBe(1);
    expect(tipi(a(9000, r.stato ?? t).effetti)).toEqual(['mostra']);
    expect(tipi(a(9000).effetti)).toEqual(['mostra', 'avviso-dieci']);
  });
  it('non a 10600, non a 8000, non con tot 29, non da nascosta', () => {
    expect(tipi(a(10_600).effetti)).toEqual(['mostra']);
    expect(tipi(a(8000).effetti)).toEqual(['mostra']);
    expect(tipi(a(10_000, rec(29)).effetti)).toEqual(['mostra']);
    expect(a(10_000, t, false).effetti).toEqual([]);
  });
  it('plank: flag per «Dieci secondi, tieni»', () => {
    const p = avvia({ sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'pl', idx: 0 }, ora: T0, id: 'p' });
    expect(a(10_000, p).effetti[1]).toEqual({ k: 'avviso-dieci', plank: true });
    expect(a(10_000).effetti[1]).toEqual({ k: 'avviso-dieci', plank: false });
  });
});

describe('T-TM-05 scadenza viva o persa (INV-123, INV-134, N-02)', () => {
  const t = rec(90);
  it('ritardo 0 e 3000 → viva', () => {
    for (const ritardo of [0, 3000]) {
      const r = valuta(t, vis(t.fine + ritardo));
      expect(tipi(r.effetti)).toEqual(['mostra', 'scadenza-viva']);
      expect(r.stato).toMatchObject({ beep: 1, esito: 'festeggiato' });
      expect(r.effetti[0]).toEqual({ k: 'mostra', restanteMs: 0, frazione: 0, scaduto: true });
    }
  });
  it('ritardo 3001 e 300000 → persa: nessun segnale, stato null, beep 1 sull\'oggetto emesso', () => {
    for (const ritardo of [3001, 300_000]) {
      const r = valuta(t, vis(t.fine + ritardo));
      expect(r.stato).toBeNull();
      expect(tipi(r.effetti)).toEqual(['scadenza-persa', 'chiudi']);
      expect(r.effetti[0]).toMatchObject({ t: { beep: 1, esito: 'perso' } });
    }
  });
  it('da nascosta non decide nulla: si decide al rientro', () => {
    expect(valuta(t, { ora: t.fine + 1000, visibile: false })).toEqual({ stato: t, effetti: [] });
  });
});

describe('T-TM-06 idempotenza', () => {
  it('rivalutare lo stato prodotto alla stessa ora non ripete la scadenza', () => {
    const t = rec(90);
    const r1 = valuta(t, vis(t.fine + 500));
    const r2 = valuta(r1.stato ?? t, vis(t.fine + 500));
    expect(tipi(r2.effetti)).toEqual(['mostra']);
    expect(r2.stato).toBe(r1.stato);
  });
});

describe('T-TM-07 chiusura 10 s dopo lo scadere', () => {
  it('festeggiato a +10000 ancora mostra, a +10001 chiude; un esito perso chiude subito', () => {
    const f: StatoTimer = { ...rec(90), beep: 1, esito: 'festeggiato' };
    expect(tipi(valuta(f, vis(f.fine + 10_000)).effetti)).toEqual(['mostra']);
    expect(valuta(f, vis(f.fine + 10_001))).toEqual({ stato: null, effetti: [{ k: 'chiudi' }] });
    expect(valuta({ ...f, esito: 'perso' }, vis(f.fine + 1))).toEqual({ stato: null, effetti: [{ k: 'chiudi' }] });
  });
});

describe('T-TM-08 aggiungi −15/+15 (D-10)', () => {
  const t = rec(90);
  it('+15 prima dello scadere: fine +15 s, tot ricalcolato, via beep/dieci/esito', () => {
    const r = aggiungi({ ...t, dieci: 1 }, 15, T0 + 30_000);
    expect(r.fine).toBe(t.fine + 15_000);
    expect(r.tot).toBe(105);
    expect(r.dieci).toBeUndefined();
  });
  it('+15 a timer scaduto: riparte un conto di 15 s e i segnali tornano possibili', () => {
    const scad: StatoTimer = { ...t, beep: 1, esito: 'festeggiato', dieci: 1 };
    const r = aggiungi(scad, 15, t.fine + 4000);
    expect(r).toMatchObject({ inizio: t.fine + 4000, fine: t.fine + 19_000, tot: 15 });
    expect(r.beep).toBeUndefined();
    expect(r.esito).toBeUndefined();
    expect(tipi(valuta(r, vis(r.fine)).effetti)).toEqual(['mostra', 'scadenza-viva']);
  });
  it('−15 normale; oltre lo zero → scadenza viva subito; da scaduto non cambia nulla', () => {
    const r = aggiungi(t, -15, T0 + 10_000);
    expect(r.fine).toBe(t.fine - 15_000);
    expect(r.tot).toBe(75);
    const zero = aggiungi(t, -15, t.fine - 8000);
    expect(zero.fine).toBe(t.fine - 8000);
    expect(tipi(valuta(zero, vis(t.fine - 8000)).effetti)).toEqual(['mostra', 'scadenza-viva']);
    const scad: StatoTimer = { ...t, beep: 1, esito: 'festeggiato' };
    expect(aggiungi(scad, -15, t.fine + 1000)).toBe(scad);
  });
  it('timer della 1.0 senza inizio', () => {
    const v1: StatoTimer = { fine: T0 + 60_000, tot: 60, label: 'x' };
    expect(aggiungi(v1, 15, T0).tot).toBe(75);
  });
});

describe('T-TM-09 leggiTimer (anche formato 1.0) e C-13', () => {
  it('JSON rotto, non oggetto, numeri non finiti → null', () => {
    for (const raw of ['{', 'null', '[1]', '"x"', '{"fine":"1","tot":60}', '{"fine":1e999,"tot":60}', '{"fine":1,"tot":null}', '{"fine":1,"tot":-1}']) {
      expect(leggiTimer(raw, T0), raw).toBeNull();
    }
    expect(leggiTimer(null, T0)).toBeNull();
  });
  it('formato 1.0 puro: tipo, inizio e label normalizzati', () => {
    const t = leggiTimer(JSON.stringify({ fine: T0 + 30_000, tot: 60, label: '' }), T0);
    expect(t).toEqual({ fine: T0 + 30_000, tot: 60, label: 'Recupero', tipo: 'recupero', inizio: T0 - 30_000 });
    const p = leggiTimer(JSON.stringify({ fine: T0 + 30_000, tot: 45, label: 'Plank', modo: 'plank', exId: 'pl', idx: 2 }), T0);
    expect(p).toMatchObject({ tipo: 'plank', modo: 'plank', exId: 'pl', idx: 2 });
    expect(leggiTimer(JSON.stringify({ fine: T0, tot: 45, label: 'P', modo: 'plank' }), T0)).toBeNull();   // plank senza esercizio
  });
  it('beep:1 della 1.0 senza esito vale come festeggiato (barra fino a +10 s, nessun segnale)', () => {
    const t = leggiTimer(JSON.stringify({ fine: T0, tot: 60, label: 'x', beep: 1 }), T0 + 2000);
    expect(t?.esito).toBeUndefined();
    expect(tipi(valuta(t as StatoTimer, vis(T0 + 2000)).effetti)).toEqual(['mostra']);
    expect(tipi(valuta(t as StatoTimer, vis(T0 + 10_001)).effetti)).toEqual(['chiudi']);
  });
  it('campi sconosciuti o di tipo sbagliato scartati', () => {
    const t = leggiTimer(JSON.stringify({ fine: T0, tot: 60, label: 'x', cavallo: 'sì', beep: true, intruso: 1, annuncio: { testo: 1 } }), T0);
    expect(t).toEqual({ fine: T0, tot: 60, label: 'x', tipo: 'recupero', inizio: T0 - 60_000 });
  });
  it('salto d\'orologio all\'indietro: il conto non dura più del previsto', () => {
    const t = leggiTimer(JSON.stringify({ fine: T0 + 3600e3, tot: 60, label: 'x' }), T0);
    expect(t?.fine).toBe(T0 + 60_000);
    expect(leggiTimer(JSON.stringify({ fine: T0 + 64_000, tot: 60, label: 'x' }), T0)?.fine).toBe(T0 + 64_000);
  });
  it('C-13: finito da più di 12 h → null (anche un plank di 3 giorni fa)', () => {
    const vecchio = { fine: T0 - 3 * 86_400e3, tot: 45, label: 'Plank', modo: 'plank', exId: 'pl', idx: 0, sessId: 's' };
    expect(leggiTimer(JSON.stringify(vecchio), T0)).toBeNull();
    const limite = { fine: T0 - COSTANTI.finestraRipresaMs, tot: 60, label: 'x' };
    expect(leggiTimer(JSON.stringify(limite), T0)).not.toBeNull();
    expect(leggiTimer(JSON.stringify(limite), T0 + 1)).toBeNull();
  });
});
