/* Cronometro dei push up a tempo (contratto §3.5, INV-130, INV-131, r.2604–2626): calcoli puri. */
import type { DatoRT, EpochMs } from '../types.ts';

/** r.2608: secondi accumulati più quelli della corsa in atto. */
export function secondiRT(dato: DatoRT | undefined, adesso: EpochMs): number {
  if (!dato) return 0;
  return dato.start ? Math.floor((adesso - dato.start) / 1000) + (dato.sec || 0) : dato.sec || 0;
}

/** r.2609: 'm:ss'. */
export function testoMSS(sec: number): string {
  return String(Math.floor(sec / 60)) + ':' + String(sec % 60).padStart(2, '0');
}

/** r.2394: sotto il limite (8 minuti) il target della settimana dopo sale. */
export function rtVeloce(sec: number, limite: number): boolean {
  return sec > 0 && sec < limite;
}
