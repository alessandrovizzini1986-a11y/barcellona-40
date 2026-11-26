// Catalogo (contratto §3.2): INV-017, 018, 019, 020, 024, 026, 027. Nessuna ipotesi «le schede sono due».
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIG, GUIDA, SCHEDE, catalogo, congela, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import type { EsercizioDef, SchedaDef } from '../../src/types.ts';

const DATI = new URL('../../src/data/', import.meta.url);
const tuttiGliEsercizi = (schede: readonly SchedaDef[]): EsercizioDef[] => schede.flatMap((s) => s.giorni.flatMap((g) => g.esercizi));
const copia = <T>(v: T): T => structuredClone(v);

describe('SCHEDE', () => {
  it('SCHEDE[0] e SCHEDE[1] sono S1 e S2 della 1.0 (INV-017), gli id crescono', () => {
    const [s1, s2] = SCHEDE;
    expect(s1).toMatchObject({ id: 1, nome: 'Scheda 1', obiettivo: 'Primo approccio pull up', sedute: 2,
      inizio: '2026-08-31', fine: '2026-10-11', settimane: 6 });
    expect(s2).toMatchObject({ id: 2, nome: 'Scheda 2', obiettivo: 'Primo approccio pull up', sedute: 2,
      inizio: '2026-10-12', fine: '2026-11-22', settimane: 6 });
    for (let k = 1; k < SCHEDE.length; k++) expect(SCHEDE[k]!.id).toBeGreaterThan(SCHEDE[k - 1]!.id);
  });

  it('una scheda per file scheda-<id>.json, con il nome del file uguale all\'id (C-12)', () => {
    const file = readdirSync(DATI).filter((f) => f.startsWith('scheda-'));
    expect(file.length).toBe(SCHEDE.length);
    for (const f of file) {
      const m = /^scheda-(\d+)\.json$/.exec(f);
      expect(m, f).not.toBeNull();
      const dentro = JSON.parse(readFileSync(new URL(f, DATI), 'utf8')) as { id: unknown };
      expect(dentro.id, f).toBe(Number(m![1]));
    }
  });

  it('riscaldamento e stretching per scheda (INV-019): 8′ + 7′ = 15, stretching 10′', () => {
    const [s1, s2] = SCHEDE;
    expect(s1!.riscaldamento.map((r) => [r.n, r.min])).toEqual([['Aerobico', 8], ['Mobilità', 7]]);
    expect(s1!.riscaldamento[0]!.d).toBe('Cyclette, tapis o ellittica: ritmo in cui sudi ma riesci a parlare.');
    expect(s1!.riscaldamento[1]!.d).toBe('Spalle (circonduzioni e bastone), anche (affondo mobile), caviglie.');
    expect(s2!.riscaldamento.map((r) => [r.n, r.min])).toEqual([['Aerobico', 8], ['Mobilità', 7]]);
    expect(s2!.stretching).toEqual({ min: 10, d: "Dedica 10' allo stretching a fine allenamento." });
    for (const sc of [s1!, s2!]) expect(sc.riscaldamento.reduce((m, r) => m + r.min, 0)).toBe(15);
    expect(s1!.stretching.min).toBe(10);
  });

  it('consigli del trainer solo in S2: 6 frasi (INV-020)', () => {
    expect(SCHEDE[0]!.consigli).toBeUndefined();
    expect(SCHEDE[1]!.consigli).toHaveLength(6);
  });

  it('è congelato in profondità', () => {
    expect(Object.isFrozen(SCHEDE)).toBe(true);
    expect(Object.isFrozen(SCHEDE[1]!.giorni[0]!.esercizi[0])).toBe(true);
    expect(Object.isFrozen(FIG['hack-squat']![0].arm)).toBe(true);
    expect(Object.isFrozen(GUIDA['hack-squat']!.come)).toBe(true);
  });
});

