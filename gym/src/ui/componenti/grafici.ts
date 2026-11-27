/* Grafici SVG (INV-162, 172, 173): progressione per esercizio (disegnaGrafico r.3191–3216), sparkline (sparkSVG
   r.3000–3006), radar dei gruppi (r.3151–3175). Stesse stringhe della 1.0; i colori vengono dal CSS. I dati arrivano già
   calcolati (P10/P11): qui solo il disegno. I testi vengono da testi.ts (testo semplice, senza caratteri da escape:
   escono identici alla 1.0); il <b> colorato del radar resta qui e arriva a testo() come {nome}. */
import type { IdGruppo } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';
import { testo } from '../testi.ts';

/** Ordine, nome e colore dei gruppi come GRUPPI della 1.0 (r.1635–1642): copia locale, perché GRUPPI sta nel dominio
 *  (P03), non ancora unito al worktree di P07 (§0.4). */
const GRUPPI: readonly { readonly id: IdGruppo; readonly n: string; readonly c: string }[] = [
  { id: 'gambe', n: 'Gambe', c: 'var(--c1)' }, { id: 'dorso', n: 'Dorso', c: 'var(--c2)' },
  { id: 'petto', n: 'Petto', c: 'var(--c3)' }, { id: 'spalle', n: 'Spalle', c: 'var(--c4)' },
  { id: 'braccia', n: 'Braccia', c: 'var(--c5)' }, { id: 'core', n: 'Core', c: 'var(--c6)' },
];

/** Il contenuto del riquadro del grafico (box.innerHTML della 1.0): con meno di 2 punti il messaggio vuoto.
 *  punti: x = data della seduta (AAAA-MM-GG), y = valore migliore. unita ('kg' | 'rip') non entra nel disegno, come
 *  nella 1.0 (la frase sotto il grafico la scrive chi chiama); idGradiente sostituisce #ag per l'area. */
export function disegnaGrafico(punti: readonly { x: string; y: number }[], opz: { unita: string; idGradiente?: string }): string {
  if (punti.length < 2) {
    return '<div class="empty" style="padding:22px">' + esc(testo(punti.length ? 'grafico.unaSessione' : 'grafico.vuoto')) + '</div>';
  }
  const { w: W, h: H, margine: P } = COSTANTI.grafico;
  const n = punti.length;
  const xs = punti.map((_, i) => P + i * (W - 2 * P) / (n - 1));
  const vals = punti.map((p) => p.y);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 2; hi += 2; }
  const pad = (hi - lo) * 0.15;
  lo -= pad; hi += pad;
  const y = (v: number): number => H - P - (v - lo) * (H - 2 * P) / (hi - lo);
  const yi = (i: number): number => y(vals[i] ?? 0);
  const xi = (i: number): number => xs[i] ?? 0;
  const ln = xs.map((x, i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + yi(i).toFixed(1)).join(' ');
  const area = ln + ' L' + xi(n - 1).toFixed(1) + ' ' + String(H - P) + ' L' + xi(0).toFixed(1) + ' ' + String(H - P) + ' Z';
  const dots = xs.map((x, i) => '<circle class="dot" cx="' + x.toFixed(1) + '" cy="' + yi(i).toFixed(1) + '" r="3.6"/>').join('');
  const labs = [0, n - 1].map((i) => '<text class="lbl" x="' + String(xi(i)) + '" y="' + String(H - 8) + '" text-anchor="' +
    (i ? 'end' : 'start') + '">' + esc(fmtData(punti[i]?.x ?? '')) + '</text>').join('');
  const gridY = [0, 0.5, 1].map((f) => {
    const yy = (H - P) - f * (H - 2 * P);
    return '<line class="grid" x1="' + String(P) + '" y1="' + yy.toFixed(1) + '" x2="' + String(W - P) + '" y2="' + yy.toFixed(1) + '"/>';
  }).join('');
  const max = Math.max(...vals), min = Math.min(...vals);
  const riempi = opz.idGradiente ? ' style="fill:url(#' + esc(opz.idGradiente) + ')"' : '';
  return '<svg class="chart" viewBox="0 0 ' + String(W) + ' ' + String(H) + '" role="img" aria-label="' +
    esc(testo('grafico.etichetta')) + '">' +
    gridY + '<line class="axis" x1="' + String(P) + '" y1="' + String(H - P) + '" x2="' + String(W - P) + '" y2="' + String(H - P) + '"/>' +
    '<text class="lbl" x="' + String(P - 4) + '" y="' + String(y(max) + 3) + '" text-anchor="end">' + String(max) + '</text>' +
    '<text class="lbl" x="' + String(P - 4) + '" y="' + String(y(min) + 3) + '" text-anchor="end">' + String(min) + '</text>' +
    '<path class="ar"' + riempi + ' d="' + area + '"/><path class="ln" d="' + ln + '"/>' + dots + labs + '</svg>';
}

