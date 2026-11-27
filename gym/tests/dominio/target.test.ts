// Target, scheda «piatta» e testi (INV-021…023, INV-040…051, INV-059): tabella dorata della 1.0 congelata
// (30 esercizi × 6 settimane, zero sedute) e casi unitari con i numeri dell'inventario.
import { describe, expect, it } from 'vitest';
import type { EsercizioDef, EsercizioPiatto, Suggerimento } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import {
  compatta, fattoBreve, haProg, kgCorto, serieTxt, soloCarico, suggerimento, targetTxt,
} from '../../src/dominio/target.ts';
import { S } from '../fabbrica/sintetico.ts';
import { catalogoV1, contestoA, dominioSu, leggiOro } from './aiuti.ts';

interface OroTabella {
  commit: string; ora: string;
  casi: { exId: string; w: number; piatto: Record<string, unknown>; targetTxt: string; suggerimento: Suggerimento }[];
}
const oro = leggiOro<OroTabella>('tabella-dorata');
const def = (id: string): EsercizioDef => {
  const e = catalogo.defById(id);
  if (!e) throw new Error('esercizio sconosciuto ' + id);
  return e;
};
const d0 = dominioSu([]);
const piatto = (id: string, w = 1): EsercizioPiatto => d0.appiattisci(def(id), w);

describe('tabella dorata (INV-059): 30 esercizi × 6 settimane identici alla 1.0', () => {
  it('180 casi di S1 e S2, commit 8bb76de', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi).toHaveLength(180);
    expect(new Set(oro.casi.map((c) => c.exId)).size).toBe(30);
  });
  it.each(oro.casi)('$exId settimana $w: appiattisci, targetTxt, suggerimento', (c) => {
    const p = piatto(c.exId, c.w);
    // l'oro tiene come/occhio solo alla settimana 1 (non dipendono dalla settimana)
    expect(c.w === 1 ? p : { ...p, come: undefined, occhio: undefined }).toEqual(c.piatto);
    expect(targetTxt(p)).toBe(c.targetTxt);
    expect(suggerimento(d0, contestoA(d0, oro.ora, c.w), p)).toEqual(c.suggerimento);
  });
});

describe('targetSerie e appiattisci', () => {
  it('INV-021: il numero di serie cambia con la settimana (leg press 3→4, alzate 2→3, plank 3→4)', () => {
    expect([1, 3].map((w) => piatto('leg-press', w).serie)).toEqual([3, 4]);
    expect([1, 3].map((w) => piatto('alzate-laterali', w).serie)).toEqual([2, 3]);
    expect([5, 6].map((w) => piatto('plank', w).serie)).toEqual([3, 4]);
  });
  it('INV-037: progressione = serie righe {kg, rip} + 1 riga max', () => {
    expect(d0.targetSerie(def('hack-squat'), 1)).toEqual([
      { kg: 10, rip: 6, ripMax: null, max: false }, { kg: 10, rip: 6, ripMax: null, max: false },
      { kg: 10, rip: 6, ripMax: null, max: false }, { kg: 10, rip: null, ripMax: null, max: true },
    ]);
  });
  it('INV-040: RT → [{rt}], w oltre le righe → l\'ultima, w = 0 → nessuna riga', () => {
    expect(d0.targetSerie(def('push-up-ginocchia'), 1)).toEqual([{ rt: 30 }]);
    expect(d0.targetSerie(def('leg-press'), 9)).toEqual(d0.targetSerie(def('leg-press'), 6));
    expect(d0.targetSerie(def('leg-press'), 0)).toEqual([]);
    expect(d0.targetSerie(def('lat-prona'), 1).at(-1)).toEqual({ kg: 30, rip: null, ripMax: null, max: true });
    expect(d0.targetSerie(def('push-down'), 1)[0]).toEqual({ kg: 12.5, rip: 10, ripMax: 12, max: false });
  });
  it('INV-023: ssRec copiato ma il recupero del giro è il rec del secondo esercizio (coerenti in S1 e S2)', () => {
    // solo l'universo della 1.0: validaCatalogo non impone rec pos 2 = ssRec a una Scheda 3 (C-12, §7.6 passo 4)
    for (const sc of catalogoV1.schede) for (const g of sc.giorni) for (const [k, e] of g.esercizi.entries()) {
      if (e.ssPos !== 1) continue;
      const b = g.esercizi[k + 1];
      expect(b?.ss).toBe(e.ss);
      expect(b?.rec).toBe(e.ssRec);
      expect(piatto(e.id).ssRec).toBe(e.ssRec);
    }
  });
  it('INV-041: default della 1.0 (passo 2,5, ssPos 0, stringhe vuote) e repMin/repMax', () => {
    const p = piatto('leg-press');
    expect(p).toMatchObject({ passo: 2.5, ssPos: 0, giri: 0, ss: '', note: '', doppio: '', uni: '', fig: false, repMin: 8, repMax: 12 });
    expect(piatto('push-down')).toMatchObject({ repMin: 10, repMax: 12 });
    expect(piatto('push-up-ginocchia')).toMatchObject({ serie: 1, repMin: 30, repMax: 30, tipo: 'rt' });
    expect(Object.isFrozen(p) && Object.isFrozen(p.target) && Object.isFrozen(p.target[0])).toBe(true);
  });
  it('schedaSettimana (INV-042): stessi giorni, esercizi appiattiti, memoizzata', () => {
    const sc = catalogo.schedaPerId(2);
    if (!sc) throw new Error('manca S2');
    const p = d0.schedaSettimana(3, sc);
    expect(p.id).toBe(2);
    expect(p.giorni.map((g) => [g.id, g.nome, g.esercizi.length])).toEqual(sc.giorni.map((g) => [g.id, g.nome, g.esercizi.length]));
    expect(p.giorni[0]?.esercizi[0]).toBe(d0.appiattisci(def('hack-squat'), 3));
    expect(d0.schedaSettimana(3, sc)).toBe(p);
  });
  it('haProg e soloCarico', () => {
    expect(['hack-squat', 'stacchi-rumeni', 'dip-assistiti'].every((id) => haProg(def(id)))).toBe(true);
    expect(haProg(def('leg-press'))).toBe(false);
    expect(soloCarico([{ rt: 30 }])).toEqual([]);
  });
});

