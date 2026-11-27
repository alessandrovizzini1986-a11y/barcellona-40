/* Live PR durante l'inserimento (contratto §3.6, bp-4 §9.3). Puro, O(1) sull'indice dei record, nessuna scrittura.
   Si valuta sul valore SCRITTO (un valore solo proposto non è un record). Alla spunta non cambia nulla: celebrazioni
   e firme aptiche restano quelle della 1.0 (INV-091…094); il PR di 1RM stimato non fa festa né toast. */
import type { Dominio, EsercizioPiatto, EsitoLive } from '../types.ts';
import { e1rm } from './metriche.ts';

/** Confronto su un decimale: niente falsi PR da rumore binario. */
const decimi = (v: number): number => Math.round(v * 10);

/** carico: kg > record di carico (come isPR r.2283; assistiti inclusi: meno assistenza); e1rm: Epley sopra il record
 *  a un decimale; rip: serie MAX con reps > record di ripetizioni (r.2468–2476). Senza record precedente nessun PR
 *  (la prima volta non è un record, r.2283). I due 1RM tornano arrotondati a un decimale, come si confrontano. */
export function valutaLive(d: Dominio, ex: EsercizioPiatto, i: number, kg: number | null, reps: number | null): EsitoLive {
  const r = d.record();
  const pr = r.recordCarico(ex.id);
  const carico = pr !== null && kg !== null && kg > pr;
  const tg = ex.target[i];
  const sulMax = !!tg && !('rt' in tg) && tg.max;
  const rr = sulMax ? r.recordRip(ex.id) : null;
  const rip = rr !== null && reps !== null && reps > 0 && reps > rr;
  const nuovo = e1rm(kg, reps), record = r.es(ex.id).e1rm?.v ?? null;
  return {
    carico,
    e1rm: nuovo !== null && record !== null && decimi(nuovo) > decimi(record),
    rip,
    e1rmNuovo: nuovo === null ? null : decimi(nuovo) / 10,
    e1rmRecord: record === null ? null : decimi(record) / 10,
    deltaKg: pr !== null && kg !== null ? +(kg - pr).toFixed(2) : null,
  };
}
