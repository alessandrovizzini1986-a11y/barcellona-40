/* Spotlight Tour: la geometria, in funzioni PURE (nessun DOM, testate in Node). Il motore misura il bersaglio e le zone
   dello schermo (safe area, testata, nav, Focus Bar) e qui decide quanto scorrere, dove sta il buco e dove sta la card
   (SPEC-TOUR §2.6–2.9). Il motore muove la card solo in verticale: centraggio e safe area laterale sono nel CSS. */
import { COSTANTI } from '../../costanti.ts';

export const GEOMETRIA = {
  margine: COSTANTI.tutorial.margine,  // 8: il buco gonfia il bersaglio di 8 px per lato
  gap: 12,                             // fra buco e card
  gapStretto: 8,                       // se col gap pieno mancano pochi px, la card si stringe fin qui (mai sopra il bersaglio)
  respiro: 8,                          // sotto la testata, sopra nav e Focus Bar
  raggio: 14,                          // angoli del buco e dell'anello (= --r2)
  bordo: 6,                            // il buco non arriva mai a meno di 6 px dai lati
  minBuco: 16,                         // sotto, niente buco
  minVisibile: 24,                     // parte di buco che deve restare visibile quando la card si sovrappone
  tolleranzaLato: 8,                   // a parità (±8 px) la card sovrapposta va in basso
  minCima: 64,                         // card sovrapposta su un bersaglio «cima»: se in cima ne restano tanti px, va in basso
} as const;

export interface Rett { x: number; y: number; w: number; h: number }
export interface Zone {
  vw: number; vh: number;
  /** bordo alto utile per la card: env(safe-area-inset-top) + 8 */
  alto: number;
  /** bordo basso utile: min(safe-area-bottom − 8, nav.top − 8, focusBar.top − 8, avvisoPerso.top − 8) */
  basso: number;
  /** bordo basso di #testata, o del banner d'aggiornamento fisso sotto di lei (0 se non c'è) */
  testata: number;
  /** testata + 2: il buco non sale sotto la testata sticky */
  cimaBuco: number;
  /** min(nav.top, focusBar.top, avvisoPerso.top) − 2: il buco non scopre nav, Focus Bar né l'avviso fisso */
  fondoBuco: number;
}
export type Lato = 'centro' | 'sotto' | 'sopra' | 'sovrapposta-basso' | 'sovrapposta-alto';

