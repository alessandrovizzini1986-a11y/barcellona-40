/* Riepilogo e elenco delle sedute (contratto §3.12, §4.6; INV-163, INV-165…168, INV-190; r.3086–3123). Puro.
   - #histTop: tre tessere (questa settimana, volume 7gg, totali) e «Volume per sessione» delle ultime 8 (r.3087–3109).
   - #sessList: un <details class="card sess" data-id> per seduta chiusa, dalla più recente, col solo <summary>; il corpo
     (scheda compilata + «Elimina sessione») si aggiunge al primo toggle (§4.6) o subito per le sedute già espanse.
   - In vista trainer le tendine sono aperte (INV-190), con data-attesa: i corpi arrivano a blocchi dalla vista, e
     «Elimina sessione» non c'è (INV-168, D-25). */
import type { Dominio, EpochMs } from '../../types.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';
import { chiuseRecenti, classeAderenza, mezzogiornoDi, statDi, type SommarioSeduta } from './modello.ts';

const SETTE_GIORNI_MS = 7 * 864e5;

/** INV-163, INV-165 (r.3087–3109): l'HTML di #histTop. */
export function riepilogoTop(d: Dominio, adesso: EpochMs): string {
  const list = chiuseRecenti(d);
  const setti = list.filter((s) => adesso - mezzogiornoDi(s.data) < SETTE_GIORNI_MS);
  const volSett = setti.reduce((v, s) => v + statDi(d, s).vol, 0);
  const ult = list.slice(0, 8).reverse();
  const vols = ult.map((s) => statDi(d, s).vol);
  const maxV = Math.max(1, ...vols), minV = Math.min(...vols);
  const altezza = (v: number): number => Math.round(18 + 62 * (maxV > minV ? (v - minV) / (maxV - minV) : 1));
  return '<div class="tiles">' +
    '<div class="tile"><b class="tnum">' + String(setti.length) + '</b><span>questa settimana</span></div>' +
    '<div class="tile"><b class="tnum">' + String(Math.round((volSett / 1000) * 10) / 10) + 't</b><span>volume 7gg</span></div>' +
    '<div class="tile"><b class="tnum">' + String(list.length) + '</b><span>totali</span></div></div>' +
    (ult.length > 1 ? '<div class="card"><div class="eyebrow">Volume per sessione</div><div class="bars">' +
      ult.map((s) => {
        const v = statDi(d, s).vol;
        return '<div class="b" title="' + Math.round(v).toLocaleString('it-IT') + ' kg"><i style="height:' + String(altezza(v)) +
          'px"></i><span>' + fmtData(s.data).slice(0, 5) + '</span></div>';
      }).join('') + '</div></div>' : '');
}

/** INV-166 (r.3113–3119): il contenuto del <summary>, identico alla 1.0. */
export function sommarioHtml(m: SommarioSeduta): string {
  const cl = classeAderenza(m.aderenzaPct);
  return '<span class="d">' + fmtData(m.data) + '</span><span class="pill">' + esc(m.giornoTxt) + '</span>' +
    (m.pt ? '<span class="ptbadge">🧑‍🏫 PT</span>' : '') +
    (m.aderenzaPct === null ? '' : '<span class="adpill' + (cl ? ' ' + cl : '') + '">🎯 ' + String(m.aderenzaPct) + '%</span>') +
    '<span class="meta grow">' + esc(m.schedaNome) + ' · sett. ' + String(m.settimana) + ' · ' + String(m.serie) + ' serie · ' +
    Math.round(m.vol).toLocaleString('it-IT') + ' kg' +
    (m.oraInizio !== null ? ' · ' + m.oraInizio + (m.durataMin ? ' · ' + String(m.durataMin) + ' min' : '') : '') +
    (m.luogoNome ? ' · 📍 ' + esc(m.luogoNome) : '') + '</span>';
}

/** Il corpo di una seduta: scheda compilata e, solo per il proprietario, «Elimina sessione» (r.3120, INV-167/168). */
export function corpoSeduta(compilata: string, id: string, trainer: boolean): string {
  return compilata + (trainer ? '' : '<div class="row noprint" style="margin-top:10px"><button type="button" class="btn sm danger" ' +
    'data-a="elimina-seduta" data-id="' + esc(id) + '">Elimina sessione</button></div>');
}

/** r.3123: elenco vuoto. */
export const VUOTO_SEDUTE = '<div class="empty"><span class="big">📈</span>Ancora nessuna sessione chiusa.<br>La prima è la più dura 💪</div>';

/** #sessList. opz.corpo dà il corpo delle sedute da disegnare subito (le espanse del proprietario); in vista trainer
 *  tutte aperte e in attesa del corpo (data-attesa). */
export function listaSedute(sommari: readonly SommarioSeduta[], opz: {
  trainer: boolean; espanse: ReadonlySet<string>; corpo: (id: string) => string }): string {
  if (!sommari.length) return VUOTO_SEDUTE;
  return sommari.map((m) => {
    const espansa = !opz.trainer && opz.espanse.has(m.id);
    const attr = opz.trainer ? ' open data-attesa="1"' : espansa ? ' open data-disegnata="1"' : '';
    return '<details class="card sess" data-a="seduta" data-id="' + esc(m.id) + '"' + attr + '><summary>' + sommarioHtml(m) + '</summary>' +
      (espansa ? opz.corpo(m.id) : '') + '</details>';
  }).join('');
}
