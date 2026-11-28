// Calcolatore dischi, logica pura (bp-3 §10.2–§10.3, §14.1; C-38): i 12 casi del prototipo proto/dischi.mjs, le
// proprietà su 500 inventari casuali (seme fisso) con la forza bruta sugli inventari piccoli, pesoDaDischi come inverso.
import { describe, expect, it } from 'vitest';
import {
  ATTREZZI, INVENTARIO_INIZIALE, TAGLI, attrezzoPredefinito, calcolaDischi, pesoDaDischi,
} from '../../src/ui/strumenti/dischi-logica.ts';
import { mulberry32 } from '../fabbrica/sintetico.ts';
import { es } from './aiuti.ts';

const PALESTRA = { '25': 4, '20': 4, '15': 4, '10': 6, '5': 6, '2.5': 6, '1.25': 4, '0.5': 0, '0.25': 0 };

describe('i 12 casi del prototipo (bp-3 §10.3)', () => {
  it('hack squat 22,5 per lato → 20 + 2,5', () => { expect(calcolaDischi(22.5, PALESTRA).dischi).toEqual([20, 2.5]); });
  it('EZ 8,75 per lato → 5 + 2,5 + 1,25', () => { expect(calcolaDischi(8.75, PALESTRA).dischi).toEqual([5, 2.5, 1.25]); });
  it('7,5 → 5 + 2,5', () => { expect(calcolaDischi(7.5, PALESTRA).dischi).toEqual([5, 2.5]); });
  it('0 → nessun disco, esatto', () => {
    const r = calcolaDischi(0, PALESTRA);
    expect(r.esatto).toBe(true);
    expect(r.dischi).toEqual([]);
    expect(r.lato).toBe(0);
  });
  it('greedy fallirebbe: 30 con solo 25×2 e 15×4 → 15 + 15', () => { expect(calcolaDischi(30, { '25': 2, '15': 4 }).dischi).toEqual([15, 15]); });
  it('impossibile: 0,5 senza microdischi → sotto null, sopra 1,25', () => {
    const r = calcolaDischi(0.5, PALESTRA);
    expect(r.esatto).toBe(false);
    expect(r.sotto).toBeNull();
    expect(r.sopra?.lato).toBe(1.25);
  });
  it('inventario dispari: 3 pezzi da 20 = 1 coppia', () => {
    const r = calcolaDischi(40, { '20': 3, '10': 2 });
    expect(r.esatto).toBe(false);
    expect(r.sotto?.lato).toBe(30);
    expect(r.sopra).toBeNull();
  });
  it('fuori portata: 300 per lato → solo sotto', () => {
    const r = calcolaDischi(300, PALESTRA);
    expect(r.esatto).toBe(false);
    expect(r.sopra).toBeNull();
    expect(r.sotto?.lato).toBeGreaterThan(0);
  });
  it('arrotondamento al quarto: 8,8 → scarto 0,05', () => { expect(calcolaDischi(8.8, PALESTRA).scartoArrotondamento).toBe(0.05); });
  it('meno dischi a parità: 25 → [25], non [20, 5]', () => { expect(calcolaDischi(25, PALESTRA).dischi).toEqual([25]); });
  it('inverso per lato', () => { expect(pesoDaDischi([20, 2.5], 0, 'per-lato')).toEqual({ valore: 22.5, totale: 45 }); });
  it('inverso totale col bilanciere da 20', () => { expect(pesoDaDischi([20, 2.5], 20, 'totale')).toEqual({ valore: 65, totale: 65 }); });
});

