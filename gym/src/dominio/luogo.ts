/* Luoghi (contratto §3.5, INV-003, INV-213, INV-214, r.1909–1932). Puro: nessun servizio esterno. */
import type { Luogo } from '../types.ts';
import { COSTANTI } from '../costanti.ts';

/** Haversine con R = 6 371 000 m (r.1909–1914). */
export function distanzaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number): number => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return COSTANTI.raggioTerraM * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** r.1926–1929: il luogo salvato più vicino entro 150 m; i luoghi senza coordinate non si riconoscono (INV-003). */
export function luogoVicino(luoghi: readonly Luogo[], lat: number, lng: number): { luogo: Luogo; d: number } | null {
  let vicino: Luogo | null = null, best = 1e9;
  for (const l of luoghi) {
    if (l.lat === undefined || l.lng === undefined) continue;
    const d = distanzaM({ lat, lng }, { lat: l.lat, lng: l.lng });
    if (d < best) { best = d; vicino = l; }
  }
  return vicino && best <= COSTANTI.raggioPalestraM ? { luogo: vicino, d: best } : null;
}

/** r.1932: la posizione salvata si affina a ogni visita, (vecchia·3 + nuova)/4. */
export function mediaCoordinate(l: Luogo, lat: number, lng: number): { lat: number; lng: number } {
  const p = COSTANTI.pesoMediaCoordinate;
  return { lat: ((l.lat ?? lat) * p + lat) / (p + 1), lng: ((l.lng ?? lng) * p + lng) / (p + 1) };
}
