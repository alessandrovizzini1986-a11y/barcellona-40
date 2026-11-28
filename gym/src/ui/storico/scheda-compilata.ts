/* Scheda compilata (contratto §3.12; INV-169, INV-170; r.2860–2936): la seduta com'era sulla scheda e, riga per riga,
   quello che è stato fatto davvero. La vede il trainer nello storico e nel report del giorno (il Report la riceve per
   iniezione da P12, §3.13). Puro: stessa stringa HTML della 1.0 a parità di dati (INV-169 [P], verifica D), con una
   sola deviazione dichiarata, D-54: la serie oltre il numero di serie del target mostra «—» nella colonna «Scheda»,
   dove la 1.0 scriveva «undefined rip» (o «undefined"» a tempo) con serieTxt({}) a r.2888; esito e classi della riga
   restano quelli della 1.0. Il «record di questa seduta» usa l'indice dei record (primaPerCompilata: stesso giorno
   ordinato per inizio, assistiti inclusi, INV-170), non un giro su tutte le sedute. */
import type { EsercizioPiatto, Servizi, Serie, Sessione, TargetCarico } from '../../types.ts';
import { exById } from '../../dominio/esercizi.ts';
import { GRUPPI, aderenza, gruppoDi } from '../../dominio/metriche.ts';
import { kgCorto, serieTxt, soloCarico } from '../../dominio/target.ts';
import { colorEx } from '../colori.ts';
import { esc } from '../dom.ts';
import { fmtOra } from '../formato.ts';
import { durataMin, schedaDi, settDi } from './modello.ts';

/** L'esercizio sconosciuto della 1.0 ({id, nome:id, gruppo:'', serie:0}) come EsercizioPiatto con i campi vuoti. */
function piattoFinto(id: string): EsercizioPiatto {
  return {
    id, nome: id, gruppo: gruppoDi({ nome: id }), rec: 0, recTxt: '', note: '', desc: '', tipo: 'carico', perMano: false,
    assist: false, attrezzo: '', modo: '', regola: '', doppio: '', uni: '', fig: false, come: [], occhio: [], corpo: '',
    corpoBreve: '', passo: 0, ss: '', ssPos: 0, giri: 0, ssRec: 0, ssRecTxt: '', serie: 0, target: [], repMin: 0, repMax: 0,
  };
}

const VUOTA: Serie = { kg: null, reps: null, fatta: false };
const SENZA: TargetCarico = { kg: null, rip: null, ripMax: null, max: false };