describe('DEF (r.1469–1473)', () => {
  it('30 esercizi in S1 + S2, id unici fra le schede (INV-018)', () => {
    const ids = tuttiGliEsercizi(SCHEDE.slice(0, 2)).map((e) => e.id);
    expect(ids).toHaveLength(30);
    expect(new Set(ids).size).toBe(30);
    const tutti = tuttiGliEsercizi(SCHEDE).map((e) => e.id);
    expect(new Set(tutti).size).toBe(tutti.length);
  });

  it('voce, defById, schedaDiEsercizio come DEF[id], defById, schedaDiEs', () => {
    for (const sc of SCHEDE) {
      for (const g of sc.giorni) {
        for (const e of g.esercizi) {
          expect(catalogo.voce(e.id)).toEqual({ e, sc, g });
          expect(catalogo.defById(e.id)).toBe(e);
          expect(catalogo.schedaDiEsercizio(e.id)).toBe(sc);
        }
      }
    }
    expect(catalogo.voce('non-esiste')).toBeNull();
    expect(catalogo.defById('non-esiste')).toBeNull();
    expect(catalogo.schedaDiEsercizio('non-esiste')).toBeUndefined();
    expect(catalogo.schedaPerId(2)).toBe(SCHEDE[1]);
    expect(catalogo.schedaPerId(999)).toBeUndefined();
    expect(catalogo.schede).toBe(SCHEDE);
    expect(catalogo.fig).toBe(FIG);
    expect(catalogo.guida).toBe(GUIDA);
  });

  it('creaCatalogo lancia se un id si ripete fra schede o giorni', () => {
    const s2 = copia(SCHEDE[1]!);
    const doppione = { ...copia(SCHEDE[1]!), id: 3, inizio: '2026-11-23', fine: '2027-01-03' };
    expect(() => creaCatalogo([s2, doppione], FIG, GUIDA)).toThrow(/ripetuto.*hack-squat/);
    const stessoGiorno = copia(SCHEDE[0]!) as unknown as { giorni: { esercizi: unknown[] }[] };
    stessoGiorno.giorni[1]!.esercizi.push(stessoGiorno.giorni[0]!.esercizi[0]);
    expect(() => creaCatalogo([stessoGiorno as unknown as SchedaDef], FIG, GUIDA)).toThrow(/leg-press/);
    expect(() => creaCatalogo([], FIG, GUIDA)).toThrow();
  });
});

describe('FIG e GUIDA', () => {
  it('16 esercizi di S2, nessuno di S1 (INV-024, INV-026); chiavi nuove ammesse (C-12)', () => {
    const s1 = tuttiGliEsercizi([SCHEDE[0]!]).map((e) => e.id);
    const s2 = tuttiGliEsercizi([SCHEDE[1]!]).map((e) => e.id);
    expect(s2).toHaveLength(16);
    for (const id of s2) {
      expect(Object.hasOwn(FIG, id), id).toBe(true);
      expect(Object.hasOwn(GUIDA, id), id).toBe(true);
      for (const p of FIG[id]!) expect(p).toHaveProperty('h');
      expect(GUIDA[id]!.come).toHaveLength(4);
      expect(GUIDA[id]!.occhio.length).toBeGreaterThanOrEqual(2);
      expect(GUIDA[id]!.occhio.length).toBeLessThanOrEqual(3);
    }
    for (const id of s1) {
      expect(Object.hasOwn(FIG, id), id).toBe(false);
      expect(Object.hasOwn(GUIDA, id), id).toBe(false);
    }
  });
});

describe('schedaPerData = schedaAttiva su una data (INV-027, r.1475–1479)', () => {
  it('bordi: ultimo giorno di S1, primo di S2, prima di S1, dopo S2', () => {
    expect(catalogo.schedaPerData('2026-10-11').id).toBe(1);
    expect(catalogo.schedaPerData('2026-10-12').id).toBe(2);
    expect(catalogo.schedaPerData('2026-08-31').id).toBe(1);
    expect(catalogo.schedaPerData('2026-08-30').id).toBe(1);
    expect(catalogo.schedaPerData('2020-01-01').id).toBe(1);
    expect(catalogo.schedaPerData('2026-11-22').id).toBe(2);
  });

  it('con una scheda in più vince l\'ultima già iniziata', () => {
    const s3 = { ...copia(SCHEDE[1]!), id: 3, inizio: '2026-11-30', fine: '2027-01-10', giorni: [] };
    const cat = creaCatalogo([SCHEDE[0]!, SCHEDE[1]!, s3], FIG, GUIDA);
    expect(cat.schedaPerData('2026-11-25').id).toBe(2);
    expect(cat.schedaPerData('2026-11-30').id).toBe(3);
    expect(cat.schedaPerData('2026-01-01').id).toBe(1);
  });
});

describe('congela', () => {
  it('congela ricorsivamente e restituisce lo stesso oggetto', () => {
    const o = { a: { b: [1, { c: 2 }] } };
    expect(congela(o)).toBe(o);
    expect(Object.isFrozen(o.a.b[1])).toBe(true);
    expect(congela(3)).toBe(3);
  });
});
