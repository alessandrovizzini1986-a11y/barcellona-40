/* Colpo d'occhio sull'ultima seduta (contratto §3.12; INV-152, INV-155…162; r.3007–3084): quello che il trainer deve
   capire in 10 secondi. Puro: stessa stringa della 1.0 a parità di dati (oracolo), più il solo data-testid
   «glance-pct» di §5.4 sulla percentuale. Esiti, segnali e valori di progresso vengono dal dominio (P03); qui il
   disegno. Nessun landmark né altro calcolo nuovo: «Da sapere» e «Da valutare» restano quelli della 1.0. */
import type { Aderenza, ClasseEsito, Contesto, Dominio, EsitoEs, SchedaDef, Sessione } from '../../types.ts';
import { esitoEs, segnaliFatica, valoreProg } from '../../dominio/esiti.ts';
import { exById } from '../../dominio/esercizi.ts';
import { aderenza, chiuseConSerie } from '../../dominio/metriche.ts';
import { ringSVG } from '../componenti/anello.ts';
import { figuraSVG } from '../componenti/figure.ts';
import { sparkSVG } from '../componenti/grafici.ts';
import { colorEx } from '../colori.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';
import { classeAderenza, durataMin, schedaDi, settDi, settimanaDi, statDi } from './modello.ts';

/** r.3007: icona ed etichetta di ogni esito. */
export const ESITO: Readonly<Record<ClasseEsito, readonly [string, string]>> = {
  ok: ['✓', 'a target'], up: ['▲', 'sopra target'], down: ['▼', 'sotto target'], part: ['◐', 'incompleto'], skip: ['—', 'saltato'],
};

/** INV-155 (r.3019–3021): ok / previste, con previste = max(aderenza.tot, Σ esiti.tot): una serie saltata pesa come una
 *  sotto target. null se non calcolabile (l'anello mostra «—%»). */
export function pctATarget(ad: Aderenza, esiti: readonly Pick<EsitoEs, 'tot'>[]): number | null {
  const previste = Math.max(ad.tot, esiti.reduce((n, x) => n + x.tot, 0));
  return previste ? Math.round((ad.ok / previste) * 100) : null;
}

export interface EsitoNominato { readonly es: EsitoEs; readonly nome: string }
export type ClasseSegnale = 'warn' | 'down' | 'up' | 'pr';

/** INV-158 (r.3033–3042): incompleti e saltati, sotto target (col fatto), tutte sopra target, record, RIR 0; al più 4.
 *  HTML col nome in grassetto (escape fatto qui). */
export function righeDaSapere(esiti: readonly EsitoNominato[]): (readonly [ClasseSegnale, string])[] {
  const seg: (readonly [ClasseSegnale, string])[] = [];
  const b = (x: EsitoNominato): string => '<b>' + esc(x.nome) + '</b>';
  for (const x of esiti) {
    if (x.es.cls === 'part') seg.push(['warn', b(x) + ': ' + String(x.es.fatte) + ' serie su ' + String(x.es.tot)]);
    else if (x.es.cls === 'skip') seg.push(['warn', b(x) + ': non fatto']);
  }
  for (const x of esiti) if (x.es.cls === 'down') seg.push(['down', b(x) + ': sotto target (' + esc(x.es.txt) + ')']);
  for (const x of esiti) {
    if (x.es.cls === 'up' && !x.es.down && x.es.up >= Math.max(1, x.es.tot - 1)) seg.push(['up', b(x) + ': tutte sopra target → pronto a salire']);
  }
  for (const x of esiti) if (x.es.pr) seg.push(['pr', b(x) + ': nuovo record di carico 🏆']);
  for (const x of esiti) if (x.es.rir === 0) seg.push(['warn', b(x) + ': a cedimento (RIR 0)']);
  return seg.slice(0, 4);
}

/** INV-159 (r.3045–3055): giorni × settimane della scheda, l'ultima seduta di ogni cella; colonna di OGGI evidenziata;
 *  cella vuota tratteggiata se la settimana è passata. */