/** r.2885–2913: le righe di un esercizio a carico o a tempo; fatte e previste. */
function righeSerie(ex: EsercizioPiatto, arr: readonly Serie[], t: readonly TargetCarico[]): { righe: string; fatte: number; tot: number } {
  const n = Math.max(arr.length, t.length), tot = t.length || arr.length;
  let righe = '', fatte = 0;
  for (let i = 0; i < n; i++) {
    const x = arr[i] ?? VUOTA, ti = t[i], tg = ti ?? SENZA;
    // D-54: senza target, o oltre il numero di serie del target, «—» (la 1.0 a r.2888 scriveva «undefined rip»)
    const tTxt = ti ? serieTxt(ti, ex) : '—';
    if (!x.fatta) {
      righe += '<div class="scr skip"><span class="n">' + String(i + 1) + '</span><span class="t">' + esc(tTxt) +
        '</span><span class="f">—</span><span class="s">saltata</span></div>';
      continue;
    }
    fatte++;
    let cls = 'ok', st = '✓', fTxt: string;
    const reps = x.reps ?? null;
    if (ex.tipo === 'tempo') {
      fTxt = String(reps ?? '—') + '"';
      const dd = (x.reps || 0) - (tg.rip || 0);
      if (dd < 0) { cls = 'down'; st = '▼ ' + String(dd) + '"'; }
      else if (dd > 0) { cls = 'up'; st = '▲ +' + String(dd) + '"'; }
    } else if (tg.max) {
      fTxt = x.kg == null ? String(reps ?? '?') + ' rip' : kgCorto(x.kg, ex) + ' × ' + String(reps ?? '?');
      if (reps !== null && reps > 0) { cls = 'max'; st = 'MAX ' + String(reps) + ' rip'; }
      else { cls = 'nd'; st = 'rip ?'; }
    } else {
      fTxt = x.kg == null ? String(reps ?? '—') + ' rip' : kgCorto(x.kg, ex) + ' × ' + String(reps ?? '—');
      const dk = tg.kg != null && x.kg != null ? +(x.kg - tg.kg).toFixed(2) : 0;
      let dr = 0;
      if (tg.rip != null) {
        const r = x.reps || 0;
        if (r < tg.rip) dr = r - tg.rip;
        else if (tg.ripMax ? r > tg.ripMax : r > tg.rip) dr = r - (tg.ripMax || tg.rip);
      }
      // assistiti: meno assistenza (kg più alto) è «▲ −5 assist.», col meno tipografico come la 1.0
      const kgTxt = (dd: number): string => ex.assist
        ? (dd > 0 ? '−' : '+') + String(Math.abs(dd)) + ' assist.'
        : (dd > 0 ? '+' : '') + String(dd) + (ex.doppio ? ' kg/' + ex.doppio : ' kg');
      if (dk < 0 || dr < 0) { cls = 'down'; st = '▼ ' + (dk < 0 ? kgTxt(dk) : String(dr) + ' rip'); }
      else if (dk > 0 || dr > 0) { cls = 'up'; st = '▲ ' + (dk > 0 ? kgTxt(dk) : '+' + String(dr) + ' rip'); }
      if (!t.length) { cls = 'ok'; st = '✓'; }
    }
    righe += '<div class="scr ' + cls + '"><span class="n">' + String(i + 1) + (tg.max ? '<i>MAX</i>' : '') +
      '</span><span class="t">' + esc(tTxt) + '</span><span class="f">' + esc(fTxt) + '</span><span class="s">' + esc(st) +
      '</span></div>';
  }
  return { righe, fatte, tot };
}

