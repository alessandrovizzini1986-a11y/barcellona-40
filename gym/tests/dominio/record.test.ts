// Record e seduta precedente (INV-067, INV-111…113, INV-170, bp-4 §9.1–9.2, §9.4).
import { describe, expect, it } from 'vitest';
import type { EsercizioPiatto, Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { confrontaPrec, precedenteSerie, sedutaPrecedente, ultimaSerie } from '../../src/dominio/record.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu } from './aiuti.ts';

const sed = (id: string, data: string, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ data, settimana: 1, giorno: 'A', scheda: 2, esercizi, id }), ...extra });
const piatto = (id: string): EsercizioPiatto => {
  const e = catalogo.defById(id);
  if (!e) throw new Error(id);
  return dominioSu([]).appiattisci(e, 1);
};

describe('recordCarico, recordRip, recordVolume (INV-111…113)', () => {
  const ss = [
    sed('a', '2026-10-13', { 'hack-squat': [S(10, 6), S(12.5, 6), S(30, 6, false), S(10, 9)] }),
    sed('b', '2026-10-15', { 'hack-squat': [S(12.5, 6), S(12.5, 6), S(12.5, 6), S(12.5, 11)] }),
    sed('c', '2026-10-20', { 'hack-squat': [S(20, 6), S(null, 6)] }, { chiusa: false }),
    sed('d', '2026-10-22', { 'dip-assistiti': [S(-35, 6), S(-30, 6)], 'hack-squat': [S(null, 4)] }),
  ];
  const r = dominioSu(ss).record();
  it('carico: massimo delle serie fatte con kg delle sedute chiuse; esclusione O(1) col «secondo»', () => {
    expect(r.recordCarico('hack-squat')).toBe(12.5);
    expect(r.recordCarico('hack-squat', 'b')).toBe(12.5);
    expect(r.recordCarico('hack-squat', 'a')).toBe(12.5);
    expect(r.recordCarico('dip-assistiti')).toBe(-30);                 // meno assistenza
    expect(r.recordCarico('dip-assistiti', 'd')).toBeNull();
    expect(r.recordCarico('leg-press')).toBeNull();
    expect(r.es('hack-squat').kg).toEqual({ v: 12.5, id: 'a', secondo: 12.5 });
  });
  it('rip: solo le serie MAX della settimana di quella seduta; null per esercizi sconosciuti', () => {
    expect(r.recordRip('hack-squat')).toBe(11);
    expect(r.recordRip('hack-squat', 'b')).toBe(9);
    expect(r.recordRip('chin-up')).toBeNull();
    expect(r.recordRip('non-esiste')).toBeNull();
  });
  it('volume: massimo per seduta chiusa, 0 se nessuna', () => {
    expect(r.recordVolume()).toBe(12.5 * 6 * 3 + 12.5 * 11);
    expect(r.recordVolume('b')).toBe(10 * 6 + 12.5 * 6 + 10 * 9);
    expect(dominioSu([]).record().recordVolume()).toBe(0);
    expect(dominioSu([ss[0] as Sessione]).record().recordVolume('a')).toBe(0);
  });
  it('es(): 1RM stimato (Epley valido) e seduta precedente', () => {
    expect(r.es('hack-squat').e1rm).toEqual({ v: 12.5 * (1 + 11 / 30), id: 'b' });
    expect(r.es('hack-squat').precedente?.id).toBe('d');
    expect(r.es('non-esiste')).toEqual({ kg: null, ripMax: null, e1rm: null, precedente: null });
  });
});

describe('due definizioni di «prima» (INV-170)', () => {
  const s0 = sed('s0', '2026-10-20', { 'dip-assistiti': [S(-30, 6)] }, { inizio: new Date('2026-10-20T19:00').getTime() });
  const s1 = sed('s1', '2026-10-20', { 'dip-assistiti': [S(-35, 6)] }, { inizio: new Date('2026-10-20T18:00').getTime() });
  const s2 = sed('s2', '2026-10-21', { 'dip-assistiti': [S(-40, 6)] });
  const r = dominioSu([s0, s1, s2]).record();
  it('primaPerEsito: data ≤, a prescindere dall\'ora; primaPerCompilata: esclude lo stesso giorno iniziato dopo', () => {
    expect(r.primaPerEsito('dip-assistiti', s1)).toBe(-30);
    expect(r.primaPerCompilata('dip-assistiti', s1)).toBeNull();
    expect(r.primaPerCompilata('dip-assistiti', s0)).toBe(-35);
    expect(r.primaPerEsito('dip-assistiti', s2)).toBe(-30);
    expect(r.primaPerEsito('hack-squat', s2)).toBeNull();
  });
});

