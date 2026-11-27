// Luoghi (INV-003, INV-213, INV-214): haversine, palestra entro 150 m, media mobile delle coordinate.
import { describe, expect, it } from 'vitest';
import { distanzaM, luogoVicino, mediaCoordinate } from '../../src/dominio/luogo.ts';

describe('distanzaM (INV-214)', () => {
  it('haversine con R = 6 371 000 m: un grado di latitudine o di longitudine all\'equatore', () => {
    const grado = (6_371_000 * Math.PI) / 180;
    expect(distanzaM({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(grado, 6);
    expect(distanzaM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(grado, 6);
    expect(distanzaM({ lat: 44.49, lng: 11.34 }, { lat: 44.49, lng: 11.34 })).toBe(0);
  });
});

describe('luogoVicino (INV-003, INV-213)', () => {
  const casa = { id: 'a', nome: 'Palestra A', lat: 44.5, lng: 11.3 };
  const vicina = { id: 'b', nome: 'Palestra B', lat: 44.5009, lng: 11.3 };    // ~100 m a nord
  it('il più vicino entro 150 m; oltre → null', () => {
    expect(luogoVicino([vicina, casa], 44.5, 11.3)).toEqual({ luogo: casa, d: 0 });
    expect(luogoVicino([vicina], 44.5, 11.3)?.d).toBeCloseTo(100.08, 1);
    expect(luogoVicino([vicina], 44.5, 11.298)).toBeNull();
  });
  it('i luoghi senza coordinate (arrivati dallo storico pubblicato) si ignorano senza errori', () => {
    expect(luogoVicino([{ id: 'x', nome: 'Senza GPS' }, vicina], 44.5, 11.3)?.luogo.id).toBe('b');
    expect(luogoVicino([{ id: 'x', nome: 'Senza GPS' }], 44.5, 11.3)).toBeNull();
    expect(luogoVicino([], 44.5, 11.3)).toBeNull();
  });
  it('a parità di distanza vince il primo (r.1928: d < best)', () => {
    const gemella = { ...casa, id: 'c' };
    expect(luogoVicino([casa, gemella], 44.5, 11.3)?.luogo.id).toBe('a');
  });
});

describe('mediaCoordinate (r.1932)', () => {
  it('(vecchia·3 + nuova) / 4', () => {
    expect(mediaCoordinate({ id: 'a', nome: 'A', lat: 44, lng: 11 }, 48, 15)).toEqual({ lat: 45, lng: 12 });
  });
});
