/* Rampa di riscaldamento proposta dall'app (contratto §3.6, bp-4 §7). Puro. È una proposta con badge «da verificare»,
   non una regola del trainer: le serie di rampa vivono in sessione.rampa, fuori da `esercizi`, quindi non entrano mai
   in volume, aderenza, record, progressioni e conteggi muscolari (bp-4 §7.4). */
import type { EsercizioPiatto, GiornoPiatto, NomeProtocollo, PassoRampa, Rampa, Serie, Sessione } from '../types.ts';
import { catalogo, congela } from '../catalogo/catalogo.ts';
import { valoreMostrato } from './prossima.ts';
import { primario } from './muscoli.ts';

/** bp-4 §7.2: [percentuale del carico di lavoro, ripetizioni]. */
export const PROTOCOLLI: Readonly<Record<NomeProtocollo, readonly (readonly [number, number])[]>> = congela({
  pesante: [[0.5, 8], [0.7, 4], [0.85, 2]],   // 1ª serie di lavoro ≤ 6 rip, o esercizio con progressione a max
  medio: [[0.5, 8], [0.75, 3]],               // 7–10 rip
  leggero: [[0.5, 6]],                        // ≥ 11 rip
});

/** Recupero fra un passo e l'altro (Hevy «45–60 s», Ribeiro 2020 1′). */
export const RAMPA_REC_TRA_PASSI_S = 60;

export function protocolloPer(ripLavoro: number, conProg: boolean): NomeProtocollo {
  if (conProg || ripLavoro <= 6) return 'pesante';
  return ripLavoro <= 10 ? 'medio' : 'leggero';
}

/** bp-4 §7.3: unità di passo con la metà verso l'alto (e un epsilon per gli errori binari), sempre strettamente sotto
 *  il carico di lavoro; null se sotto `minimo` (0 per i dischi per lato, altrimenti il passo: niente manubrio da 0 kg). */
export function arrotondaRampa(kg: number, passo: number, lavoro: number, minimo: number): number | null {
  let u = Math.floor(kg / passo + 0.5 + 1e-9);
  if (u * passo >= lavoro - 1e-9) u = Math.ceil(lavoro / passo - 1e-9) - 1;
  const v = +(u * passo).toFixed(2);
  return v < minimo ? null : v;
}

/** Esercizio con progressione automatica (bp-4 §7.2; prototipo bp4/proto/rampa.mjs: `!!ex.prog`). EsercizioPiatto
 *  non porta `prog` e la firma di §3.6 non riceve il Dominio: lo si legge dal catalogo dell'app, quello di
 *  creaDominio (§4.2), dove gli id sono unici fra le schede (INV-018). La forma dei target non basta: una scheda nuova
 *  può avere «2× 30×8 · 30×max» senza progressione. */
function aProgressione(ex: EsercizioPiatto): boolean {
  const def = catalogo.defById(ex.id);
  return def?.tipo === 'carico' && def.prog !== undefined;
}

const NIENTE = (motivo: Rampa['motivo'], lavoro: number | null, base: Rampa['base']): Rampa =>
  ({ passi: [], protocollo: null, motivo, lavoro: lavoro ?? 0, base });

/** bp-4 §7.3. `vincolo` (calcolatore dischi): il carico componibile più vicino sotto, o null se non c'è; il passo che
 *  non si compone si toglie. `base` (facoltativo, default 'target') è il campo omonimo di Rampa e NON è nella firma
 *  di §3.6, che con quattro parametri non permette di calcolarlo: il chiamante (P08) lo passa da lavoroDiRiferimento. */
export function generaRampa(ex: EsercizioPiatto, lavoro: number | null, ripLavoro: number | null,
  vincolo?: (kg: number) => number | null, base: Rampa['base'] = 'target'): Rampa {
  // l'assistenza (carico negativo) e il corpo libero non hanno una rampa di carichi
  if (ex.tipo !== 'carico' || ex.assist || ex.corpo || lavoro === null || !(lavoro > 0)) return NIENTE('non-applicabile', lavoro, base);
  const passo = ex.passo, minimo = ex.doppio === 'lato' ? 0 : passo;
  if (lavoro < 2 * passo) return NIENTE('troppo-leggero', lavoro, base);
  const protocollo = protocolloPer(ripLavoro ?? 6, aProgressione(ex));
  const passi: PassoRampa[] = [];
  for (const [pct, rip] of PROTOCOLLI[protocollo]) {
    let kg = arrotondaRampa(lavoro * pct, passo, lavoro, minimo);
    if (kg !== null && vincolo) kg = vincolo(kg);
    if (kg === null || kg >= lavoro - 1e-9) continue;
    const prima = passi[passi.length - 1];
    if (prima && kg <= prima.kg) continue;                                    // strettamente crescente: via i doppioni
    // in rampa mai più ripetizioni che nel lavoro (con un minimo di 2)
    passi.push({ kg, rip: Math.min(rip, Math.max(2, ripLavoro ?? rip)), pct });
  }
  return { passi, protocollo, motivo: passi.length ? null : 'troppo-leggero', lavoro, base };
}

/** Carico e ripetizioni della 1ª serie di lavoro come li mostra la riga (INV-078): scritto → target → ultima volta.
 *  `base` segue il carico; senza nessun carico vale 'target' (la rampa sarà comunque 'non-applicabile'). */
export function lavoroDiRiferimento(ex: EsercizioPiatto, s: Sessione | null, prec: Serie | null):
  { kg: number | null; rip: number | null; base: Rampa['base'] } {
  const serie = s?.esercizi[ex.id]?.[0], tg = ex.target[0];
  const kg = valoreMostrato(serie, tg, prec, 'kg'), rip = valoreMostrato(serie, tg, prec, 'reps');
  return { kg: kg.valore, rip: rip.valore, base: kg.origine === 'vuoto' ? 'target' : kg.origine };
}

/** La rampa si apre da sola (bp-4 §7.3): protocollo pesante con almeno un passo, primo esercizio del giorno con quel
 *  muscolo primario (CONTRIBUTI), non in superset, 1ª serie di lavoro non ancora fatta. */
export function rampaConsigliata(g: GiornoPiatto, ex: EsercizioPiatto, rampa: Rampa, s: Sessione | null): boolean {
  if (rampa.protocollo !== 'pesante' || !rampa.passi.length || ex.ss) return false;
  const m = primario(ex.id);
  if (!m || g.esercizi.find((e) => primario(e.id) === m)?.id !== ex.id) return false;
  return !s?.esercizi[ex.id]?.[0]?.fatta;
}