/** INV-169 (r.2860–2936): l'HTML della scheda compilata di una seduta. */
export function schedaCompilata(s: Pick<Servizi, 'dominio' | 'contesto' | 'cat'>, sessione: Sessione): string {
  const d = s.dominio, ctx = s.contesto(), x = sessione;
  const sc = schedaDi(d, x), w = settDi(d, x);
  const giorno = d.schedaSettimana(w, sc).giorni.find((g) => g.id === x.giorno);
  const defs = sc.giorni.flatMap((g) => g.esercizi);
  const ordine = giorno ? giorno.esercizi.map((e) => e.id) : [];
  for (const id of Object.keys(x.esercizi)) if (!ordine.includes(id)) ordine.push(id);
  const min = durataMin(x);
  const ad = aderenza(d, x);
  const wr = sc.riscaldamento.length, wf = sc.riscaldamento.filter((_, i) => x.warm?.[`w${i}` as const]).length;
  const stretch = !!x.warm?.stretch;
  let html = '<div class="scmeta">' +
    '<span class="' + (wf >= wr ? 'on' : '') + '">🔥 Riscaldamento ' + (wf >= wr ? '✓' : String(wf) + '/' + String(wr)) + '</span>' +
    '<span class="' + (stretch ? 'on' : '') + '">🧘 Stretching ' + (stretch ? '✓' : '—') + '</span>' +
    (x.inizio ? '<span>⏱ ' + fmtOra(x.inizio) + (x.fine ? '–' + fmtOra(x.fine) : '') + (min ? ' · ' + String(min) + ' min' : '') + '</span>' : '') +
    (x.luogoNome ? '<span>📍 ' + esc(x.luogoNome) + '</span>' : '') +
    (x.pt === true ? '<span class="on">🧑‍🏫 con il trainer</span>' : '') +
    (ad.pct !== null ? '<span class="' + (ad.pct >= 95 ? 'on' : '') + '">🎯 ' + String(ad.ok) + '/' + String(ad.tot) + ' serie a target</span>' : '') +
    '</div>';
  for (const id of ordine) {
    const def = defs.find((e) => e.id === id);
    const ex = giorno?.esercizi.find((e) => e.id === id) ?? exById(d, ctx, id) ?? piattoFinto(id);
    const arr = x.esercizi[id] ?? [];
    const grp = GRUPPI[gruppoDi(ex)].nome;
    let righe: string, fatte = 0, tot: number;
    if (def?.tipo === 'rt') {
      const dato = x.rt?.[id], tRT = d.targetRT(w, def);
      tot = 1;
      if (dato && (dato.sec || dato.reps)) {
        fatte = 1;
        const sec = dato.sec || 0, ok = (dato.reps || 0) >= tRT, veloce = sec !== 0 && sec < def.rtLimite;
        righe = '<div class="scr ' + (ok ? 'ok' : 'down') + '"><span class="n">RT</span><span class="t">' + String(tRT) + ' rip totali</span>' +
          '<span class="f">' + String(dato.reps || 0) + ' rip in ' + String(Math.floor(sec / 60)) + "'" + String(sec % 60).padStart(2, '0') + '"</span>' +
          '<span class="s">' + (veloce ? '⚡ sotto 8\'' : ok ? '✓' : '▼') + '</span></div>';
      } else {
        righe = '<div class="scr skip"><span class="n">RT</span><span class="t">' + String(tRT) +
          ' rip totali</span><span class="f">—</span><span class="s">non fatto</span></div>';
      }
    } else {
      const t = def ? soloCarico(d.targetSerie(def, w)) : [];
      ({ righe, fatte, tot } = righeSerie(ex, arr, t));
    }
    if (!fatte && !tot) continue;
    // record di carico stabilito in QUESTA seduta rispetto a tutto ciò che c'era prima (r.2917–2923)
    const prima = d.record().primaPerCompilata(id, x);
    const pr = prima !== null && arr.some((y) => y.fatta && y.kg != null && y.kg > prima);
    const rir = x.rir?.[id];
    html += '<div class="sc" style="--exc:' + colorEx(id) + '"><div class="sch"><i class="dot"></i><div class="grow"><b>' + esc(ex.nome) + '</b>' +
      (pr ? '<span class="prbadge">RECORD</span>' : '') + (x.ptEx?.[id] ? '<span class="ptbadge">PT</span>' : '') +
      (rir != null ? '<span class="rirbadge">RIR ' + (rir >= 3 ? '3+' : String(rir)) + '</span>' : '') +
      '<div class="scg">' + (ex.ss ? '⇄ superset · ' : '') + esc(grp) + (ex.attrezzo ? ' · ' + esc(ex.attrezzo) : '') +
      (ex.recTxt ? ' · rec ' + esc(ex.recTxt) : '') + (ex.perMano ? ' · kg a mano' : '') + (ex.doppio ? ' · kg per ' + ex.doppio : '') +
      (ex.uni ? ' · per ' + ex.uni : '') + (ex.assist ? ' · kg = assistenza' : '') + '</div>' +
      (ex.modo ? '<div class="scg modo">⏱ ' + esc(ex.modo) + '</div>' : '') + '</div>' +
      '<span class="scn' + (tot && fatte >= tot ? ' full' : '') + '">' + String(fatte) + '/' + String(tot) + '</span></div>' +
      '<div class="schead"><span>#</span><span>Scheda</span><span>Fatto</span><span></span></div>' + righe +
      (ex.note ? '<div class="scnote">' + esc(ex.note) + '</div>' : '') + '</div>';
  }
  if (x.note) html += '<div class="scnota"><b>Nota di Ale</b>' + esc(x.note) + '</div>';
  return html;
}
