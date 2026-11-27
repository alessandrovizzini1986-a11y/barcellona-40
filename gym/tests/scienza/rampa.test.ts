// Rampa di riscaldamento (bp-4 §7.3, §7.6): tabella, esclusioni, arrotondamento, proprietà, consigliata su S2.
import { describe, expect, it } from 'vitest';
import type { EsercizioPiatto, Rampa, SchedaDef } from '../../src/types.ts';
import { FIG, GUIDA, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import {
  PROTOCOLLI, RAMPA_REC_TRA_PASSI_S, arrotondaRampa, generaRampa, lavoroDiRiferimento, protocolloPer, rampaConsigliata,
} from '../../src/dominio/rampa.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, piatto, scheda } from './aiuti.ts';

const d = dominioSu([]);
const hack = piatto(d, 'hack-squat'), stacchi = piatto(d, 'stacchi-rumeni'), dist = piatto(d, 'distensioni-manubri');
const ez = piatto(d, 'curl-ez'), macchina = piatto(d, 'leg-ext-mono');
const testo = (r: Rampa): string => r.passi.map((p) => String(p.kg) + '×' + String(p.rip)).join(' · ');

describe('protocolli e costanti (bp-4 §7.2)', () => {
  it('tre protocolli, recupero 60 s fra i passi', () => {
    expect(PROTOCOLLI).toEqual({ pesante: [[0.5, 8], [0.7, 4], [0.85, 2]], medio: [[0.5, 8], [0.75, 3]], leggero: [[0.5, 6]] });
    expect(RAMPA_REC_TRA_PASSI_S).toBe(60);
    expect(Object.isFrozen(PROTOCOLLI)).toBe(true);
  });
  it('protocolloPer: ≤ 6 rip o progressione → pesante; 7–10 medio; ≥ 11 leggero', () => {
    expect([1, 6, 7, 10, 11, 20].map((r) => protocolloPer(r, false))).toEqual(['pesante', 'pesante', 'medio', 'medio', 'leggero', 'leggero']);
    expect(protocolloPer(12, true)).toBe('pesante');
  });
});

describe('tabella di bp-4 §7.3 (11 righe)', () => {
  const casi: readonly [string, EsercizioPiatto, number, number, Rampa['protocollo'], string][] = [
    ['hack squat 20+20 × 6', hack, 20, 6, 'pesante', '10×6 · 15×4 · 17.5×2'],
    ['hack squat 22,5+22,5 × 6 (11,25 → 12,5)', hack, 22.5, 6, 'pesante', '12.5×6 · 15×4 · 20×2'],
    ['hack squat 10+10 × 6 (8,5 → 7,5 doppione)', hack, 10, 6, 'pesante', '5×6 · 7.5×4'],
    ['hack squat 12,5+12,5 × 6', hack, 12.5, 6, 'pesante', '7.5×6 · 10×4'],
    ['stacchi rumeni 20+20 × 6', stacchi, 20, 6, 'pesante', '10×6 · 14×4 · 18×2'],
    ['stacchi rumeni 16+16 × 6', stacchi, 16, 6, 'pesante', '8×6 · 12×4 · 14×2'],
    ['distensioni 18+18 × 4', dist, 18, 4, 'pesante', '10×4 · 12×4 · 16×2'],
    ['curl EZ 7,5+7,5 × 8 (5,625 → 6,25)', ez, 7.5, 8, 'medio', '3.75×8 · 6.25×3'],
    ['macchina 27,5 × 6', macchina, 27.5, 6, 'pesante', '15×6 · 20×4 · 22.5×2'],
    ['macchina 20 × 10', macchina, 20, 10, 'medio', '10×8 · 15×3'],
    ['macchina 15 × 12', macchina, 15, 12, 'leggero', '7.5×6'],
  ];
  it.each(casi)('%s', (_n, ex, lavoro, rip, protocollo, atteso) => {
    const r = generaRampa(ex, lavoro, rip);
    expect(testo(r)).toBe(atteso);
    expect(r.protocollo).toBe(protocollo);
    expect(r.motivo).toBeNull();
    expect(r.lavoro).toBe(lavoro);
  });
  it('i pct dei passi sono quelli del protocollo (un doppione tolto non sposta gli altri)', () => {
    expect(generaRampa(hack, 20, 6).passi.map((p) => p.pct)).toEqual([0.5, 0.7, 0.85]);
    expect(generaRampa(hack, 10, 6).passi.map((p) => p.pct)).toEqual([0.5, 0.7]);
  });
});

describe('esclusioni (bp-4 §7.3 punto 1–2)', () => {
  it('assistiti, corpo libero, tempo, RT, lavoro nullo o ≤ 0 → non-applicabile', () => {
    const dip = piatto(d, 'dip-assistiti'), chin = piatto(d, 'chin-up'), plank = piatto(d, 'plank'), rt = piatto(d, 'push-up-ginocchia');
    for (const [ex, kg] of [[dip, -35], [chin, 10], [plank, 30], [rt, 20], [hack, null], [hack, 0], [hack, -5]] as const) {
      const r = generaRampa(ex, kg, 6);
      expect(r).toMatchObject({ passi: [], protocollo: null, motivo: 'non-applicabile' });
    }
    expect(generaRampa(hack, null, 6).lavoro).toBe(0);
  });
  it('troppo-leggero sotto 2 passi', () => {
    expect(generaRampa(macchina, 4, 8)).toMatchObject({ passi: [], protocollo: null, motivo: 'troppo-leggero', lavoro: 4 });
    expect(generaRampa(dist, 3.9, 6).motivo).toBe('troppo-leggero');
    expect(generaRampa(dist, 4, 6).motivo).toBeNull();
  });
  it('base: default target, altrimenti quella passata', () => {
    expect(generaRampa(hack, 20, 6).base).toBe('target');
    expect(generaRampa(hack, 20, 6, undefined, 'scritto').base).toBe('scritto');
  });
});

describe('arrotondaRampa', () => {
  it('mai uguale o sopra il lavoro; 0 ammesso solo per i dischi', () => {
    expect(arrotondaRampa(19.9, 2.5, 20, 0)).toBe(17.5);
    expect(arrotondaRampa(20, 2.5, 20, 0)).toBe(17.5);
    expect(arrotondaRampa(0.4, 2.5, 20, 0)).toBe(0);
    expect(arrotondaRampa(0.4, 2, 20, 2)).toBeNull();
    expect(arrotondaRampa(11.25, 2.5, 22.5, 0)).toBe(12.5);          // metà verso l'alto
    expect(arrotondaRampa(5.625, 1.25, 7.5, 0)).toBe(6.25);
    expect(arrotondaRampa(21, 2.5, 21, 2.5)).toBe(20);               // lavoro non multiplo del passo
  });
});

describe('vincolo dei dischi (bp-4 §7.3 punto 4)', () => {
  it('si usa il carico componibile sotto; se non c\'è il passo si toglie', () => {
    const soloPari = (kg: number): number | null => (kg >= 10 ? Math.floor(kg / 5) * 5 : null);
    expect(testo(generaRampa(hack, 20, 6, soloPari))).toBe('10×6 · 15×4');            // 17,5 → 15: doppione, tolto
    expect(testo(generaRampa(macchina, 27.5, 6, (kg) => kg - 2.5))).toBe('12.5×6 · 17.5×4 · 20×2');
    expect(generaRampa(macchina, 27.5, 6, () => null)).toMatchObject({ passi: [], motivo: 'troppo-leggero', protocollo: 'pesante' });
  });
});

describe('proprietà (bp-4 §7.6)', () => {
  it('per ogni lavoro in [2·passo, 200] a passi di 0,25 e ogni protocollo: crescenti, sotto il lavoro, multipli del passo, rip ≤ max(2, ripLavoro)', () => {
    let casi = 0;
    for (const ex of [hack, dist, ez, macchina]) {
      const minimo = ex.doppio === 'lato' ? 0 : ex.passo;
      for (const ripLavoro of [3, 6, 8, 10, 12, 15]) {
        for (let lavoro = 2 * ex.passo; lavoro <= 200; lavoro += 0.25) {
          const r = generaRampa(ex, lavoro, ripLavoro);
          casi++;
          expect(r.motivo).toBeNull();
          expect(r.passi.length).toBeGreaterThan(0);
          r.passi.forEach((p, k) => {
            expect(p.kg).toBeLessThan(lavoro);
            expect(p.kg).toBeGreaterThanOrEqual(minimo);
            expect(Math.abs(p.kg / ex.passo - Math.round(p.kg / ex.passo))).toBeLessThan(1e-9);
            expect(p.rip).toBeLessThanOrEqual(Math.max(2, ripLavoro));
            if (k > 0) expect(p.kg).toBeGreaterThan(r.passi[k - 1]?.kg ?? Infinity);
          });
        }
      }
    }
    expect(casi).toBeGreaterThan(18_000);
  });
  it('l\'hack squat (progressione a max) è sempre pesante, la macchina segue le ripetizioni', () => {
    expect(generaRampa(hack, 40, 12).protocollo).toBe('pesante');
    expect(generaRampa(macchina, 40, 12).protocollo).toBe('leggero');
  });
  it('la forma «n serie uguali + max» senza prog non basta: conta prog del catalogo (Scheda 3 finta)', () => {
    const s3: SchedaDef = {
      id: 3, nome: 'Scheda 3', obiettivo: 'Prova', sedute: 2, inizio: '2026-11-23', fine: '2027-01-03', settimane: 6,
      riscaldamento: [], stretching: { min: 5, d: 'Allungamento' },
      giorni: [{ id: 'A', nome: 'Giorno A', esercizi: [
        { id: 'panca-y', n: 'Panca', gruppo: 'petto', rec: 90, recTxt: '1:30', tipo: 'carico', w: [[[30, 8], [30, 8], [30, 'max']]] },
      ] }],
    };
    const panca = piatto(dominioSu([], creaCatalogo([scheda(1), scheda(2), s3], FIG, GUIDA)), 'panca-y');
    expect(panca.target).toHaveLength(3);
    const r = generaRampa(panca, 30, 8);
    expect(r.protocollo).toBe('medio');
    expect(testo(r)).toBe('15×8 · 22.5×3');
  });
});

describe('lavoroDiRiferimento (INV-078: scritto → target → ultima volta)', () => {
  const s = (kg: number | null, reps: number | null): ReturnType<typeof seduta> =>
    seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(kg, reps, false)] }, chiusa: false });
  it('target senza seduta né precedente', () => {
    expect(lavoroDiRiferimento(hack, null, null)).toEqual({ kg: 10, rip: 6, base: 'target' });
  });
  it('scritto vince sul target', () => {
    expect(lavoroDiRiferimento(hack, s(12.5, null), null)).toEqual({ kg: 12.5, rip: 6, base: 'scritto' });
    expect(lavoroDiRiferimento(hack, s(null, 5), S(20, 9))).toEqual({ kg: 10, rip: 5, base: 'target' });
  });
  it('senza carico nel target: l\'ultima volta, altrimenti niente (base target)', () => {
    const chin = piatto(d, 'chin-up');
    expect(lavoroDiRiferimento(chin, null, S(5, 3))).toEqual({ kg: 5, rip: 3, base: 'ultima' });
    expect(lavoroDiRiferimento(chin, null, null)).toEqual({ kg: null, rip: 3, base: 'target' });
  });
});

