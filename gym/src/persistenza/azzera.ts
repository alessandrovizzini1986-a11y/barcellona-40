/* Azzeramenti (bp-1 §14.3, INV-207…211, N-05): prima il backup scaricato (se non riesce, nulla cambia), poi
   archivio.sostituisci con gli snapshot «pre-azzeramento» e «post-azzeramento» nella stessa transazione e
   meta.noAutoRipristino = true nello stesso commit. Non toccano mai gli store snapshot e legacy né le chiavi localStorage
   (gym_noauto si SCRIVE per compatibilità con la 1.0, r.1857). */
import type { Archivio, Stato } from '../types.ts';
import { CHIAVI_LS } from '../costanti.ts';
import { annota, tenta } from '../errori/diagnostica.ts';
import { statoVuoto } from './avvio.ts';

/** sessioni: []; luoghi, pref, note, resoconti, quarantena e legacy restano («La scheda resta com'è», r.1855). */
export function statoAzzeratoStorico(stato: Readonly<Stato>): Stato {
  return { ...structuredClone(stato) as Stato, sessioni: [] };
}

/** Anche luoghi, pref e resoconti (r.1864); il contesto non sta nello stato, quindi niente TypeError (INV-210). */
export function statoAzzeratoTutto(): Stato {
  return statoVuoto();
}

export async function azzera(archivio: Archivio, tipo: 'storico' | 'tutto', d: {
  scaricaBackup: () => Promise<boolean>;
  storage: Pick<Storage, 'setItem'> | null;
}): Promise<'fatto' | 'backup-fallito'> {
  let scaricato = false;
  try {
    scaricato = await d.scaricaBackup();
  } catch (e) {
    annota('errore', 'azzera.backup', e);
  }
  if (!scaricato) return 'backup-fallito';
  const nuovo = tipo === 'storico' ? statoAzzeratoStorico(archivio.stato) : statoAzzeratoTutto();
  await archivio.sostituisci(nuovo, tipo === 'storico' ? 'azzera-storico' : 'azzera-tutto', { consentiCalo: true });
  const storage = d.storage;
  if (storage) tenta('azzera.noauto', () => { storage.setItem(CHIAVI_LS.noAuto, '1'); }, 'avviso');
  return 'fatto';
}