describe('casi di bp-3 §10.3 e limiti', () => {
  it('53,5 con una sola coppia da 0,25 e da 0,5 → non esatto, sotto 53,25, sopra 53,75', () => {
    const inv = { ...PALESTRA, '0.5': 2, '0.25': 2 };
    const r = calcolaDischi(53.5, inv);
    expect(r.esatto).toBe(false);
    expect(r.sotto?.lato).toBe(53.25);
    expect(r.sopra?.lato).toBe(53.75);
  });
  it('obiettivo negativo: non esatto, nessun disco, lato null', () => {
    expect(calcolaDischi(-5, PALESTRA)).toMatchObject({ esatto: false, dischi: [], lato: null, sotto: null, sopra: null });
  });
  it('inventario vuoto: nulla è raggiungibile sopra lo zero', () => {
    const r = calcolaDischi(10, {});
    expect(r).toMatchObject({ esatto: false, sotto: null, sopra: null });
  });
  it('con l\'inventario iniziale (ipotesi da verificare) 22,75 non si fa: 22,5 sotto, 23,75 sopra', () => {
    const r = calcolaDischi(22.75, INVENTARIO_INIZIALE);
    expect(r.esatto).toBe(false);
    expect(r.sotto).toEqual({ dischi: [20, 2.5], lato: 22.5 });
    expect(r.sopra).toEqual({ dischi: [20, 2.5, 1.25], lato: 23.75 });
  });
});

/** Forza bruta: tutte le combinazioni di coppie. */
function tutte(inv: Record<string, number>): { somma: number; n: number }[] {
  const tagli = Object.entries(inv).map(([kg, p]) => ({ u: Math.round(Number(kg) * 4), c: Math.floor(p / 2) })).filter((t) => t.c > 0);
  let out = [{ somma: 0, n: 0 }];
  for (const t of tagli) out = out.flatMap((x) => Array.from({ length: t.c + 1 }, (_, k) => ({ somma: x.somma + k * t.u, n: x.n + k })));
  return out;
}

describe('proprietà su 500 inventari casuali (seme fisso)', () => {
  const caso = mulberry32(20261127);
  const inventari = Array.from({ length: 500 }, (_, k) => {
    const piccolo = k % 2 === 0;               // metà piccoli: confronto con la forza bruta
    const inv: Record<string, number> = {};
    for (const t of TAGLI) inv[String(t.kg)] = Math.floor(caso() * (piccolo ? 5 : 13));
    return { inv, obiettivo: Math.round(caso() * (piccolo ? 60 : 160)) / 4, piccolo };
  });

  it('somma = lato, conteggi ≤ coppie, ordine decrescente, sotto ≤ obiettivo ≤ sopra', () => {
    for (const { inv, obiettivo } of inventari) {
      const r = calcolaDischi(obiettivo, inv);
      for (const sol of [r.esatto ? { dischi: r.dischi, lato: r.lato ?? 0 } : null, r.sotto, r.sopra]) {
        if (!sol) continue;
        expect(sol.dischi.reduce((a, b) => a + Math.round(b * 4), 0) / 4).toBe(sol.lato);
        expect([...sol.dischi].sort((a, b) => b - a)).toEqual(sol.dischi);
        for (const t of TAGLI) {
          expect(sol.dischi.filter((d) => d === t.kg).length).toBeLessThanOrEqual(Math.floor((inv[String(t.kg)] ?? 0) / 2));
        }
      }
      if (r.esatto) expect(r.lato).toBe(obiettivo);
      if (r.sotto) expect(r.sotto.lato).toBeLessThan(obiettivo);
      if (r.sopra) expect(r.sopra.lato).toBeGreaterThan(obiettivo);
    }
  });

  it('forza bruta sugli inventari piccoli: esatto se e solo se raggiungibile, col minimo di dischi; sotto e sopra i più vicini', () => {
    for (const { inv, obiettivo } of inventari.filter((x) => x.piccolo)) {
      const r = calcolaDischi(obiettivo, inv);
      const u = Math.round(obiettivo * 4);
      const combo = tutte(inv);
      const esatte = combo.filter((c) => c.somma === u);
      expect(r.esatto).toBe(esatte.length > 0);
      if (r.esatto) expect(r.dischi.length).toBe(Math.min(...esatte.map((c) => c.n)));
      else {
        const sotto = Math.max(...combo.filter((c) => c.somma <= u).map((c) => c.somma));
        expect(r.sotto?.lato ?? 0).toBe(sotto / 4);
        const sopra = combo.filter((c) => c.somma >= u).map((c) => c.somma);
        expect(r.sopra?.lato ?? null).toBe(sopra.length ? Math.min(...sopra) / 4 : null);
      }
    }
  });

  it('pesoDaDischi inverso di calcolaDischi: per ogni soluzione esatta pesoDaDischi(dischi) = obiettivo', () => {
    let esatte = 0;
    for (const { inv, obiettivo } of inventari) {
      const r = calcolaDischi(obiettivo, inv);
      if (!r.esatto) continue;
      esatte++;
      expect(pesoDaDischi(r.dischi, 0, 'per-lato').valore).toBe(obiettivo);
      expect(pesoDaDischi(r.dischi, 20, 'per-lato')).toEqual({ valore: obiettivo, totale: 20 + 2 * obiettivo });
      expect(pesoDaDischi(r.dischi, 20, 'totale')).toEqual({ valore: 20 + 2 * obiettivo, totale: 20 + 2 * obiettivo });
      expect(pesoDaDischi(r.dischi, 7.5, 'totale').valore).toBe(7.5 + 2 * obiettivo);
    }
    expect(esatte).toBeGreaterThan(100);
  });
});

