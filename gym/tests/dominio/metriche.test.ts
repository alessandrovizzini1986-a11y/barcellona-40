// Metriche (INV-052…058, INV-153): gruppi, volume, aderenza, progresso della scheda, 1RM stimato.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import {
  GRUPPI, aderenza, chiuseConSerie, e1rm, gruppoDi, progressoDi, progressoScheda, settimanaPiena, statSessione, volSerie,
  volumeGruppi,
} from '../../src/dominio/metriche.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, ms } from './aiuti.ts';

const s2 = catalogo.schedaPerId(2);
if (!s2) throw new Error('S2');
const sed = (data: string, settimana: number, giorno: string, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ data, settimana, giorno, scheda: 2, esercizi, seme: giorno + data }), ...extra });

describe('gruppi (INV-054)', () => {
  it('nomi e colori della 1.0', () => {
    expect(Object.entries(GRUPPI).map(([k, g]) => [k, g.nome, g.colore])).toEqual([
      ['gambe', 'Gambe', '--c1'], ['dorso', 'Dorso', '--c2'], ['petto', 'Petto', '--c3'],
      ['spalle', 'Spalle', '--c4'], ['braccia', 'Braccia', '--c5'], ['core', 'Core', '--c6'],
    ]);
  });
  it('gruppoDi: campo valido, poi regex su nome + note nell\'ordine core, gambe, …; default core', () => {
    expect(gruppoDi({ gruppo: 'petto', nome: 'Squat' })).toBe('petto');
    expect(gruppoDi({ gruppo: 'toString', nome: 'Squat bulgaro' })).toBe('gambe');
    expect(gruppoDi({ nome: 'Plank con leg raise' })).toBe('core');
    expect(gruppoDi({ nome: 'Rematore', note: '' })).toBe('dorso');
    expect(gruppoDi({ nome: 'Lat' })).toBe('dorso');
    expect(gruppoDi({ nome: 'Boh' })).toBe('core');
    expect(gruppoDi(null)).toBe('core');
    for (const sc of catalogo.schede) for (const g of sc.giorni) for (const e of g.esercizi) expect(gruppoDi({ gruppo: e.gruppo })).toBe(e.gruppo);
  });
});