const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/** Il più piccolo rettangolo che contiene entrambi. */
export function unisci(a: Rett, b: Rett): Rett {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Il bersaglio gonfiato del margine (mv in verticale, se il passo lo stringe), stretto fra i bordi laterali, la testata
 *  e nav/Focus Bar; null se resta troppo poco. */
export function buco(t: Rett, z: Zone, mv: number = GEOMETRIA.margine): Rett | null {
  const m = GEOMETRIA.margine;
  const x = Math.max(GEOMETRIA.bordo, t.x - m), x2 = Math.min(z.vw - GEOMETRIA.bordo, t.x + t.w + m);
  const y = Math.max(z.cimaBuco, t.y - mv), y2 = Math.min(z.fondoBuco, t.y + t.h + mv);
  if (x2 - x < GEOMETRIA.minBuco || y2 - y < GEOMETRIA.minBuco) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

/** Fuori dalla fascia instabile della testata (CRITICA G1). Oltre COSTANTI.headerCompattoPx (60) la testata si compatta di
 *  61–64 px (66 con «N′ in corso»), sotto si riapre: se lo scorrimento la fa cambiare, lo scroll anchoring (dove c'è)
 *  sposta lo scorrimento della stessa misura e può riportarlo oltre la soglia, avanti e indietro a ogni frame. Quindi
 *  la fascia instabile dipende da com'è la testata ADESSO (`compatta`):
 *  - aperta: instabile 61–130 (si compatta e ricade sotto 60); si va al bordo più vicino, 60 o 131; con una pagina corta
 *    (131 non regge a testata compatta) a 60;
 *  - compatta: instabile 1–60 (si riapre e risale sopra 60); si va a 0 (in cima non c'è ancoraggio) o a 61 (resta
 *    compatta), il più vicino, 0 se 61 è oltre il massimo.
 *  Sono stabili 0, ogni valore ≥ 131 e i valori che non cambiano la testata. Con `versoCompatta` (il bersaglio non sta
 *  insieme alla card, R3) si va sul bordo che tiene la testata compatta, 61 o 131, se la pagina lo regge: la testata
 *  compatta lascia 61 px in più al bersaglio, e la card copre meno della sua cima (giro 2, difetto 2). */
export function fuoriDallaFascia(v: number, max: number, compatta: boolean, versoCompatta = false): number {
  const s = COSTANTI.headerCompattoPx, alto = s + 71;
  if (compatta) {
    if (v <= 0 || v > s) return v;
    return (v <= (s + 1) / 2 && !versoCompatta) || max < s + 1 ? 0 : s + 1;
  }
  if (v <= s || v >= alto) return v;
  return (v - s <= alto - v && !versoCompatta) || max - 70 < alto ? s : alto;
}

/** Lo scorrimento che porta il gruppo buco + card nella zona utile (t e z misurati ora, c = altezza della card,
 *  compatta = la testata è compatta adesso, mv = margine verticale del buco):
 *  R1 card sotto, gruppo centrato sotto la testata; R2 card sopra (anche sulla testata velata); R3 bersaglio troppo alto,
 *  se ne mostra la cima (e nella fascia si sceglie la testata compatta). R1 e R2 valgono anche col gap stretto (8 invece di 12), così pochi px non bastano a far coprire
 *  il bersaglio dalla card. Mai sotto 0, mai oltre max, mai nella fascia instabile della testata. */
export function pianoScorrimento(t: Rett, z: Zone, c: number, scrollY: number, max: number, compatta: boolean,
  mv: number = GEOMETRIA.margine): number {
  const hb = t.h + 2 * mv, cima = z.testata + GEOMETRIA.respiro, lc = z.basso - cima, lt = z.basso - z.alto;
  let yb = cima, entra = false;
  for (const g of [GEOMETRIA.gap, GEOMETRIA.gapStretto]) {
    if (hb + g + c <= lc) { yb = cima + (lc - (hb + g + c)) / 2; entra = true; break; }
    if (hb <= lc && c + g + hb <= lt) { yb = Math.max(cima, z.alto + (lt - (c + g + hb)) / 2 + c + g); entra = true; break; }
  }
  return fuoriDallaFascia(clamp(Math.round(scrollY + t.y - (yb + mv)), 0, max), max, compatta, !entra);
}

/** Dove sta la card (y del bordo alto) e quale parte del buco resta scoperta. La card non sta MAI sopra il buco: quando
 *  si sovrappone al bersaglio il buco mostra solo la parte libera, sul lato che lascia vedere più bersaglio (a parità in
 *  basso). Con `cima` (il testo del passo parla della cima del bersaglio: l'anello dell'hero, l'intestazione della rampa,
 *  il campo del carico) la card va in basso e lascia vedere la cima se ne restano almeno minCima px (giro 2, D-T6). */
export function posizionaCard(b: Rett | null, z: Zone, c: number, cima = false): { y: number; lato: Lato; buco: Rett | null } {
  const g = GEOMETRIA.gap, gs = GEOMETRIA.gapStretto, zona = z.basso - z.alto;
  if (!b) return { y: Math.round(z.alto + Math.max(0, (zona - c) / 2)), lato: 'centro', buco: null };
  let y: number, lato: Lato;
  if (z.basso - (b.y + b.h + g) >= c) { y = b.y + b.h + g; lato = 'sotto'; }
  else if (b.y - g - z.alto >= c) { y = b.y - g - c; lato = 'sopra'; }
  else if (z.basso - (b.y + b.h + gs) >= c) { y = b.y + b.h + gs; lato = 'sotto'; }
  else if (b.y - gs - z.alto >= c) { y = b.y - gs - c; lato = 'sopra'; }
  else {
    const visBasso = (z.basso - c - g) - Math.max(b.y, z.alto), visAlto = (b.y + b.h) - (z.alto + c + g);
    if ((cima && visBasso >= GEOMETRIA.minCima) || visBasso >= visAlto - GEOMETRIA.tolleranzaLato) { y = z.basso - c; lato = 'sovrapposta-basso'; }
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