describe('ultima volta (INV-067) e seduta precedente in linea (bp-4 §9.1)', () => {
  const vecchia = sed('v', '2026-10-13', { 'hack-squat': [S(10, 6), S(10, 7), S(10, 8)] });
  const vuota = sed('w', '2026-10-15', { 'hack-squat': [S(null, null), S(12, 5, false)] });
  const d = dominioSu([vecchia, vuota]);
  it('si salta la seduta con sole serie vuote; ultimaSerie fa il clamp min(idx, len−1)', () => {
    expect(sedutaPrecedente(d, 'hack-squat')?.id).toBe('v');
    expect(ultimaSerie(d, 'hack-squat', 1)).toEqual(S(10, 7));
    expect(ultimaSerie(d, 'hack-squat', 3)).toEqual(S(10, 8));
    expect(ultimaSerie(d, 'leg-press', 0)).toBeNull();
  });
  it('precedenteSerie: indice esatto (4ª oggi, 3 allora → null); serie non fatta allora → null', () => {
    expect(precedenteSerie(d, 'hack-squat', 2)).toEqual(S(10, 8));
    expect(precedenteSerie(d, 'hack-squat', 3)).toBeNull();
    const d2 = dominioSu([sed('x', '2026-10-13', { 'hack-squat': [S(10, 6), S(12, 5, false)] })]);
    expect(precedenteSerie(d2, 'hack-squat', 1)).toBeNull();
    expect(precedenteSerie(d2, 'chin-up', 0)).toBeNull();
  });
  it('sedutaPrecedente con escludiId', () => {
    const d3 = dominioSu([vecchia, sed('z', '2026-10-17', { 'hack-squat': [S(15, 6)] })]);
    expect(sedutaPrecedente(d3, 'hack-squat')?.id).toBe('z');
    expect(sedutaPrecedente(d3, 'hack-squat', 'z')?.id).toBe('v');
    expect(sedutaPrecedente(d3, 'hack-squat', 'v')?.id).toBe('z');
  });
});

describe('confrontaPrec (bp-4 §9.4)', () => {
  it('assistiti: −30 contro −35 è «su»; doppio nel testo con la virgola', () => {
    expect(confrontaPrec(piatto('dip-assistiti'), S(-35, 6), -30, 6)).toEqual({ testo: 'prima assist. 35 × 6', dKg: 5, dRip: 0, segno: 'su' });
    expect(confrontaPrec(piatto('hack-squat'), S(17.5, 10), 17.5, 10)).toEqual({ testo: 'prima 17,5+17,5 × 10', dKg: 0, dRip: 0, segno: 'uguale' });
    expect(confrontaPrec(piatto('hack-squat'), S(17.5, 10), 15, 12)).toMatchObject({ dKg: -2.5, segno: 'giu' });
    expect(confrontaPrec(piatto('hack-squat'), S(17.5, 10), 17.5, 12)).toMatchObject({ dRip: 2, segno: 'su' });
  });
  it('tempo in secondi («35″»), corpo libero in ripetizioni, nessun precedente', () => {
    expect(confrontaPrec(piatto('plank'), S(0, 35), 0, 30)).toEqual({ testo: 'prima 35″', dKg: null, dRip: -5, segno: 'giu' });
    expect(confrontaPrec(piatto('chin-up'), S(null, 4), null, 4)).toEqual({ testo: 'prima 4 rip', dKg: null, dRip: 0, segno: 'uguale' });
    expect(confrontaPrec(piatto('hack-squat'), null, 10, 6)).toEqual({ testo: '', dKg: null, dRip: null, segno: null });
    expect(confrontaPrec(piatto('hack-squat'), S(10, null), null, null)).toMatchObject({ testo: 'prima 10+10 × —', segno: null });
  });
  it('serie MAX (bp-4 §9.1): «prima max 10», stessi delta; senza `max` il testo di sempre', () => {
    expect(confrontaPrec(piatto('lat-prona'), S(30, 10), 30, 12, true)).toEqual({ testo: 'prima max 10', dKg: 0, dRip: 2, segno: 'su' });
    expect(confrontaPrec(piatto('lat-prona'), S(30, 10), 30, 12)).toEqual({ testo: 'prima 30 × 10', dKg: 0, dRip: 2, segno: 'su' });
    expect(confrontaPrec(piatto('hack-squat'), S(10, null), 10, null, true)).toMatchObject({ testo: 'prima max —', segno: 'uguale' });
  });
});