describe('pesoDaDischi in unità di 0,25 kg', () => {
  it('niente virgola mobile accumulata: dieci dischi da 0,25 e da 1,25', () => {
    expect(pesoDaDischi(new Array<number>(10).fill(0.25), 0, 'per-lato')).toEqual({ valore: 2.5, totale: 5 });
    expect(pesoDaDischi([1.25, 1.25, 1.25], 15, 'totale')).toEqual({ valore: 22.5, totale: 22.5 });
    expect(pesoDaDischi([0.25, 0.5, 1.25], 0, 'per-lato').valore).toBe(2);
  });
  it('lo scenario «Componi» del contratto: due coppie da 20 e una da 1,25 → 41,25 per lato', () => {
    expect(pesoDaDischi([20, 20, 1.25], 0, 'per-lato')).toEqual({ valore: 41.25, totale: 82.5 });
    expect(pesoDaDischi([20, 20, 1.25], 20, 'per-lato')).toEqual({ valore: 41.25, totale: 102.5 });
  });
  it('nessun disco: il valore è la base (totale) o 0 (per lato)', () => {
    expect(pesoDaDischi([], 20, 'totale')).toEqual({ valore: 20, totale: 20 });
    expect(pesoDaDischi([], 0, 'per-lato')).toEqual({ valore: 0, totale: 0 });
  });
});

describe('tagli, attrezzi, inventario iniziale (bp-3 §10.2)', () => {
  it('9 tagli dal più pesante; solo 25/20/15 dalla regola IPF', () => {
    expect(TAGLI.map((t) => t.kg)).toEqual([25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25]);
    expect(TAGLI.filter((t) => t.fonte === 'IPF').map((t) => t.kg)).toEqual([25, 20, 15]);
    expect(TAGLI.map((t) => t.colore)).toEqual(['rosso', 'blu', 'giallo', 'verde', 'bianco', 'nero', 'cromo', 'cromo', 'cromo']);
  });
  it('attrezzi: basi e modificabilità', () => {
    expect(ATTREZZI['bilanciere-20']).toEqual({ nome: 'Bilanciere olimpico', base: 20, baseModificabile: false });
    expect(ATTREZZI['asta-ez'].baseModificabile).toBe(true);
    expect(ATTREZZI.macchina.base).toBe(0);
  });
  it('inventario iniziale: pezzi singoli, chiavi come String(kg), interi 0–40 (validazione di bp-1)', () => {
    expect(Object.keys(INVENTARIO_INIZIALE).sort()).toEqual(TAGLI.map((t) => String(t.kg)).sort());
    for (const n of Object.values(INVENTARIO_INIZIALE)) expect(Number.isInteger(n) && n >= 0 && n <= 40).toBe(true);
  });
  it('attrezzoPredefinito: hack squat → macchina, curl e french press EZ → asta EZ, altrimenti bilanciere 20', () => {
    expect(attrezzoPredefinito(es('hack-squat'))).toBe('macchina');
    expect(attrezzoPredefinito(es('curl-ez'))).toBe('asta-ez');
    expect(attrezzoPredefinito(es('french-press-ez'))).toBe('asta-ez');
    expect(attrezzoPredefinito(es('leg-press'))).toBe('bilanciere-20');
    expect(attrezzoPredefinito({ ...es('leg-press'), attrezzo: 'Bilanciere e rack' })).toBe('bilanciere-20');
  });
});
