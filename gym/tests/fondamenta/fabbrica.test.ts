// Fabbrica sintetica (contratto §7.2, bp-4 §12, C-31), Storage finto e orologio finto: gli strumenti degli altri test.
import { describe, expect, it } from 'vitest';
import { settimanaDi } from '../../src/catalogo/calendario.ts';
import { SCHEDE, catalogo } from '../../src/catalogo/catalogo.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { S, mulberry32, ordina, scenarioA, scenarioB, scenarioC, seduta, stato, statoV3, storiaCasuale } from '../fabbrica/sintetico.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

describe('sintetico', () => {
  it('mulberry32 è deterministico e in [0, 1)', () => {
    const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
    const sa = Array.from({ length: 100 }, a), sb = Array.from({ length: 100 }, b);
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(Array.from({ length: 100 }, c));
    expect(sa.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('seduta: id, 18:00 locali, un\'ora, chiusa', () => {
    const s = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] } });
    expect(s).toEqual({
      id: '2026-10-13-A', data: '2026-10-13', giorno: 'A', scheda: 2, settimana: 1, chiusa: true,
      inizio: new Date(2026, 9, 13, 18).getTime(), fine: new Date(2026, 9, 13, 19).getTime(),
      esercizi: { 'hack-squat': [{ kg: 10, reps: 6, fatta: true }] },
    });
    expect(seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: {}, inizio: null, seme: 7 }))
      .toMatchObject({ id: '2026-10-13-7', inizio: null, fine: null });
  });

  it('storiaCasuale: deterministica, id unici, date e settimane coerenti con la scheda', () => {
    const a = storiaCasuale(1, 200, SCHEDE), b = storiaCasuale(1, 200, SCHEDE);
    expect(a).toEqual(b);
    expect(storiaCasuale(2, 200, SCHEDE)).not.toEqual(a);
    expect(new Set(a.map((s) => s.id)).size).toBe(200);
    for (const s of a) {
      const sc = catalogo.schedaPerId(s.scheda)!;
      expect(s.data >= sc.inizio && s.data <= sc.fine, s.id).toBe(true);
      expect(settimanaDi(s.data, sc), s.id).toBe(s.settimana);
      for (const id of [...Object.keys(s.esercizi), ...Object.keys(s.rt ?? {})]) expect(catalogo.schedaDiEsercizio(id)?.id, id).toBe(s.scheda);
    }
  });

  it('C-31: circa una seduta su 10 ha la data di un\'altra e inizio null', () => {
    const storia = storiaCasuale(5, 1000, SCHEDE);
    const collisioni = storia.filter((s) => s.inizio === null);
    expect(collisioni.length).toBeGreaterThan(50);
    expect(collisioni.length).toBeLessThan(150);
    for (const c of collisioni) expect(storia.some((s) => s !== c && s.data === c.data)).toBe(true);
  });

  it('stato ordina come r.1617, stabile a parità di (data, inizio ?? 0); statoV3 lascia l\'ordine', () => {
    const x = seduta({ data: '2026-10-20', settimana: 2, giorno: 'B', scheda: 2, esercizi: {}, inizio: null, id: 'x' });
    const y = seduta({ data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: {}, inizio: null, id: 'y' });
    const z = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: {}, id: 'z' });
    expect(stato([y, x, z]).sessioni.map((s) => s.id)).toEqual(['z', 'y', 'x']);
    expect(stato([x, y, z]).sessioni.map((s) => s.id)).toEqual(['z', 'x', 'y']);
    expect(stato([])).toEqual({ v: 4, sessioni: [], luoghi: [], pref: { geo: null }, note: {}, resoconti: {}, quarantena: [] });
    const v3 = statoV3([y, x], { luoghi: [{ id: 'l1', nome: 'Palestra di prova' }] });
    expect(v3).toMatchObject({ v: 3, resoconto: '', scheda: { id: 2, giorni: [] }, luoghi: [{ id: 'l1' }] });
    expect(v3.sessioni).toEqual([y, x]);
    expect(ordina([y, x, z])).toEqual([z, y, x]);
  });

  it('scenari A, B, C di bp-4 §12 (S2, ordinati, nessun campo libero)', () => {
    const tutti = [scenarioA(), scenarioB(), scenarioC()];
    expect(tutti.map((s) => [s.nome, s.ora, s.sessioni.length])).toEqual([
      ['A', '2026-11-10T18:00:00', 8], ['B', '2026-11-20T18:00:00', 9], ['C', '2026-11-20T18:00:00', 5],
    ]);
    for (const sc of tutti) {
      expect(ordina(sc.sessioni)).toEqual(sc.sessioni);
      for (const s of sc.sessioni) {
        expect(s.scheda).toBe(2);
        expect(settimanaDi(s.data, SCHEDE[1]!)).toBe(s.settimana);
        expect(s).not.toHaveProperty('note');
        expect(s).not.toHaveProperty('luogoId');
      }
    }
    const a = scenarioA().sessioni;
    expect(a.find((s) => s.data === '2026-11-03')!.esercizi['hack-squat']).toEqual([S(15, 6), S(15, 6), S(15, 6), S(17.5, 9)]);
    expect(scenarioC().sessioni[1]!.esercizi['dip-assistiti']![3]).toEqual(S(-30, 9));
  });
});

