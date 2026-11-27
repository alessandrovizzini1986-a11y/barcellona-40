/* Anello di progresso (ringSVG r.2211–2215, INV-069). Senza opzioni la stringa è identica alla 1.0; il colore pieno
   dell'identità arriva dal CSS (.ring .fg → url(#rg), lime → ciano, C-27). */
import { esc } from '../dom.ts';

/** opz.gradiente: tratto url(#rg) anche fuori da .ring; opz.colore: tratto di quel colore (vince sul gradiente). */
export function ringSVG(pct: number, size: number, opz?: { gradiente?: boolean; colore?: string }): string {
  const r = size / 2 - (size > 60 ? 4.5 : 2), c = 2 * Math.PI * r;
  const tratto = opz?.colore ? opz.colore : opz?.gradiente ? 'url(#rg)' : '';
  const stile = tratto ? ` style="stroke:${esc(tratto)}"` : '';
  return `<svg viewBox="0 0 ${size} ${size}"><circle class="bgc" cx="${size / 2}" cy="${size / 2}" r="${r}"/>` +
    `<circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c.toFixed(1)}" ` +
    `stroke-dashoffset="${(c * (1 - pct)).toFixed(1)}"${stile}/></svg>`;
}
