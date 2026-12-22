/* Modello della tab «Scheda» (contratto §3.13, inventario §13: INV-146…149): le stringhe HTML di renderPlan e delle sue
   funzioni (r.1955–2020), da Dominio e Contesto. Puro: niente DOM, niente orologio. Ogni valore dinamico passa da esc()
   (INV-225); i target restano in formato JS col punto (INV-047), come nella 1.0. */
import type { Contesto, Dominio, EsercizioDef, SchedaDef, Sessione } from '../../types.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { infoProg } from '../../dominio/progressioni.ts';
import { compatta, serieTxt } from '../../dominio/target.ts';
import { colorEx } from '../colori.ts';
import { figuraSVG } from '../componenti/figure.ts';
import { esc } from '../dom.ts';
import { fmtData, testoProgHtml } from '../formato.ts';
import { testo } from '../testi.ts';

/** schedaDi della 1.0 (r.1483–1493) col solo Catalogo del Dominio: P11 non importa catalogo/ (§3.0). */
function schedaDi(d: Dominio, s: Sessione): number {
  if (s.scheda && d.cat.schedaPerId(s.scheda)) return s.scheda;
  for (const id of Object.keys(s.esercizi)) {
    const sc = d.cat.schedaDiEsercizio(id);
    if (sc && (s.esercizi[id] ?? []).some((x) => x.fatta)) return sc.id;
  }
  for (const id of [...Object.keys(s.rt ?? {}), ...Object.keys(s.esercizi)]) {
    const sc = d.cat.schedaDiEsercizio(id);
    if (sc) return sc.id;
  }
  return d.cat.schedaPerData(s.data).id;
}