describe('storage-finto', () => {
  it('Storage in memoria con spie', () => {
    const st = creaStorageFinto({ gym_v1: '{}' });
    expect(st.getItem('gym_v1')).toBe('{}');
    st.setItem('a', '1');
    expect(st.length).toBe(2);
    expect(st.key(1)).toBe('a');
    st.removeItem('gym_v1');
    expect(st.getItem('gym_v1')).toBeNull();
    expect(st.dati()).toEqual({ a: '1' });
    st.clear();
    expect(st.length).toBe(0);
    expect(st.chiamate.map((c) => c.metodo)).toEqual(['getItem', 'setItem', 'key', 'removeItem', 'getItem', 'clear']);
    expect(st.chiamate[1]).toEqual({ metodo: 'setItem', chiave: 'a', valore: '1' });
  });
  it('quota: QuotaExceededError e nulla cambia; la riscrittura di una chiave conta una volta', () => {
    const st = creaStorageFinto({}, { quota: 10 });
    st.setItem('k', '123456789');
    st.setItem('k', '12345678');
    expect(() => { st.setItem('k2', 'x'); }).toThrow(expect.objectContaining({ name: 'QuotaExceededError' }) as Error);
    expect(st.dati()).toEqual({ k: '12345678' });
    st.impostaQuota(null);
    st.setItem('k2', 'x'.repeat(1000));
    expect(st.length).toBe(2);
  });
});

describe('orologio-finto', () => {
  it('esegue i timeout in ordine di scadenza e di inserimento, anche quelli pianificati durante avanza', () => {
    const o = creaOrologioFinto(1000);
    const visti: string[] = [];
    o.pianifica(() => { visti.push('b@' + String(o.ora())); }, 200);
    o.pianifica(() => {
      visti.push('a@' + String(o.ora()));
      o.pianifica(() => { visti.push('c@' + String(o.ora())); }, 50);
    }, 100);
    o.pianifica(() => { visti.push('b2@' + String(o.ora())); }, 200);
    const h = o.pianifica(() => { visti.push('mai'); }, 10);
    o.annulla(h);
    expect(o.pendenti()).toBe(3);
    o.avanza(149);
    expect(visti).toEqual(['a@1100']);
    expect(o.ora()).toBe(1149);
    o.avanza(1000);
    expect(visti).toEqual(['a@1100', 'c@1150', 'b@1200', 'b2@1200']);
    expect(o.ora()).toBe(2149);
    expect(o.pendenti()).toBe(0);
  });
  it('ritardo negativo = 0; imposta salta senza eseguire; parte da una data locale', () => {
    const o = creaOrologioFinto('2026-11-20T18:00:00');
    expect(o.ora()).toBe(new Date(2026, 10, 20, 18).getTime());
    let n = 0;
    o.pianifica(() => { n++; }, -5);
    o.imposta(o.ora() + 1e6);
    expect(n).toBe(0);
    o.avanza(0);
    expect(n).toBe(1);
  });
});
