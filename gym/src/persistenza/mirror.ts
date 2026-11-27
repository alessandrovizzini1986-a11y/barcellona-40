/* Mirror gym_v1 compatibile con la 1.0 (bp-1 §10, D-37): forma v3 con lo stub di scheda (senza, la 1.0 rimetterebbe
   la bozza palestra_dati_v1, r.1598) e la marca _ironhorse {schema, rev, firma}, che all'avvio dice se il mirror è più
   nuovo dell'IDB, uguale, o riscritto da altri (rollback alla 1.0). La quarantena non va nel mirror. gym_v1_bak non si
   scrive mai. */
import type { EpochMs, MarcaMirror, Meta, Stato, ValutazioneMirror } from '../types.ts';
import { CHIAVI_LS } from '../costanti.ts';
import { fnv1a } from './firma.ts';
import { eIntero, eNumeroFinito, eRecord } from './guardie.ts';

export const CHIAVE_MIRROR = 'gym_v1';

export function aFormatoV3(stato: Readonly<Stato>, schedaAttivaId: number): Record<string, unknown> {
  const resto: Record<string, unknown> = { ...stato };
  delete resto.v;
  delete resto.quarantena;
  delete resto.resoconti;
  return {
    ...resto,                                          // sessioni (con i campi v4: la 1.0 li conserva), luoghi, pref, note, legacy
    v: 3,
    resoconti: stato.resoconti,                        // la 1.0 lo legge (r.2022)
    resoconto: stato.resoconti['1'] ?? '',             // la 1.0 lo legge (r.1611, r.2023)
    scheda: { id: schedaAttivaId, giorni: [] },        // stub: la 1.0 lo cancella (r.1612) e lo ricalcola (r.1620)
  };
}

export function scriviMirror(storage: Storage, stato: Readonly<Stato>, rev: number, adesso: EpochMs, schedaAttivaId: number):
  { esito: 'ok'; byte: number } | { esito: 'quota' | 'errore'; messaggio: string } {
  try {
    const corpo = aFormatoV3(stato, schedaAttivaId);
    const marca: MarcaMirror = { schema: 4, rev, firma: fnv1a(JSON.stringify(corpo)), scrittoIl: adesso };
    const testo = JSON.stringify({ ...corpo, _ironhorse: marca });
    storage.setItem(CHIAVE_MIRROR, testo);
    return { esito: 'ok', byte: testo.length };
  } catch (e) {
    const nome = typeof e === 'object' && e !== null ? (e as { name?: unknown }).name : undefined;
    const messaggio = e instanceof Error ? e.message : String(e);
    return { esito: nome === 'QuotaExceededError' ? 'quota' : 'errore', messaggio };
  }
}

export interface LetturaMirror { testo: string | null; oggetto: Record<string, unknown> | null; marca: MarcaMirror | null; firmaCalcolata: string | null; erroreParse: string | null }

const eMarca = (x: unknown): x is MarcaMirror => eRecord(x) && x.schema === 4 && eIntero(x.rev)
  && typeof x.firma === 'string' && eNumeroFinito(x.scrittoIl);

export function leggiMirror(storage: Storage): LetturaMirror {
  const vuota: LetturaMirror = { testo: null, oggetto: null, marca: null, firmaCalcolata: null, erroreParse: null };
  let testo: string | null;
  try {
    testo = storage.getItem(CHIAVI_LS.dati);
  } catch (e) {
    return { ...vuota, erroreParse: 'gym_v1 non leggibile: ' + (e instanceof Error ? e.message : String(e)) };
  }
  if (testo === null) return vuota;
  let x: unknown;
  try {
    x = JSON.parse(testo) as unknown;
  } catch (e) {
    return { ...vuota, testo, erroreParse: e instanceof Error ? e.message : String(e) };
  }
  if (!eRecord(x)) return { ...vuota, testo, erroreParse: 'non è un oggetto JSON' };
  const corpo: Record<string, unknown> = { ...x };
  delete corpo._ironhorse;
  return { testo, oggetto: x, marca: eMarca(x._ironhorse) ? x._ironhorse : null, firmaCalcolata: fnv1a(JSON.stringify(corpo)), erroreParse: null };
}

/** bp-1 §10.2 e §11.2 punto 6: un mirror senza marca con la firma adottata alla migrazione è «allineato». */
export function valutaMirror(m: LetturaMirror, meta: Readonly<Meta>): ValutazioneMirror {
  if (m.testo === null) return 'assente';
  if (m.erroreParse !== null || m.oggetto === null || !Array.isArray(m.oggetto.sessioni)) return 'illeggibile';
  if (m.marca === null) return meta.firmaMirrorAdottato !== null && m.firmaCalcolata === meta.firmaMirrorAdottato ? 'allineato' : 'modificato-fuori';
  if (m.marca.firma !== m.firmaCalcolata) return 'modificato-fuori';
  return m.marca.rev > meta.rev ? 'piu-nuovo-nostro' : 'allineato';
}
