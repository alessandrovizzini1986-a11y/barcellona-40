/* Riscaldamento e stretching finale (INV-104…106, r.2553–2577): pure. Lo stato vive nella seduta (warm.w0, warm.w1,
   warm.stretch, warmOpen); il disegno non la crea mai. */
import { esc } from '../dom.ts';
import type { ModelloStretch, ModelloWarm } from './modello.ts';

export function riscaldamentoHtml(w: ModelloWarm | null): string {
  if (!w) return '';
  if (w.ridotto) {
    return '<div class="card warm done"><button class="hd" data-a="warmapri"><b>✓ Riscaldamento fatto</b><span class="tot">' +
      String(w.minuti) + ' min · tocca per riaprire</span></button></div>';
  }
  return '<div class="card warm' + (w.completo ? ' fatto' : '') + '">' +
    '<div class="hd"><b>🔥 Riscaldamento</b><span class="tot">' + String(w.fatti) + '/' + String(w.voci.length) + ' · ' + String(w.minuti) +
    ' min</span></div><ul>' +
    w.voci.map((x, i) => '<li class="' + (x.ok ? 'ok' : '') + '">' +
      '<button class="tk" data-a="warm" data-i="' + String(i) + '" aria-pressed="' + String(x.ok) + '" aria-label="' + esc(x.n) + ' fatto">✓</button>' +
      '<span class="tx"><b>' + esc(x.n) + ' · ' + String(x.min) + '\'</b><span>' + esc(x.d) + '</span></span>' +
      '<button class="go" data-a="warmgo" data-i="' + String(i) + '">▶ ' + String(x.min) + '\'</button></li>').join('') +
    '</ul></div>';
}

export function stretchingHtml(st: ModelloStretch | null): string {
  if (!st) return '';
  return '<div class="card warm"><div class="hd"><b>🧘 Stretching finale</b><span class="tot">' + String(st.min) + ' min</span></div><ul>' +
    '<li class="' + (st.ok ? 'ok' : '') + '"><button class="tk" data-a="stretch" aria-pressed="' + String(st.ok) +
    '" aria-label="Defaticamento fatto">✓</button>' +
    '<span class="tx"><b>Defaticamento</b><span>' + esc(st.d) + '</span></span>' +
    '<button class="go" data-a="stretchgo">▶ ' + String(st.min) + '\'</button></li></ul></div>';
}