/** INV-146 (r.1997–2007): occhiello, obiettivo, date, barra delle settimane, messaggio del periodo, consigli. */
export function testataScheda(ctx: Contesto): string {
  const sc = ctx.scheda, w = ctx.settimana;
  const tacche = Array.from({ length: sc.settimane }, (_, k) =>
    '<div class="' + (k + 1 < w ? 'done' : k + 1 === w ? 'now' : '') + '"></div>').join('');
  const messaggio = ctx.fuori === 'prima' ? 'La scheda parte il ' + fmtData(sc.inizio) + ': per ora vedi la settimana 1.'
    : ctx.fuori === 'dopo' ? 'Periodo concluso: resta visibile la settimana ' + String(sc.settimane) + '. Consegna il report al trainer.'
      : (ctx.oggi > sc.fine ? 'Prolungata per le settimane saltate. ' : '') + '<b style="color:var(--acc)">Settimana ' + String(w) + ' di ' + String(sc.settimane) +
        '</b> — i target qui sotto sono già precompilati nell\'allenamento.';
  return '<div class="card"><div class="eyebrow">' + esc(sc.nome) + ' · ' + String(sc.sedute) + ' sedute a settimana</div>' +
    '<h3 style="font-size:21px;font-weight:900;letter-spacing:-.02em;margin-top:6px">' + esc(sc.obiettivo) + '</h3>' +
    '<p class="muted" style="margin-top:6px">Dal ' + fmtData(sc.inizio) + ' al ' + fmtData(sc.fine) + ' · ' +
    String(sc.settimane) + ' settimane</p>' +
    '<div class="wkbar">' + tacche + '</div>' +
    '<p class="muted" style="margin-top:8px">' + messaggio + '</p></div>' +
    (sc.consigli ? '<div class="card consigli"><div class="eyebrow">🧑‍🏫 Consigli del trainer</div><ul>' +
      sc.consigli.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></div>' : '');
}

/** righeSettimane (r.1956–1965): tabella S1…Sn, riga corrente evidenziata; prog future «dipende dal max…». */
function righeSettimane(d: Dominio, e: EsercizioDef, sc: SchedaDef, wNow: number): string {
  return '<table class="wkgrid pwk">' + Array.from({ length: sc.settimane }, (_, k) => {
    const w = k + 1;
    const t = d.targetSerie(e, w), f = d.appiattisci(e, w);
    const primo = t[0];
    const txt = primo && 'rt' in primo ? String(primo.rt) + ' rip totali'
      : e.tipo === 'carico' && e.prog && w > wNow ? 'dipende dal max della settimana prima'
        : compatta(t.map((x) => serieTxt(x, f)));
    return '<tr class="' + (w === wNow ? 'now' : '') + '"><th>S' + String(w) + '</th><td>' + esc(txt) + '</td></tr>';
  }).join('') + '</table>';
}

/** INV-148 (cartaEsercizio r.1966–1979). Il bottone del pittogramma apre «Come si fa» (data-a="come", §5.4). */
function cartaEsercizio(d: Dominio, ctx: Contesto, e: EsercizioDef, sc: SchedaDef, wNow: number, n: string): string {
  const f = d.appiattisci(e, wNow), primo = f.target[0];
  const ora = primo && 'rt' in primo ? String(primo.rt) + ' rip totali' : compatta(f.target.map((x) => serieTxt(x, f)));
  const fig = figuraSVG(e.id, d.cat.fig);
  return '<div class="pex" style="--exc:' + colorEx(e.id) + '">' +
    '<div class="pexh"><b><i>' + esc(n) + '</i>' + esc(e.n) + '</b><span>' +
    (e.ssPos === 1 ? '→ ' + esc(e.recTxt) : 'rec ' + esc(e.recTxt || '')) + '</span></div>' +
    (e.attrezzo ? '<div class="att">🏋️ ' + esc(e.attrezzo) + (e.doppio ? ' · kg per ' + esc(e.doppio) : '') +
      (e.uni ? ' · ' + (e.uni === 'gamba' ? 'una gamba' : 'un braccio') + ' alla volta' : '') +
      (e.assist ? ' · kg = assistenza' : '') + '</div>' : '') +
    (fig ? '<div class="figrow"><button class="figbtn" data-a="come" data-ex="' + esc(e.id) + '" aria-label="' +
      esc(testo('foglio.comeSiFa')) + '">' + fig + '</button><span>' + esc(testo('foglio.tocca')) + '</span></div>' : '') +
    (e.modo ? '<div class="modo">⏱ ' + esc(e.modo) + '</div>' : '') +
    '<div class="pnow"><span>Settimana ' + String(wNow) + '</span>' + esc(ora) + '</div>' +
    // r.1975, C-17: la riga della progressione solo per la scheda del Contesto
    (e.regola ? '<div class="regola" style="margin:8px 0 0"><b>' + esc(testo('foglio.regola')) + '</b> · ' + esc(e.regola) +
      (sc.id === ctx.scheda.id ? testoProgHtml(infoProg(d, ctx, e.id)) : '') + '</div>' : '') +
    (e.nota && !e.regola ? '<p class="muted pnota">' + esc(e.nota) + '</p>' : '') +
    '<details class="pall"><summary>Tutte le settimane</summary>' + righeSettimane(d, e, sc, wNow) + '</details>' +
    '</div>';
}

/** INV-147 (giorniScheda r.1980–1996): una card per giorno; la coppia di superset in un riquadro con «5a», «5b». */
export function giorniScheda(d: Dominio, ctx: Contesto, sc: SchedaDef, wNow: number): string {
  return sc.giorni.map((g) => {
    let html = '', n = 0;
    for (let k = 0; k < g.esercizi.length; k++) {
      const e = g.esercizi[k], b = g.esercizi[k + 1];
      if (!e) continue;
      if (e.ssPos === 1 && b && b.ss === e.ss) {
        n++;
        html += '<div class="ssgrp"><div class="sshead">⇄ Superset · ' + String(e.giri ?? '') + ' giri <span>nessuna pausa tra i due · rec ' +
          esc(e.ssRecTxt) + '</span></div>' +
          cartaEsercizio(d, ctx, e, sc, wNow, String(n) + 'a') + cartaEsercizio(d, ctx, b, sc, wNow, String(n) + 'b') + '</div>';
        k++;
        continue;
      }
      html += cartaEsercizio(d, ctx, e, sc, wNow, String(++n));
    }
    return '<div class="card"><div class="row head"><span class="pill acc">Giorno ' + esc(g.id) + '</span>' +
      '<b style="font-size:16px;font-weight:900">' + esc(g.nome) + '</b>' +
      '<span class="muted" style="margin-left:auto;font-size:12px">' + String(g.esercizi.length) + ' esercizi</span></div>' +
      html + '</div>';
  }).join('');
}

/** INV-149: le schede iniziate prima di quella del Contesto, dalla più recente, con le sedute chiuse con serie. */
export function schedeArchiviate(d: Dominio, ctx: Contesto): { sc: SchedaDef; sedute: number }[] {
  const sc = ctx.scheda;
  const chiuse = d.sessioni().filter((x) => x.chiusa && statSessione(x).serie > 0);
  return d.cat.schede.filter((k) => k.id !== sc.id && k.inizio < sc.inizio).reverse()
    .map((k) => ({ sc: k, sedute: chiuse.filter((x) => schedaDi(d, x) === k.id).length }));
}

/** La tendina chiusa di una scheda archiviata: il corpo si disegna al primo toggle (§4.6, corpoArchivio). */
export function tendinaArchivio(k: SchedaDef, sedute: number): string {
  return '<details class="card arch" data-a="archivio" data-id="' + String(k.id) + '"><summary>📦 Archivio · ' + esc(k.nome) +
    ' <span>' + fmtData(k.inizio) + '–' + fmtData(k.fine) + ' · ' + String(sedute) + ' sedute</span></summary></details>';
}

/** r.2012–2013: il testo e i giorni della scheda archiviata alla settimana finale. */
export function corpoArchivio(d: Dominio, ctx: Contesto, k: SchedaDef): string {
  return '<p class="muted" style="margin:10px 0 4px">Scheda conclusa. Le sue sedute restano nello storico e nel report, ' +
    'con i target di allora.</p>' + giorniScheda(d, ctx, k, k.settimane);
}

/** #planList (r.2008–2015): i giorni della scheda del Contesto alla sua settimana, poi le tendine dell'archivio. */
export function listaScheda(d: Dominio, ctx: Contesto): string {
  return giorniScheda(d, ctx, ctx.scheda, ctx.settimana) +
    schedeArchiviate(d, ctx).map((a) => tendinaArchivio(a.sc, a.sedute)).join('');
}

/** INV-151 (r.2016–2017): il testo guida sopra il resoconto. */
export function testoResocontoInfo(sc: SchedaDef): string {
  return 'Criticità, punti di forza, i carichi usati quando non erano specificati e le ripetizioni fatte nelle serie a max: ' +
    'è quello che il trainer ti chiede per il ' + fmtData(sc.fine) + '. Scrivilo qui man mano: finisce nel report.';
}
