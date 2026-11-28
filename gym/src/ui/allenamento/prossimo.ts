/* Card «Prossimo allenamento» (INV-070, r.2099–2126): visibile solo se il giorno ha esercizi e la seduta non è
   iniziata. Pura. «Inizia» e «Inizia in modalità trainer» sono azioni che scrivono (azioni.inizia). */
import { esc } from '../dom.ts';
import { colorEx } from '../colori.ts';
import type { ModelloProssimo } from './modello.ts';

export function prossimoHtml(p: ModelloProssimo | null): string {
  if (!p) return '';
  const righe = p.righe.map((r) => '<li style="--exc:' + colorEx(r.id) + '"><span class="dot"></span>' +
    '<span class="nm">' + (r.ss ? '<b class="ss">⇄ </b>' : '') + esc(r.nome) + '</span>' +
    '<span class="kg">' + esc(r.txt) + '</span>' +
    (r.su ? '<span class="up">' + esc(r.delta) + '</span>' : '<span class="same">' + esc(r.serieTxt) + '</span>') + '</li>').join('');
  return '<div class="nxt"><div class="r">' +
    '<div class="badge"><b>' + esc(p.giorno) + '</b><span>GIORNO</span></div>' +
    '<div class="grow"><div class="eyebrow">Prossimo allenamento</div><h3>' + esc(p.nome) + '</h3>' +
    '<div class="meta" data-testid="prossimo-meta">' + String(p.esercizi) + ' esercizi · ' + String(p.serie) + ' serie · <b>~' + String(p.minuti) +
    ' min</b><br>ultima volta: ' + esc(p.quando) + '</div></div></div>' +
    '<ul>' + righe + '</ul>' +
    '<button class="btn pri go" data-a="inizia">▶ Inizia l\'allenamento</button>' +
    '<button class="btn go" data-a="inizia-focus">🔍 Inizia in modalità trainer</button></div>';
}
