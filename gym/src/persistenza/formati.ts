/* Riconoscimento del formato di un JSON già letto (bp-1 §5.1 + 'salvagente' di bp-5 §7.3). Puro. Ordine: non oggetto
   → busta cifrata → salvagente → versione futura → backup v4 → archivio v4 → v4 → v3 → v2 → bozza v1 → sconosciuto. */
import type { TipoFormato } from '../types.ts';
import { eRecord } from './guardie.ts';

export type Riconoscimento =
  | { ok: true; tipo: TipoFormato; grezzo: Record<string, unknown> }
  | { ok: false; motivo: 'non-oggetto' | 'futuro' | 'sconosciuto'; messaggio: string };

export function riconosciFormato(x: unknown): Riconoscimento {
  if (!eRecord(x)) return { ok: false, motivo: 'non-oggetto', messaggio: 'Il file non contiene un oggetto JSON.' };
  const si = (tipo: TipoFormato): Riconoscimento => ({ ok: true, tipo, grezzo: x });
  if (x.formato === 'ironhorse-cifrato') return si('busta');
  if (x.formato === 'ironhorse-salvagente') return si('salvagente');
  if (typeof x.v === 'number' && x.v > 4) {
    return {
      ok: false, motivo: 'futuro',
      messaggio: `Questo file arriva da una versione più nuova di IronHorse (v=${String(x.v)}): aggiorna l'app e riprova.`,
    };
  }
  if (x.formato === 'ironhorse-backup' && x.v === 4) return si('backup-v4');
  if (x.formato === 'ironhorse-archivio' && x.v === 4) return si('archivio-v4');
  if (x.v === 4) return si('stato-v4');
  if (x.v === 3) return si('stato-v3');
  if (x.v === 2) return si(x.aggiornato !== undefined ? 'archivio-v2' : 'stato-v2');
  if (x.v === undefined && Array.isArray(x.sessioni)) return si('bozza-v1');
  return { ok: false, motivo: 'sconosciuto', messaggio: 'Non sembra un backup di IronHorse (manca "sessioni" o la versione).' };
}
