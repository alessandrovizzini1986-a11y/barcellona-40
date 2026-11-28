/* Spotlight Tour: la geometria, in funzioni PURE (nessun DOM, testate in Node). Il motore misura il bersaglio e le zone
   dello schermo (safe area, testata, nav, Focus Bar) e qui decide quanto scorrere, dove sta il buco e dove sta la card
   (SPEC-TOUR §2.6–2.9). Il motore muove la card solo in verticale: centraggio e safe area laterale sono nel CSS. */
import { COSTANTI } from '../../costanti.ts';

export const GEOMETRIA = {
  margine: COSTANTI.tutorial.margine,  // 8: il buco gonfia il bersaglio di 8 px per lato
  gap: 12,                             // fra buco e card
  respiro: 8,                          // sotto la testata, sopra nav e Focus Bar
  raggio: 14,                          // angoli del buco e dell'anello (= --r2)
  bordo: 6,                            // il buco non arriva mai a meno di 6 px dai lati
  minBuco: 16,                         // sotto, niente buco
  minVisibile: 24,                     // parte di buco che deve restare visibile quando la card si sovrappone
  tolleranzaLato: 8,                   // a parità (±8 px) la card sovrapposta va in basso
} as const;

export interface Rett { x: number; y: number; w: number; h: number }
export interface Zone {
  vw: number; vh: number;
  /** bordo alto utile per la card: env(safe-area-inset-top) + 8 */
  alto: number;
  /** bordo basso utile: min(safe-area-bottom − 8, nav.top − 8, focusBar.top − 8) */
  basso: number;
  /** bordo basso di #testata (0 se non c'è) */
  testata: number;
  /** testata + 2: il buco non sale sotto la testata sticky */
  cimaBuco: number;
  /** min(nav.top, focusBar.top) − 2: il buco non scopre nav né Focus Bar */
  fondoBuco: number;
}
export type Lato = 'centro' | 'sotto' | 'sopra' | 'sovrapposta-basso' | 'sovrapposta-alto';