describe('testi dei target (numeri col punto, INV-047)', () => {
  it('INV-045/046 serieTxt', () => {
    expect(serieTxt({ rt: 35 }, piatto('push-up-ginocchia'))).toBe('35 rip totali');
    expect(serieTxt({ kg: -35, rip: 6, ripMax: null, max: false }, piatto('dip-assistiti'))).toBe('-35 kg×6');
    expect(serieTxt({ kg: 0, rip: 12, ripMax: null, max: false }, piatto('affondi-indietro'))).toBe('×12');
    expect(serieTxt({ kg: 0, rip: null, ripMax: null, max: true }, piatto('affondi-indietro'))).toBe('×max');
    expect(serieTxt({ kg: 0, rip: 30, ripMax: null, max: false }, piatto('plank'))).toBe('30"');
    expect(serieTxt({ kg: null, rip: 3, ripMax: null, max: false }, piatto('chin-up'))).toBe('3 rip');
    expect(serieTxt({ kg: 14, rip: 6, ripMax: 8, max: false }, piatto('distensioni-manubri'))).toBe('14+14 kg×6-8');
    expect(serieTxt({ kg: 12.5, rip: 10, ripMax: null, max: false }, piatto('push-down'))).toBe('12.5 kg×10');
  });
  it('INV-047 kgCorto', () => {
    expect(kgCorto(14, piatto('distensioni-manubri'))).toBe('14+14');
    expect(kgCorto(-35, piatto('dip-assistiti'))).toBe('-35');
    expect(kgCorto(22.5, { doppio: 'lato' })).toBe('22.5+22.5');
    expect(kgCorto(0, { doppio: 'lato' })).toBe('0');
    expect(kgCorto(12.5)).toBe('12.5');
  });
  it('INV-048 fattoBreve', () => {
    expect(fattoBreve(S(14, 6), piatto('distensioni-manubri'))).toBe('14+14×6');
    expect(fattoBreve(S(null, 8), piatto('chin-up'))).toBe('8 rip');
    expect(fattoBreve(S(0, 35), piatto('plank'))).toBe('35"');
    expect(fattoBreve(S(-35, 7), piatto('dip-assistiti'))).toBe('-35×7');
    expect(fattoBreve(S(20, null))).toBe('20×—');
    expect(fattoBreve(S(null, null))).toBe('— rip');
  });
  it('INV-049 compatta: solo i consecutivi', () => {
    expect(compatta(['60×9', '60×9', '60×9', '60×9', '30×max'])).toBe('4× 60×9 · 30×max');
    expect(compatta(['a', 'b', 'a'])).toBe('a · b · a');
    expect(compatta([])).toBe('');
  });
  it('INV-050 targetTxt: «3 × …» se tutte uguali, altrimenti compatta («2× …» senza spazio)', () => {
    expect(targetTxt(piatto('leg-extension'))).toBe('3 × 25 kg×8');
    expect(targetTxt(piatto('hack-squat'))).toBe('3× 10+10 kg×6 · 10+10 kg×max');
    expect(targetTxt(piatto('affondi-indietro'))).toBe('×12 · 4 kg×10 · 6 kg×8 · ×max');
    expect(targetTxt(piatto('pull-up-ass', 4))).toBe('2× -55 kg×7 · 2× -60 kg×10');
  });
});

describe('suggerimento (INV-051)', () => {
  const sug = (id: string, w: number): Suggerimento => suggerimento(d0, contestoA(d0, '2026-11-20T18:00:00', w), piatto(id, w));
  it('esempi della tabella dorata', () => {
    expect(sug('affondi-indietro', 1)).toEqual({ txt: '0→6 kg', serieTxt: '4 serie', su: false, delta: '+0' });
    expect(sug('pull-up-ass', 4)).toEqual({ txt: 'assist. 55–60 kg', serieTxt: '4 serie', su: true, delta: '−5 assist.' });
    expect(sug('chin-up', 2)).toMatchObject({ txt: '5×3', serieTxt: 'elastico', su: true, delta: '+3 rip' });
    expect(sug('distensioni-manubri', 3)).toEqual({ txt: '16+16 kg', serieTxt: '4 serie', su: true, delta: '+2+2' });
    expect(sug('plank', 2)).toEqual({ txt: '3×35"', serieTxt: 'tenuta', su: true, delta: '+5"' });
    expect(sug('push-up-ginocchia', 1)).toEqual({ txt: '30 RT', serieTxt: 'a tempo', su: false, delta: '+0' });
  });
  it('esercizio sconosciuto → «—»', () => {
    expect(suggerimento(d0, contestoA(d0, '2026-11-20T18:00:00'), { ...piatto('leg-press'), id: 'non-esiste' }))
      .toEqual({ txt: '—', serieTxt: '', su: false, delta: '' });
  });
});
