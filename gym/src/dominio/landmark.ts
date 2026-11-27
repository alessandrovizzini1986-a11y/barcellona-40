/* Landmark di volume di Renaissance Periodization (contratto §3.6, bp-4 §8; dati in data/landmark-rp.json). Puro.
   Riferimento indicativo per intermedi, con tono neutro: non cambia target, suggerimenti, aderenza né segnali e non
   entra mai in «Da sapere»/«Da valutare». Si contano solo le serie DIRETTE (peso 1), come chiede RP. */
import type { ContributoMostrato, IdMuscolo, IdRP, Landmark, RisultatoMappa, ZonaRP } from '../types.ts';
import { congela } from '../catalogo/catalogo.ts';
import landmarkJson from '../data/landmark-rp.json';

/** Il cast è lecito perché tests/scienza/landmark.test.ts controlla forma, fonte, data e verificato del file. */
export const LANDMARK: Readonly<Record<IdRP, Landmark>> = congela(landmarkJson as unknown as Record<IdRP, Landmark>);

/** bp-4 §8.4: dorso = dorsali + dorso alto, addominali = addominali + obliqui, gli altri uno a uno. */
export const MUSCOLI_RP: Readonly<Record<IdRP, readonly IdMuscolo[]>> = congela({
  quadricipiti: ['quadricipiti'], femorali: ['femorali'], glutei: ['glutei'], dorso: ['dorsali', 'dorso-alto'],
  pettorali: ['pettorali'], 'deltoidi-ant': ['deltoidi-ant'], 'deltoidi-lat': ['deltoidi-lat'],
  bicipiti: ['bicipiti'], tricipiti: ['tricipiti'], addominali: ['addominali', 'obliqui'],
});

/** Ordine di presentazione (gambe, dorso, petto, spalle, braccia, core: bp-4 §8.3). */
export const ORDINE_RP: readonly IdRP[] = [
  'quadricipiti', 'femorali', 'glutei', 'dorso', 'pettorali', 'deltoidi-ant', 'deltoidi-lat', 'bicipiti', 'tricipiti', 'addominali',
];

export const NOMI_RP: Readonly<Record<IdRP, string>> = {
  quadricipiti: 'Quadricipiti', femorali: 'Femorali', glutei: 'Glutei', dorso: 'Dorso', pettorali: 'Pettorali',
  'deltoidi-ant': 'Deltoidi anteriori', 'deltoidi-lat': 'Deltoidi laterali', bicipiti: 'Bicipiti', tricipiti: 'Tricipiti',
  addominali: 'Addominali',
};

/** Stesse sedute e stessa finestra della mappa. Un esercizio conta una volta per riga RP: diretto se ha peso 1 su
 *  almeno un muscolo della riga (il pulley è dorso, non dorso + ½ dorsali), altrimenti indiretto con peso ½. Le
 *  indirette si mostrano a parte («non contate da RP»). */
export function serieDirette(m: RisultatoMappa): Record<IdRP, { serie: number; da: ContributoMostrato[]; indirette: number }> {
  const out = {} as Record<IdRP, { serie: number; da: ContributoMostrato[]; indirette: number }>;
  for (const rp of ORDINE_RP) {
    const perEs = new Map<string, ContributoMostrato>();
    for (const mus of MUSCOLI_RP[rp]) {
      for (const c of m.voci[mus].da) {
        const gia = perEs.get(c.exId);
        if (!gia || c.peso > gia.peso) perEs.set(c.exId, c);
      }
    }
    const da = [...perEs.values()].filter((c) => c.peso === 1);
    const serie = da.reduce((t, c) => t + c.serie, 0);
    const indirette = [...perEs.values()].filter((c) => c.peso === 0.5).reduce((t, c) => t + c.serie * 0.5, 0);
    out[rp] = { serie, da, indirette };
  }
  return out;
}

/** bp-4 §8.4: < mev[0] sotto; < mav[0] intorno al minimo efficace; ≤ mav[1] adattiva; ≤ mrv[1] verso il massimo. */
export function zonaRP(serie: number, lm: Landmark): ZonaRP {
  if (serie < lm.mev[0]) return 'sotto-mev';
  if (serie < lm.mav[0]) return 'mev';
  if (serie <= lm.mav[1]) return 'mav';
  if (serie <= lm.mrv[1]) return 'verso-mrv';
  return 'oltre-mrv';
}

const TESTI_ZONA: Readonly<Record<ZonaRP, string>> = {
  'sotto-mev': 'sotto il minimo indicativo',
  mev: 'intorno al minimo efficace',
  mav: 'nella fascia adattiva',
  'verso-mrv': 'verso il massimo recuperabile',
  'oltre-mrv': 'oltre il massimo indicativo',
};

/** bp-4 §8.5, testi neutri. */
export function testoZona(z: ZonaRP): string {
  return TESTI_ZONA[z];
}
