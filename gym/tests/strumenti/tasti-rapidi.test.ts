// Tasti rapidi del tastierino (bp-3 §7.3, §14.1; INV-087, INV-239): passi al quarto di kg sul valore mostrato, 🧮 solo
// per gli esercizi a dischi, «Ultima: X» quando il quarto tasto è libero.
import { describe, expect, it } from 'vitest';
import type { Tasto } from '../../src/ui/strumenti/tastierino-logica.ts';
import { capaceDischi, tastiRapidi } from '../../src/ui/strumenti/tastierino-logica.ts';
import { SCHEDE } from '../../src/catalogo/catalogo.ts';
import { es } from './aiuti.ts';

const passi = (t: readonly Tasto[]): number[] => t.flatMap((x) => (x.tipo === 'passo' ? [x.d] : []));

describe('tastiRapidi', () => {
  it('kg a dischi con P 2,5: −2,5 · +1,25 · +2,5 e 🧮 (hack squat)', () => {
    const t = tastiRapidi(es('hack-squat'), 'kg', null);
    expect(passi(t)).toEqual([-2.5, 1.25, 2.5]);
    expect(t[3]).toEqual({ tipo: 'dischi' });
    expect(t).toHaveLength(4);
  });

  it('kg a macchina senza dischi: −2,5 · +1,25 · +2,5, poi «Ultima: X» se c\'è', () => {
    expect(tastiRapidi(es('leg-press'), 'kg', null)).toEqual([{ tipo: 'passo', d: -2.5 }, { tipo: 'passo', d: 1.25 }, { tipo: 'passo', d: 2.5 }]);
    expect(tastiRapidi(es('leg-press'), 'kg', 75)[3]).toEqual({ tipo: 'ultima', v: 75 });
  });

  it('manubri con P 2: −2 · +2 · +4 (niente mezzi passi); «kg a mano» come i manubri', () => {
    expect(passi(tastiRapidi(es('distensioni-manubri'), 'kg', null))).toEqual([-2, 2, 4]);
    expect(passi(tastiRapidi(es('stacchi-rumeni'), 'kg', null))).toEqual([-2, 2, 4]);
    expect(passi(tastiRapidi(es('curl-manubri'), 'kg', null))).toEqual([-2.5, 2.5, 5]);
  });

  it('asta EZ con P 1,25: il mezzo passo (0,625) non è un quarto di kg → −1,25 · +1,25 · +2,5 e 🧮', () => {
    const t = tastiRapidi(es('curl-ez'), 'kg', null);
    expect(passi(t)).toEqual([-1.25, 1.25, 2.5]);
    expect(t[3]).toEqual({ tipo: 'dischi' });
  });

  it('assistiti: stessi passi, sul valore di assistenza (il display è in valore assoluto)', () => {
    expect(passi(tastiRapidi(es('dip-assistiti'), 'kg', null))).toEqual([-2.5, 1.25, 2.5]);
    expect(passi(tastiRapidi(es('pull-up-ass'), 'kg', -60))).toEqual([-2.5, 1.25, 2.5]);
    expect(tastiRapidi(es('pull-up-ass'), 'kg', -60)[3]).toEqual({ tipo: 'ultima', v: -60 });
  });

  it('reps −1 · +1 · +2; secondi −5 · +5 · +10; RT fatte −5 · +5 · +10 senza quarto tasto', () => {
    expect(passi(tastiRapidi(es('hack-squat'), 'reps', null))).toEqual([-1, 1, 2]);
    expect(tastiRapidi(es('hack-squat'), 'reps', 9)[3]).toEqual({ tipo: 'ultima', v: 9 });
    expect(passi(tastiRapidi(es('plank'), 'reps', null))).toEqual([-5, 5, 10]);
    expect(tastiRapidi(es('push-up-ginocchia'), 'rt', 30)).toEqual([{ tipo: 'passo', d: -5 }, { tipo: 'passo', d: 5 }, { tipo: 'passo', d: 10 }]);
  });

  it('🧮 mai sul campo reps', () => {
    expect(tastiRapidi(es('hack-squat'), 'reps', null).some((t) => t.tipo === 'dischi')).toBe(false);
  });
});

describe('capaceDischi', () => {
  it('nelle schede 1.0 solo hack squat, curl EZ e french press EZ', () => {
    const ids = SCHEDE.filter((s) => s.id <= 2).flatMap((s) => s.giorni.flatMap((g) => g.esercizi.map((e) => e.id)))
      .filter((id) => capaceDischi(es(id)));
    expect(ids.sort()).toEqual(['curl-ez', 'french-press-ez', 'hack-squat']);
  });
  it('per lato, oppure un attrezzo con dischi, bilanciere o asta', () => {
    expect(capaceDischi({ doppio: 'lato', attrezzo: '' })).toBe(true);
    expect(capaceDischi({ doppio: '', attrezzo: 'Bilanciere olimpico' })).toBe(true);
    expect(capaceDischi({ doppio: 'mano', attrezzo: 'Manubri' })).toBe(false);
  });
});
