/* Geometria della mappa muscolare (contratto §3.12, bp-3 §9.5): figura stilizzata «a piastre», disegnata da zero.
   Riquadro di ogni figura 200×440 con asse centrale x = 100: si disegna la metà con x ≥ 100 e la si specchia
   (x' = 200 − x). Coordinate di partenza di bp-3 (prototipo proto/mappa.mjs, guardato in Chromium); i test controllano
   id, viste, simmetria e distanza dei baricentri, non la forma. */
import type { IdMuscolo } from '../../types.ts';

export type Punto = readonly [number, number];
export type VistaMappa = 'davanti' | 'dietro';
export interface Regione { readonly m: IdMuscolo; readonly vista: VistaMappa; readonly punti: readonly Punto[] }

export const REGIONI: readonly Regione[] = [
  // ---- davanti ----
  { m: 'trapezio', vista: 'davanti', punti: [[106, 60], [124, 70], [108, 72]] },
  { m: 'deltoidi-ant', vista: 'davanti', punti: [[126, 70], [142, 74], [146, 92], [136, 102], [126, 88]] },
  { m: 'deltoidi-lat', vista: 'davanti', punti: [[142, 74], [152, 80], [156, 100], [146, 92]] },
  { m: 'pettorali', vista: 'davanti', punti: [[102, 74], [124, 72], [126, 88], [136, 102], [128, 116], [102, 116]] },
  { m: 'bicipiti', vista: 'davanti', punti: [[140, 106], [152, 102], [158, 130], [154, 148], [144, 146], [140, 126]] },
  { m: 'avambracci', vista: 'davanti', punti: [[144, 152], [156, 150], [164, 188], [160, 210], [150, 210], [146, 186]] },
  { m: 'addominali', vista: 'davanti', punti: [[102, 120], [122, 120], [120, 198], [102, 202]] },
  { m: 'obliqui', vista: 'davanti', punti: [[124, 120], [136, 110], [140, 150], [134, 186], [122, 198]] },
  { m: 'adduttori', vista: 'davanti', punti: [[102, 214], [112, 214], [114, 262], [104, 262]] },
  { m: 'quadricipiti', vista: 'davanti', punti: [[114, 212], [136, 206], [142, 252], [136, 300], [120, 306], [114, 262]] },
  // ---- dietro ----
  { m: 'trapezio', vista: 'dietro', punti: [[102, 58], [112, 58], [132, 70], [118, 84], [102, 100]] },
  { m: 'deltoidi-post', vista: 'dietro', punti: [[128, 72], [146, 76], [150, 96], [138, 102], [128, 88]] },
  { m: 'deltoidi-lat', vista: 'dietro', punti: [[146, 76], [154, 82], [156, 100], [150, 96]] },
  { m: 'dorso-alto', vista: 'dietro', punti: [[102, 100], [118, 84], [128, 90], [126, 120], [102, 126]] },
  { m: 'dorsali', vista: 'dietro', punti: [[128, 90], [138, 104], [136, 148], [122, 178], [114, 172], [126, 120]] },
  { m: 'lombari', vista: 'dietro', punti: [[102, 128], [124, 122], [113, 172], [121, 180], [120, 204], [102, 206]] },
  { m: 'tricipiti', vista: 'dietro', punti: [[140, 106], [152, 102], [158, 130], [154, 148], [144, 146], [140, 126]] },
  { m: 'avambracci', vista: 'dietro', punti: [[144, 152], [156, 150], [164, 188], [160, 210], [150, 210], [146, 186]] },
  { m: 'glutei', vista: 'dietro', punti: [[102, 208], [120, 204], [138, 214], [140, 246], [120, 256], [102, 250]] },
  { m: 'femorali', vista: 'dietro', punti: [[104, 256], [122, 258], [140, 250], [138, 300], [122, 308], [108, 296]] },
  { m: 'polpacci', vista: 'dietro', punti: [[110, 318], [134, 314], [138, 350], [130, 386], [116, 388], [110, 356]] },
];

/** Sagoma neutra, non interattiva (bp-3 §9.5): testa (ellisse 100,34 r 20×24), collo, mani, tibie, piedi. Stessa
 *  forma davanti e dietro; il riempimento e il bordo vengono dal CSS (.sagoma). */
const CORPO = 'M80 34a20 24 0 1 0 40 0a20 24 0 1 0-40 0Z' +
  'M94 54h12a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-12a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z' +
  'M149 222a8 11 0 1 0 16 0a8 11 0 1 0-16 0Z' + 'M35 222a8 11 0 1 0 16 0a8 11 0 1 0-16 0Z' +
  'M118 308L136 302L134 400L120 402Z' + 'M82 308L64 302L66 400L80 402Z' +
  'M116 404L136 404L140 416L114 416Z' + 'M84 404L64 404L60 416L86 416Z';
export const SAGOMA: Readonly<Record<VistaMappa, string>> = { davanti: CORPO, dietro: CORPO };

/** Le due figure nell'unico <svg viewBox="0 0 430 460">: davanti in translate(0,10), dietro in translate(230,10). */
export const ORIGINE: Readonly<Record<VistaMappa, Punto>> = { davanti: [0, 10], dietro: [230, 10] };
export const VIEWBOX = { w: 430, h: 460 } as const;

/** La metà sinistra dalla destra: x' = 200 − x, in ordine inverso (il poligono resta orientato). */
export const specchia = (p: readonly Punto[]): Punto[] => p.map(([x, y]): Punto => [200 - x, y]).reverse();

/** «x,y x,y …» per l'attributo points. */
export const poligono = (p: readonly Punto[]): string => p.map(([x, y]) => String(x) + ',' + String(y)).join(' ');

/** Media dei vertici: il punto di riferimento del «tocco vicino» (bp-3 §9.6). */
export function baricentro(p: readonly Punto[]): Punto {
  const n = p.length || 1;
  return [p.reduce((t, q) => t + q[0], 0) / n, p.reduce((t, q) => t + q[1], 0) / n];
}

/** bp-3 §9.6: il muscolo col baricentro più vicino a (x, y) della figura (coordinate del riquadro 200×440, entrambe
 *  le metà), entro `raggio` unità; null se nessuno è abbastanza vicino. */
export function muscoloVicino(vista: VistaMappa, x: number, y: number, raggio: number): IdMuscolo | null {
  let migliore: IdMuscolo | null = null, dm = raggio;
  for (const r of REGIONI) {
    if (r.vista !== vista) continue;
    for (const lato of [r.punti, specchia(r.punti)]) {
      const [cx, cy] = baricentro(lato);
      const dd = Math.hypot(cx - x, cy - y);
      if (dd <= dm) { dm = dd; migliore = r.m; }
    }
  }
  return migliore;
}