function griglia(d: Dominio, sc: SchedaDef, mie: readonly Sessione[], ctx: Contesto): string {
  // 21/12: la settimana di adesso è quella del programma (ctx, settimane saltate escluse) se la scheda è quella di oggi
  const wNow = ctx.scheda.id === sc.id ? ctx.settimana : settimanaDi(ctx.oggi, sc);
  const sett = Array.from({ length: sc.settimane }, (_, i) => i + 1);
  return '<div class="gweeks" style="--n:' + String(sc.settimane) + '">' +
    '<span></span>' + sett.map((w) => '<span class="wh' + (w === wNow ? ' now' : '') + '">S' + String(w) + '</span>').join('') +
    sc.giorni.map((g) => '<span class="gh">' + esc(g.id) + '</span>' + sett.map((w) => {
      const p = mie.filter((q) => settDi(d, q) === w && q.giorno === g.id).pop();
      if (!p) return '<i class="' + (w < wNow ? 'miss' : '') + '"></i>';
      return '<i class="on ' + classeAderenza(aderenza(d, p).pct) + (p.pt ? ' pt' : '') + '" title="' + fmtData(p.data) + '"></i>';
    }).join('')).join('') + '</div>';
}

/** INV-162 (r.3056–3068): dalla prima all'ultima seduta della scheda, per ogni esercizio non RT con almeno 2 valori. */
function progressi(d: Dominio, ctx: Contesto, sc: SchedaDef, mie: readonly Sessione[]): string {
  return sc.giorni.flatMap((g) => g.esercizi).filter((def) => def.tipo !== 'rt').map((def) => {
    const v = mie.flatMap((p) => { const x = valoreProg(p, def); return x !== null && isFinite(x) ? [x] : []; });
    const a = v[0], b = v[v.length - 1];
    if (v.length < 2 || a === undefined || b === undefined) return '';
    const unita = def.assist ? 'assist.'
      : mie.some((p) => (p.esercizi[def.id] ?? []).some((x) => x.fatta && x.kg !== null && x.kg > 0)) ? '1RM' : 'rip';
    const fmt = (x: number): string => unita === '1RM' ? String(Math.round(x)) + (def.doppio ? '/' + def.doppio : '') + ' kg'
      : unita === 'assist.' ? String(x) + ' kg' : String(x) + ' rip';
    const delta = unita === 'assist.' ? (b - a ? (b > a ? '+' : '') + String(b - a) + ' kg' : '=')
      : a ? (b >= a ? '+' : '') + String(Math.round(((b - a) / Math.abs(a)) * 100)) + '%' : '';
    return '<div class="gpr-row" style="--exc:' + colorEx(def.id) + '"><div class="grow"><b>' + esc(exById(d, ctx, def.id)?.nome || def.n || def.id) + '</b>' +
      '<span>' + (unita === '1RM' ? '1RM stimato' : unita === 'assist.' ? 'assistenza (meno è meglio)' : 'ripetizioni') + ' · ' + fmt(a) + ' → ' + fmt(b) + '</span></div>' +
      sparkSVG(v) + '<em class="' + (b > a ? 'su' : b < a ? 'giu' : '') + '">' + delta + '</em></div>';
  }).join('');
}

