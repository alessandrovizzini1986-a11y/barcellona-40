/* «📤 Pubblica per Stefano» (bp-5 §6.1, INV-198, INV-199, D-49): archivio a lista bianca (costruisciArchivioPubblico,
   C-26) → busta v1 con la chiave del trainer → verifica di ritorno → Blob di storico.enc.json. Pura a parte la
   crittografia: non tocca la UI né l'archivio. La consegna in due tempi (C-45) è della sezione Dati. */
import type { BustaCifrataV1, DataISO, EpochMs, Stato } from '../types.ts';
import { cifraVerificata } from '../crypto/busta.ts';
import { costruisciArchivioPubblico } from '../persistenza/esporta.ts';

export interface RiepilogoArchivio { sedute: number; dal: DataISO; al: DataISO; palestre: number; byte: number }
export interface Preparazione { busta: BustaCifrataV1; blob: Blob; riepilogo: RiepilogoArchivio }

export async function preparaPubblicazione(stato: Readonly<Stato>, chiave: string, adesso: EpochMs, opz: { iterazioni?: number } = {}):
  Promise<Preparazione | { vuoto: true }> {
  const archivio = costruisciArchivioPubblico(stato, adesso);
  if ('vuoto' in archivio) return { vuoto: true };
  const busta = await cifraVerificata(JSON.stringify(archivio), chiave, 'archivio',
    opz.iterazioni === undefined ? {} : { iterazioni: opz.iterazioni });
  const json = JSON.stringify(busta);
  const date = archivio.sessioni.map((s) => s.data).sort();
  return {
    busta,
    blob: new Blob([json], { type: 'application/json' }),
    riepilogo: {
      sedute: archivio.sessioni.length, dal: date[0] ?? '', al: date[date.length - 1] ?? '',
      palestre: archivio.luoghi.length, byte: new TextEncoder().encode(json).length,
    },
  };
}