/** Sparkline 96×30 (r.3000–3006); '' senza valori. */
export function sparkSVG(valori: readonly number[]): string {
  if (valori.length === 0) return '';
  const { w: W, h: H } = COSTANTI.spark;
  const mn = Math.min(...valori), mx = Math.max(...valori), k = mx > mn ? (H - 6) / (mx - mn) : 0;
  const pts = valori.map((v, i) => [3 + i * (W - 6) / Math.max(1, valori.length - 1), H - 3 - (v - mn) * k] as const);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const l = pts[pts.length - 1] ?? [0, 0];
  return '<svg class="spark" viewBox="0 0 ' + String(W) + ' ' + String(H) + '" aria-hidden="true"><path d="' + d + '"/>' +
    '<circle cx="' + l[0].toFixed(1) + '" cy="' + l[1].toFixed(1) + '" r="3"/></svg>';
}

/** Radar dei 6 gruppi (r.3151–3175): il contenuto della card «Equilibrio» dopo l'occhiello, cioè
 *  `<div class="radarwrap"><svg …></svg></div>` più, se c'è, la frase sul gruppo meno allenato fra gli `attivi`
 *  (i gruppi che la scheda allena) quando ha meno della metà del volume massimo. valori = volume per gruppo. */
export function radarSVG(valori: Readonly<Record<IdGruppo, number>>, attivi: readonly IdGruppo[]): string {
  const { r: R, cx: CX, cy: CY, w, h } = COSTANTI.radar;
  const N = GRUPPI.length;
  const max = Math.max(...GRUPPI.map((g) => valori[g.id]));
  const ang = (i: number): number => (-Math.PI / 2) + i * 2 * Math.PI / N;
  const pt = (i: number, f: number): [number, number] => [CX + Math.cos(ang(i)) * R * f, CY + Math.sin(ang(i)) * R * f];
  const coppia = (p: readonly number[]): string => p.map((x) => x.toFixed(1)).join(',');
  let web = '';
  for (const f of [0.25, 0.5, 0.75, 1]) {
    web += '<polygon class="web" points="' + GRUPPI.map((_, i) => coppia(pt(i, f))).join(' ') + '"/>';
  }
  const spokes = GRUPPI.map((_, i) => {
    const p = pt(i, 1);
    return '<line class="spoke" x1="' + String(CX) + '" y1="' + String(CY) + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '"/>';
  }).join('');
  const pts = GRUPPI.map((g, i) => pt(i, Math.max(0.04, max > 0 ? valori[g.id] / max : 0)));
  const area = '<polygon class="area" points="' + pts.map(coppia).join(' ') + '"/>';
  const dots = pts.map((p) => '<circle class="pt" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3"/>').join('');
  const labs = GRUPPI.map((g, i) => {
    const p = pt(i, 1.26);
    const anchor = Math.abs(p[0] - CX) < 6 ? 'middle' : (p[0] > CX ? 'start' : 'end');
    return '<text class="lbl" x="' + p[0].toFixed(1) + '" y="' + (p[1] + 3).toFixed(1) + '" text-anchor="' + anchor + '">' +
      g.n.toUpperCase() + '</text>';
  }).join('');
  const debole = GRUPPI.filter((g) => attivi.includes(g.id)).sort((a, b) => valori[a.id] - valori[b.id])[0];
  return '<div class="radarwrap"><svg class="radar" viewBox="0 0 ' + String(w) + ' ' + String(h) +
    '" role="img" aria-label="' + esc(testo('radar.etichetta')) + '">' + web + spokes + area + dots + labs + '</svg></div>' +
    (debole && valori[debole.id] < max * 0.5 ? '<p class="muted" style="margin-top:4px">' +
      testo('radar.debole', { nome: '<b style="color:' + debole.c + '">' + esc(debole.n) + '</b>' }) + '</p>' : '');
}