/** renderGlance (r.3008–3084): '' senza sedute chiuse con serie (INV-152). */
export function colpoDOcchio(d: Dominio, ctx: Contesto): string {
  const list = chiuseConSerie(d);
  const s = list[list.length - 1];
  if (!s) return '';
  const sc = schedaDi(d, s), w = settDi(d, s);
  const giorno = d.schedaSettimana(w, sc).giorni.find((g) => g.id === s.giorno);
  const ordine = giorno ? giorno.esercizi.map((e) => e.id) : [];
  for (const id of Object.keys(s.esercizi)) if (!ordine.includes(id)) ordine.push(id);
  const esiti: EsitoNominato[] = ordine.flatMap((id) => {
    const es = esitoEs(d, ctx, s, id);
    return es ? [{ es, nome: exById(d, ctx, id)?.nome ?? d.cat.defById(id)?.n ?? id }] : [];
  });
  const ad = aderenza(d, s), min = durataMin(s), st = statDi(d, s);
  const pct = pctATarget(ad, esiti.map((x) => x.es));

  const tessere = esiti.map(({ es: x, nome }) => {
    const [ic, lab] = ESITO[x.cls];
    const mx = x.maxR !== null ? '<span class="gmx">MAX ' + String(x.maxR) +
      (x.maxPrima !== null && x.maxR !== x.maxPrima ? ' ' + (x.maxR > x.maxPrima ? '▲+' : '▼') + String(x.maxR - x.maxPrima) : '') + '</span>' : '';
    return '<div class="gt ' + x.cls + '" style="--exc:' + colorEx(x.id) + '">' +
      '<div class="gfig">' + (figuraSVG(x.id, d.cat.fig) || '<i class="gdot"></i>') + '</div>' +
      '<b>' + esc(nome) + '</b>' +
      '<span class="gtx tnum">' + esc(x.txt || '—') + '</span>' +
      '<div class="gst"><span class="ges">' + ic + ' ' + (x.cls === 'part' ? String(x.fatte) + '/' + String(x.tot) + ' serie' : lab) + '</span>' + mx +
      (x.rir !== null ? '<span class="grir">RIR ' + (x.rir >= 3 ? '3+' : String(x.rir)) + '</span>' : '') + (x.pr ? '<span class="gpr">🏆</span>' : '') +
      '</div></div>';
  }).join('');

  const segnali = righeDaSapere(esiti).map(([c, t]) => '<li class="' + c + '">' + t + '</li>').join('') +
    (s.note ? '<li class="nota">💬 ' + esc(s.note) + '</li>' : '');

  const mie = list.filter((p) => schedaDi(d, p).id === sc.id);
  const fatica = segnaliFatica(d, ctx, sc, mie)
    .map((x) => '<li>' + (x.nome !== null ? '<b>' + esc(x.nome) + '</b>' : '') + esc(x.testo) + '</li>').join('');
  const righe = progressi(d, ctx, sc, mie);

  return '<div class="glance">' +
    '<div class="ghero"><div class="ring gring">' + ringSVG((pct || 0) / 100, 92) +
      '<div class="mid"><b data-testid="glance-pct">' + String(pct ?? '—') + '%</b><i>A TARGET</i></div></div>' +
      '<div class="grow"><div class="eyebrow">Ultima seduta · ' + fmtData(s.data) + '</div>' +
      '<div class="gday">Giorno ' + esc(s.giorno) + ' <span>· settimana ' + String(w) + '</span></div>' +
      '<div class="gchips">' + (min ? '<span>⏱ ' + String(min) + '′</span>' : '') + '<span>' + String(st.serie) + ' serie</span>' +
        (st.vol ? '<span>' + Math.round(st.vol).toLocaleString('it-IT') + ' kg</span>' : '') +
        (s.pt === true ? '<span class="on">🧑‍🏫 PT</span>' : '') + '</div></div></div>' +
    '<div class="gtiles">' + tessere + '</div>' +
    (segnali ? '<div class="gsig"><div class="eyebrow">Da sapere</div><ul>' + segnali + '</ul></div>' : '') +
    '<div class="gcard"><div class="eyebrow">' + esc(sc.nome) + ' · sedute fatte</div>' + griglia(d, sc, mie, ctx) +
      '<div class="glegend"><span><i class="on"></i>a target</span><span><i class="on mid"></i>quasi</span>' +
      '<span><i class="on low"></i>sotto</span><span><i class="miss"></i>saltata</span></div></div>' +
    (fatica ? '<div class="gcard gval"><div class="eyebrow">Da valutare · stallo e fatica</div><ul>' + fatica + '</ul></div>'
      : '<div class="gcard gval ok"><b>✓ Nessun segnale di stallo o fatica</b><span>carichi in crescita, nessun cedimento ripetuto</span></div>') +
    (righe ? '<div class="gcard"><div class="eyebrow">Progressi della scheda</div>' + righe + '</div>' : '') +
  '</div>';
}
