// Colore per esercizio (INV-085) contro l'oro generato dalla 1.0 (scripts/oracolo/oro-colori.mjs).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHEDE } from '../../src/catalogo/catalogo.ts';
import { PALETTE, colorEx, indiceColore } from '../../src/ui/colori.ts';

interface OroColori { commit: string; casi: { id: string; colore: string }[] }
const oro = JSON.parse(readFileSync(new URL('./oro/colori.json', import.meta.url), 'utf8')) as OroColori;

describe('colorEx (INV-085)', () => {
  it('l\'oro viene dalla 1.0 congelata e copre i 30 esercizi delle schede 1.0', () => {
    expect(oro.commit).toBe('8bb76de');
    const ids1 = SCHEDE.filter((s) => s.id <= 2).flatMap((s) => s.giorni.flatMap((g) => g.esercizi.map((e) => e.id)));
    expect(ids1.length).toBe(30);
    expect(oro.casi.map((c) => c.id)).toEqual(expect.arrayContaining(ids1));
  });

  it('stesso colore della 1.0 per ogni caso dell\'oro (anche gli id sintetici)', () => {
    for (const c of oro.casi) expect(colorEx(c.id), JSON.stringify(c.id)).toBe(c.colore);
  });

  it('esempi verificati dell\'inventario', () => {
    expect(colorEx('hack-squat')).toBe('var(--c7)');
    expect(colorEx('chin-up')).toBe('var(--c7)');
    expect(colorEx('dip-assistiti')).toBe('var(--c4)');
    expect(colorEx('stacchi-rumeni')).toBe('var(--c3)');
    expect(colorEx('leg-press')).toBe('var(--c5)');
    expect(colorEx('plank')).toBe('var(--c3)');
  });

  it('PALETTE nell\'ordine della 1.0 e indice in 0..7', () => {
    expect(PALETTE).toEqual(['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8']);
    for (const c of oro.casi) {
      const i = indiceColore(c.id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(8);
      expect('var(' + PALETTE[i]! + ')').toBe(c.colore);
    }
  });
});
