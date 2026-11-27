/* Pittogrammi «partenza → arrivo» (posaSVG/figuraSVG r.1404–1430, INV-025): stesse stringhe SVG della 1.0.
   Le parti in `hi` sono var(--acc), il resto var(--ink): nella 2.0 --ink è un alias di --testo definito su .fig in
   componenti.css, così la stringa resta quella della 1.0. */
import type { Figure, ParteEvidenziata, Posa, Pt } from '../../types.ts';

/** Una posa → elementi SVG nel riquadro 100×100; dx sposta in orizzontale tutte le x (0 = come la 1.0). */
export function posaSVG(p: Posa, dx: number): string {
  const hi = p.hi ?? [];
  const col = (k: ParteEvidenziata): string => (hi.includes(k) ? 'var(--acc)' : 'var(--ink)');
  const x = (n: number): number => n + dx;
  const pl = (pts: readonly Pt[], k: ParteEvidenziata): string =>
    `<polyline points="${pts.map((q) => `${x(q[0])},${q[1]}`).join(' ')}" stroke="${col(k)}"/>`;
  let s = '';
  for (const e of p.eq ?? []) {
    if (e[0] === 'l') s += `<line class="eq" x1="${x(e[1])}" y1="${e[2]}" x2="${x(e[3])}" y2="${e[4]}"/>`;
    if (e[0] === 'r') s += `<rect class="eq" x="${x(e[1])}" y="${e[2]}" width="${e[3]}" height="${e[4]}" rx="1.5"/>`;
    if (e[0] === 'd') {
      s += `<line class="eq" x1="${x(e[1] - 6)}" y1="${e[2]}" x2="${x(e[1] + 6)}" y2="${e[2]}"/>` +
        `<circle class="eqf" cx="${x(e[1] - 6)}" cy="${e[2]}" r="2.6"/><circle class="eqf" cx="${x(e[1] + 6)}" cy="${e[2]}" r="2.6"/>`;
    }
    if (e[0] === 'b') s += `<line class="eq" x1="${x(e[1] - e[3] / 2)}" y1="${e[2]}" x2="${x(e[1] + e[3] / 2)}" y2="${e[2]}"/>`;
    if (e[0] === 'e') s += `<line class="el" x1="${x(e[1])}" y1="${e[2]}" x2="${x(e[3])}" y2="${e[4]}"/>`;
  }
  s += pl([p.sh, p.hip], 'torso');
  if (p.leg2) s += pl([p.hip, ...p.leg2], 'leg2');
  s += pl([p.hip, ...p.leg], 'leg');
  if (p.arm2) s += pl([p.sh, ...p.arm2], 'arm2');
  s += pl([p.sh, ...p.arm], 'arm');
  s += `<circle cx="${x(p.h[0])}" cy="${p.h[1]}" r="6.5" fill="${col('torso')}" stroke="none"/>`;
  return s;
}

/** Il pittogramma intero: partenza, freccia, arrivo; '' se l'esercizio non ha FIG. La 1.0 non passava mai la classe:
 *  `class="fig "` con lo spazio, identico. */
export function figuraSVG(id: string, fig: Figure): string {
  const f = Object.hasOwn(fig, id) ? fig[id] : undefined;
  if (!f) return '';
  return '<svg class="fig " viewBox="0 0 224 100" aria-hidden="true">' +
    '<g>' + posaSVG(f[0], 0) + '</g>' +
    '<path class="fa" d="M104 50 L120 50 M114 44 L120 50 L114 56"/>' +
    '<g transform="translate(124,0)">' + posaSVG(f[1], 0) + '</g></svg>';
}
