/* Hero della seduta (INV-068, r.2216–2244): anello col % FATTO, giorno, sottotitolo, tre KPI, barra della scheda,
   interruttore del personal trainer (decisione 2 di P14: <label> con <input type="checkbox" switch>, così su iOS il
   tocco vibra da solo; la vista ascolta `change`); i pannelli voce e schermo li accoda la vista (pannello-voce.ts). Pura.
   Testi e numeri della 1.0 (volume con toLocaleString it-IT, INV-047). */
import { esc } from '../dom.ts';
import { fmtOra } from '../formato.ts';
import { ringSVG } from '../componenti/anello.ts';
import type { ModelloHero } from './modello.ts';

export function heroHtml(h: ModelloHero | null, pannelli = ''): string {
  if (!h) return '';
  const p = h.prog;
  return '<div class="top"><div class="ring">' + ringSVG(h.pct, 104) +
    '<div class="mid"><b data-testid="hero-pct">' + String(Math.round(h.pct * 100)) + '%</b><i>FATTO</i></div></div>' +
    '<div class="grow"><div class="eyebrow">Giorno ' + esc(h.giorno) + '</div>' +
    '<div class="dayname">' + esc(h.nome) + '</div>' +
    '<div class="sub">' + (h.inizio ? '▶ iniziato alle ' + esc(fmtOra(h.inizio)) : 'pronto — spunta la prima serie per partire') +
    (h.luogo ? '<br>📍 ' + esc(h.luogo) : '') + '</div></div></div>' +
    '<div class="kpis"><div><b class="tnum" data-testid="hero-serie">' + String(h.fatte) + '<span class="di">/' + String(h.tot) + '</span></b><span>serie</span></div>' +
    '<div class="v"><b class="tnum" data-testid="hero-volume">' + esc(Math.round(h.vol).toLocaleString('it-IT')) + '</b><span>volume kg</span></div>' +
    '<div class="t"><b class="tnum" data-testid="hero-minuti">' + String(h.minuti) + '′</b><span>durata</span></div></div>' +
    '<div class="sprog"><div class="t"><span>' + esc(h.schedaNome) + ' · seduta <b>' + String(Math.min(p.fatte + 1, p.previste)) + '</b> di ' +
    String(p.previste) + '</span><span>' + (p.streak ? '🔥 ' + String(p.streak) + ' sett. ' + (p.streak === 1 ? 'piena' : 'piene') : String(p.pct) + '%') +
    '</span></div><div class="bar"><i style="width:' + String(p.pct) + '%"></i></div></div>' +
    '<label class="fx-pt' + (h.pt ? ' on' : '') + '">🧑‍🏫 <span>Oggi seguito dal personal trainer</span>' +
    '<input type="checkbox" switch data-a="pt"' + (h.pt ? ' checked' : '') + '><span class="sw" aria-hidden="true"></span></label>' + pannelli;
}