describe('rampaConsigliata su S2 (bp-4 §7.3, §7.6)', () => {
  const consigliate = (w: number, sessione: ReturnType<typeof seduta> | null = null): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    for (const g of d.schedaSettimana(w, scheda(2)).giorni) {
      out[g.id] = g.esercizi.filter((ex) => {
        const rif = lavoroDiRiferimento(ex, sessione, null);
        return rampaConsigliata(g, ex, generaRampa(ex, rif.kg, rif.rip), sessione);
      }).map((ex) => ex.id);
    }
    return out;
  };
  it('settimane 1–3: hack squat e distensioni per A, stacchi rumeni per B', () => {
    for (const w of [1, 2, 3]) expect(consigliate(w)).toEqual({ A: ['hack-squat', 'distensioni-manubri'], B: ['stacchi-rumeni'] });
  });
  it('settimana 4: anche i monoarticolari con la 1ª serie a ≤ 6 rip, se primi del loro muscolo nel giorno', () => {
    expect(consigliate(4)).toEqual({
      A: ['hack-squat', 'leg-curl-mono', 'distensioni-manubri'], B: ['stacchi-rumeni', 'leg-ext-mono', 'lat-monobraccio'],
    });
  });
  it('non si apre più dopo la 1ª serie di lavoro fatta, né in superset, né senza protocollo pesante', () => {
    const g = d.schedaSettimana(1, scheda(2)).giorni[0];
    if (!g) throw new Error('giorno A');
    const r = generaRampa(hack, 10, 6);
    const fatta = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] }, chiusa: false });
    const nonFatta = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6, false)] }, chiusa: false });
    expect(rampaConsigliata(g, hack, r, nonFatta)).toBe(true);
    expect(rampaConsigliata(g, hack, r, fatta)).toBe(false);
    expect(rampaConsigliata(g, hack, generaRampa(hack, 40, 12, () => null), null)).toBe(false);   // nessun passo
    const gB = d.schedaSettimana(1, scheda(2)).giorni[1];
    if (!gB) throw new Error('giorno B');
    const spalle = piatto(d, 'shoulder-press');
    expect(spalle.ss).not.toBe('');
    expect(rampaConsigliata(gB, spalle, generaRampa(spalle, 12, 6), null)).toBe(false);
    expect(rampaConsigliata(g, ez, generaRampa(ez, 7.5, 8), null)).toBe(false);                 // medio
  });
});
