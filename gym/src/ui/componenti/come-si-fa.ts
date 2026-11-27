/* Foglio «Come si fa» (apriSheet r.3439–3459, INV-223): contenuto identico alla 1.0, dentro apriFoglio su #sheetHost.
   Ogni testo passa da esc (INV-225: la 1.0 lasciava passare recTxt). */
import type { EsercizioPiatto, Servizi } from '../../types.ts';
import { $, esc, grezzo } from '../dom.ts';
import { testo } from '../testi.ts';
import { figuraSVG } from './figure.ts';
import { apriFoglio } from './foglio.ts';

/** L'HTML sotto il titolo (puro: testato da solo). */
export function corpoComeSiFa(s: Pick<Servizi, 'cat'>, ex: EsercizioPiatto): string {
  const tag: string[] = [];
  if (ex.attrezzo) tag.push('🏋️ ' + ex.attrezzo);
  if (ex.doppio) tag.push('kg per ' + ex.doppio);
  if (ex.uni) tag.push((ex.uni === 'gamba' ? 'una gamba' : 'un braccio') + ' alla volta');
  if (ex.ss) tag.push('⇄ superset · ' + String(ex.giri) + ' giri');
  if (ex.recTxt) tag.push((ex.ssPos === 1 ? '→ ' : 'rec ') + ex.recTxt);
  const passi = ex.come.length > 0;
  return (tag.length ? '<div class="shtag">' + tag.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' : '') +
    (ex.fig ? '<div class="figbig">' + figuraSVG(ex.id, s.cat.fig) + '<div class="figcap"><span>' + esc(testo('foglio.partenza')) +
      '</span><span>' + esc(testo('foglio.arrivo')) + '</span></div></div>' : '') +
    (ex.modo ? '<div class="modo">⏱ ' + esc(ex.modo) + '</div>' : '') +
    (passi ? '<ol class="passi">' + ex.come.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ol>'
      : '<div class="body">' + esc(ex.desc || ex.note || '') + '</div>') +
    (ex.occhio.length ? '<div class="occhio"><b>' + esc(testo('foglio.occhio')) + '</b><ul>' +
      ex.occhio.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></div>' : '') +
    (ex.regola ? '<div class="regola" style="margin:0 0 16px"><b>' + esc(testo('foglio.regola')) + '</b> · ' + esc(ex.regola) + '</div>' : '') +
    (ex.note && passi ? '<p class="muted" style="margin-bottom:14px">' + esc(ex.note) + '</p>' : '') +
    '<button class="btn pri" style="width:100%" data-close>' + esc(testo('foglio.capito')) + '</button>';
}

export function apriComeSiFa(s: Servizi, ex: EsercizioPiatto): void {
  const host = $('#sheetHost');
  if (!host) return;
  apriFoglio(host, { titolo: ex.nome, corpo: grezzo(corpoComeSiFa(s, ex)) });
}