const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/** Il più piccolo rettangolo che contiene entrambi. */
export function unisci(a: Rett, b: Rett): Rett {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Il bersaglio gonfiato del margine, stretto fra i bordi laterali, la testata e nav/Focus Bar; null se resta troppo poco. */
export function buco(t: Rett, z: Zone): Rett | null {
  const m = GEOMETRIA.margine;
  const x = Math.max(GEOMETRIA.bordo, t.x - m), x2 = Math.min(z.vw - GEOMETRIA.bordo, t.x + t.w + m);
  const y = Math.max(z.cimaBuco, t.y - m), y2 = Math.min(z.fondoBuco, t.y + t.h + m);
  if (x2 - x < GEOMETRIA.minBuco || y2 - y < GEOMETRIA.minBuco) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

/** Fuori dalla fascia instabile della testata (CRITICA G1): oltre COSTANTI.headerCompattoPx (60) la testata si compatta di
 *  61–64 px (66 con «N′ in corso») e lo scroll anchoring di Chrome riporta indietro lo scorrimento, che oscilla senza fine
 *  fra 61 e 130. Si va al bordo più vicino: 60 o 131; con una pagina corta (131 non regge a testata compatta) a 60. */
export function fuoriDallaFascia(v: number, max: number): number {
  const s = COSTANTI.headerCompattoPx, alto = s + 71;
  if (v <= s || v >= alto) return v;
  return v - s <= alto - v || max - 70 < alto ? s : alto;
}

/** Lo scorrimento che porta il gruppo buco + card nella zona utile (t e z misurati ora, c = altezza della card):
 *  R1 card sotto, gruppo centrato sotto la testata; R2 card sopra (anche sulla testata velata); R3 bersaglio troppo alto,
 *  se ne mostra la cima. Mai sotto 0, mai oltre max, mai nella fascia instabile della testata. */
export function pianoScorrimento(t: Rett, z: Zone, c: number, scrollY: number, max: number): number {
  const m = GEOMETRIA.margine, g = GEOMETRIA.gap;
  const hb = t.h + 2 * m, cima = z.testata + GEOMETRIA.respiro, lc = z.basso - cima, lt = z.basso - z.alto;
  let yb: number;
  if (hb + g + c <= lc) yb = cima + (lc - (hb + g + c)) / 2;
  else if (hb <= lc && c + g + hb <= lt) yb = Math.max(cima, z.alto + (lt - (c + g + hb)) / 2 + c + g);
  else yb = cima;
  return fuoriDallaFascia(clamp(Math.round(scrollY + t.y - (yb + m)), 0, max), max);
}

/** Dove sta la card (y del bordo alto) e quale parte del buco resta scoperta. La card non sta MAI sopra il buco: quando
 *  si sovrappone al bersaglio (sul lato che lascia vederne di più, a parità in basso) il buco mostra solo la parte libera. */
export function posizionaCard(b: Rett | null, z: Zone, c: number): { y: number; lato: Lato; buco: Rett | null } {
  const g = GEOMETRIA.gap, zona = z.basso - z.alto;
  if (!b) return { y: Math.round(z.alto + Math.max(0, (zona - c) / 2)), lato: 'centro', buco: null };
  let y: number, lato: Lato;
  if (z.basso - (b.y + b.h + g) >= c) { y = b.y + b.h + g; lato = 'sotto'; }
  else if (b.y - g - z.alto >= c) { y = b.y - g - c; lato = 'sopra'; }
  else {
    const visBasso = (z.basso - c - g) - Math.max(b.y, z.alto), visAlto = (b.y + b.h) - (z.alto + c + g);
    if (visBasso >= visAlto - GEOMETRIA.tolleranzaLato) { y = z.basso - c; lato = 'sovrapposta-basso'; }
    else { y = z.alto; lato = 'sovrapposta-alto'; }
  }
  y = Math.round(clamp(y, z.alto, Math.max(z.alto, z.basso - c)));
  let resto: Rett | null = b;
  if (lato === 'sovrapposta-basso') {
    const fondo = Math.min(b.y + b.h, y - g);
    resto = fondo - b.y >= GEOMETRIA.minVisibile ? { ...b, h: fondo - b.y } : null;
  } else if (lato === 'sovrapposta-alto') {
    const cima = Math.max(b.y, y + c + g);
    resto = b.y + b.h - cima >= GEOMETRIA.minVisibile ? { ...b, y: cima, h: b.y + b.h - cima } : null;
  }
  return { y, lato, buco: resto };
}

/** Raggio degli angoli del buco: quello dell'anello, ridotto sui buchi stretti o bassi. */
export const raggioDi = (b: Rett): number => Math.min(GEOMETRIA.raggio, b.w / 2, b.h / 2);

const n1 = (v: number): string => String(Math.round(v * 10) / 10);

/** Il velo bucato: clip-path path(evenodd, …) col rettangolo dello schermo e il buco ad angoli tondi; '' = velo pieno. */
export function tracciaVelo(b: Rett | null, vw: number, vh: number): string {
  if (!b) return '';
  const r = raggioDi(b), x = b.x, y = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
  const arco = (ax: number, ay: number): string => 'A' + n1(r) + ' ' + n1(r) + ' 0 0 1 ' + n1(ax) + ' ' + n1(ay);
  return 'path(evenodd, "M0 0H' + n1(vw) + 'V' + n1(vh) + 'H0Z' +
    'M' + n1(x + r) + ' ' + n1(y) + 'H' + n1(x2 - r) + arco(x2, y + r) + 'V' + n1(y2 - r) + arco(x2 - r, y2) +
    'H' + n1(x + r) + arco(x, y2 - r) + 'V' + n1(y + r) + arco(x + r, y) + 'Z")';
}