describe('volume (INV-055…058)', () => {
  it('volSerie: kg × reps solo con kg > 0 e reps > 0', () => {
    expect([volSerie(S(14, 6)), volSerie(S(-35, 8)), volSerie(S(0, 40)), volSerie(S(null, 8)), volSerie(S(20, null)), volSerie(S(20, 0))])
      .toEqual([84, 0, 0, 0, 0, 0]);
  });
  it('statSessione: serie fatte e volume (le non fatte e gli RT non contano)', () => {
    const s = sed('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6), S(10, 6, false)], 'chin-up': [S(null, 4)] },
      { rt: { 'push-up-ginocchia': { reps: 40, sec: 300, start: null } } });
    expect(statSessione(s)).toEqual({ serie: 2, vol: 60 });
  });
  it('volumeGruppi: sedute chiuse con data T12:00 ≥ adesso − giorni; 0 = tutto; aperte escluse', () => {
    const d = dominioSu([
      sed('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6)], 'distensioni-manubri': [S(14, 6)] }),
      sed('2026-11-10', 5, 'A', { 'hack-squat': [S(20, 6), S(20, 6, false)] }),
      sed('2026-11-11', 5, 'B', { 'hack-squat': [S(30, 6)] }, { chiusa: false }),
      sed('2026-11-12', 5, 'B', { 'sconosciuto-curl': [S(5, 10)] }),
    ]);
    const adesso = ms('2026-11-20T18:00:00');
    const v28 = volumeGruppi(d, 28, adesso), tutto = volumeGruppi(d, 0, adesso);
    expect(v28.gambe).toEqual({ vol: 120, serie: 1 });
    expect(v28.braccia).toEqual({ vol: 50, serie: 1 });
    expect(v28.petto).toEqual({ vol: 0, serie: 0 });
    expect(tutto.gambe).toEqual({ vol: 180, serie: 2 });
    expect(tutto.petto).toEqual({ vol: 84, serie: 1 });
    expect(Object.keys(tutto)).toEqual(['gambe', 'dorso', 'petto', 'spalle', 'braccia', 'core']);
  });
});

describe('aderenza (INV-052)', () => {
  it('target della settimana DELLA seduta; serie non fatte non pesano; assistiti: meno assistenza va bene', () => {
    const d = dominioSu([]);
    const s = sed('2026-10-20', 2, 'B', {
      'leg-ext-mono': [S(20, 11), S(22.5, 8), S(25, 7, false), S(30, 9)],   // ok, sotto (8 < 9), non fatta, extra → ultimo target (25×7) ok
      'dip-assistiti': [S(-30, 6), S(-40, 6), S(-35, 6), S(-35, 1)],         // ok, assistenza in più, ok, max fatta
    });
    expect(aderenza(d, s)).toEqual({ ok: 5, tot: 7, pct: 71 });
  });
  it('tempo: secondi ≥ target; RT: conta se sec > 0, ok se reps ≥ targetRT; nessuna serie → pct null', () => {
    const d = dominioSu([]);
    const s1 = seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { plank: [S(0, 30), S(0, 25)] },
      rt: { 'push-up-ginocchia': { reps: 30, sec: 400, start: null }, 'lat-prona': { reps: 99, sec: 10, start: null } } });
    expect(aderenza(d, s1)).toEqual({ ok: 2, tot: 4, pct: 50 });
    expect(aderenza(d, sed('2026-10-13', 1, 'A', {}))).toEqual({ ok: 0, tot: 0, pct: null });
    expect(aderenza(d, sed('2026-10-13', 1, 'A', { 'non-esiste': [S(1, 1)] }))).toEqual({ ok: 0, tot: 0, pct: null });
  });
  it('serie MAX: basta averla fatta con reps > 0; kg null nella serie non va bene se il target ha un carico', () => {
    const d = dominioSu([]);
    const s = sed('2026-10-13', 1, 'A', { 'hack-squat': [S(null, 6), S(10, 6), S(10, 6), S(10, 0)] });
    expect(aderenza(d, s)).toEqual({ ok: 2, tot: 4, pct: 50 });
  });
});

describe('progresso della scheda (INV-053) e settimana piena', () => {
  const settimana = (w: number, data: string): Sessione[] => [
    sed(data, w, 'A', { 'hack-squat': [S(10, 6)] }), sed(data, w, 'B', { 'dip-assistiti': [S(-35, 6)] }),
  ];
  it('previste 12, fatte con serie, settimane piene e streak da SETT (se piena) o da SETT−1', () => {
    const ss = [...settimana(1, '2026-10-13'), ...settimana(2, '2026-10-20'), sed('2026-10-27', 3, 'A', { 'hack-squat': [S(10, 6)] }),
      sed('2026-10-28', 3, 'B', { 'dip-assistiti': [S(-35, 6, false)] }), ...settimana(4, '2026-11-03')];
    const d = dominioSu(ss);
    expect(progressoScheda(d, contestoA(d, '2026-11-03T20:00:00'))).toEqual({ previste: 12, fatte: 7, pct: 58, piene: 3, streak: 1 });
    expect(progressoDi(d, s2, 3)).toMatchObject({ streak: 2 });
    expect(progressoDi(d, s2, 2)).toMatchObject({ streak: 2 });
    expect(settimanaPiena(d, s2, 2)).toBe(true);
    expect(settimanaPiena(d, s2, 3)).toBe(false);
    expect(chiuseConSerie(d)).toHaveLength(7);
  });
});

describe('e1rm (INV-153)', () => {
  it('Epley con kg > 0 e 0 < r ≤ 15', () => {
    expect(e1rm(100, 10)).toBeCloseTo(133.333, 3);
    expect([e1rm(100, 16), e1rm(-35, 8), e1rm(0, 8), e1rm(null, 8), e1rm(20, 0), e1rm(20, null)]).toEqual([null, null, null, null, null, null]);
    expect(e1rm(20, 15)).toBe(30);
  });
});
