// Notazione del trainer (bp-3 §10.1, §14.1): per lato contano solo i dischi; in totale la base è dentro il valore.
import { describe, expect, it } from 'vitest';
import { latoDaValore, notazioneDi, pesoDaDischi, totaleSollevato, valoreDaLato } from '../../src/ui/strumenti/dischi-logica.ts';
import { es } from './aiuti.ts';

describe('notazione', () => {
  it('per lato solo con doppio = lato (hack squat, curl EZ); manubri e macchine in totale', () => {
    expect(notazioneDi(es('hack-squat'))).toBe('per-lato');
    expect(notazioneDi(es('curl-ez'))).toBe('per-lato');
    expect(notazioneDi(es('distensioni-manubri'))).toBe('totale');
    expect(notazioneDi(es('leg-press'))).toBe('totale');
  });

  it('latoDaValore e valoreDaLato sono inversi; per lato ignora la base', () => {
    for (const base of [0, 10, 15, 20, 7.5]) {
      for (const lato of [0, 1.25, 8.75, 22.5, 41.25, 100]) {
        expect(latoDaValore(valoreDaLato(lato, base, 'per-lato'), base, 'per-lato')).toBe(lato);
        expect(latoDaValore(valoreDaLato(lato, base, 'totale'), base, 'totale')).toBe(lato);
      }
      expect(latoDaValore(22.5, base, 'per-lato')).toBe(22.5);
      expect(valoreDaLato(22.5, base, 'per-lato')).toBe(22.5);
    }
    expect(latoDaValore(65, 20, 'totale')).toBe(22.5);
    expect(valoreDaLato(22.5, 20, 'totale')).toBe(65);
  });

  it('totale con valore < base → lato negativo (il foglio dice «Il bilanciere da solo pesa già …»)', () => {
    expect(latoDaValore(15, 20, 'totale')).toBeLessThan(0);
    expect(latoDaValore(20, 20, 'totale')).toBe(0);
  });

  it('totaleSollevato = base + 2·lato, solo informativo', () => {
    expect(totaleSollevato(22.5, 0)).toBe(45);
    expect(totaleSollevato(8.75, 10)).toBe(27.5);
    expect(totaleSollevato(41.25, 20)).toBe(102.5);
    expect(totaleSollevato(8.75, 10)).toBe(pesoDaDischi([5, 2.5, 1.25], 10, 'per-lato').totale);
  });
});
