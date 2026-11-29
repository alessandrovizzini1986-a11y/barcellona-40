/* Modello della tab «Report» (contratto §3.13, inventario §15: INV-174…184): le stringhe HTML di renderReport e
   renderReportGiorno (r.3221–3356), da Dominio e Contesto. Puro: l'ora arriva come argomento, niente DOM.
   Due scelte della 2.0 sulle stranezze [Q] (D-25):
   - INV-178: il grassetto MAX guarda l'indice della serie nella SUA seduta (la 1.0 contava le serie fatte di tutte le
     sedute della settimana in fila, r.3285–3286, e sbagliava con due sedute o con una serie saltata);
   - INV-182: le note delle sedute seguono il periodo scelto (la 1.0 le mostrava tutte, r.3302).
   Ogni valore dinamico passa da esc() (INV-225); i numeri dei testi della 1.0 restano in formato JS (INV-047). */
import type { Contesto, DataISO, Dominio, EpochMs, EsercizioPiatto, GiornoDef, IdGruppo, Serie, Sessione } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { nomeGiorno, tuttiEs } from '../../dominio/esercizi.ts';
import { GRUPPI, aderenza, statSessione, volSerie, volumeGruppi } from '../../dominio/metriche.ts';
import { compatta, fattoBreve, kgCorto, serieTxt } from '../../dominio/target.ts';
import { esc } from '../dom.ts';
import { fmtData, fmtDataLunga, fmtGiornoBreve, fmtOra } from '../formato.ts';
import { testo } from '../testi.ts';

const GIORNO_MS = 864e5;
const VUOTO_PERIODO = '<div class="empty"><span class="big">🧾</span>Nessuna sessione nel periodo scelto.</div>';
const VUOTO_GIORNO = '<div class="empty"><span class="big">🧾</span>Nessun allenamento in questa data.</div>';

/** new Date(data + 'T12:00') della 1.0 (r.3267): il mezzogiorno locale (P11 non importa catalogo/, §3.0). */
const mezzogiorno = (iso: DataISO): EpochMs => new Date(iso + 'T12:00').getTime();

/** r.3266–3267: sedute chiuse con il mezzogiorno della data dentro gli ultimi `giorni` (0 = tutto lo storico). */
function nelPeriodo(giorni: number, adesso: EpochMs): (s: Sessione) => boolean {
  const lim = giorni ? adesso - giorni * GIORNO_MS : 0;
  return (s) => s.chiusa && (!lim || mezzogiorno(s.data) >= lim);
}

/** schedaDi della 1.0 (r.1483–1493) col solo Catalogo del Dominio. */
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

/** nomeGiorno della 1.0 (r.1771) su un giorno di una scheda qualsiasi, anche archiviata. */
const nomeDi = (g: Pick<GiornoDef, 'id' | 'nome'>): string => (g.nome === 'Giorno ' + g.id ? g.nome : 'Giorno ' + g.id + ' · ' + g.nome);

const generato = (adesso: EpochMs): string => ' · generato il ' + fmtData(adesso) + ' alle ' + fmtOra(adesso);

/* ───────────────────────────── selettore (INV-174, r.3221–3246) ───────────────────────────── */

export interface VoceSelettore { readonly valore: string; readonly testo: string }
export interface GruppoSelettore { readonly etichetta: string; readonly voci: readonly VoceSelettore[] }

/** r.3223–3232: i giorni con sedute chiuse con serie, dal più recente; le sedute di un giorno nell'ordine dello stato. */
export function giorniAllenati(d: Dominio): { data: DataISO; sessioni: Sessione[] }[] {
  const m = new Map<DataISO, Sessione[]>();
  for (const s of d.sessioni()) {
    if (!s.chiusa || !statSessione(s).serie) continue;
    const a = m.get(s.data);
    if (a) a.push(s);
    else m.set(s.data, [s]);
  }
  return [...m.keys()].sort().reverse().map((data) => ({ data, sessioni: m.get(data) ?? [] }));
}

/** r.3233–3245: «Periodo» (28, 56, 84, 0) e, se ci sono, i singoli allenamenti «ven 20 nov · A+B · N serie». */
export function opzioniPeriodo(d: Dominio): GruppoSelettore[] {
  const out: GruppoSelettore[] = [{
    etichetta: 'Periodo',
    voci: COSTANTI.report.periodi.map((g) => ({ valore: String(g), testo: g ? 'Ultime ' + String(g / 7) + ' settimane' : 'Tutto lo storico' })),
  }];
  const gg = giorniAllenati(d);
  if (gg.length) {
    out.push({
      etichetta: 'Singolo allenamento',
      voci: gg.map((g) => ({
        valore: 'd:' + g.data,
        testo: fmtGiornoBreve(g.data) + ' · ' + g.sessioni.map((s) => s.giorno).join('+') + ' · ' +
          String(g.sessioni.reduce((n, s) => n + statSessione(s).serie, 0)) + ' serie',
      })),
    });
  }
  return out;
}

/** r.3245: la scelta resta se c'è ancora, altrimenti il predefinito (56). */
export function valoreScelto(gruppi: readonly GruppoSelettore[], corrente: string): string {
  return gruppi.some((g) => g.voci.some((v) => v.valore === corrente)) ? corrente : String(COSTANTI.report.predefinito);
}

export function selettoreHtml(gruppi: readonly GruppoSelettore[]): string {
  return gruppi.map((g) => '<optgroup label="' + esc(g.etichetta) + '">' +
    g.voci.map((v) => '<option value="' + esc(v.valore) + '">' + esc(v.testo) + '</option>').join('') + '</optgroup>').join('');
}

/* ───────────────────────────── report di periodo (INV-176…183, r.3247–3322) ───────────────────────────── */

/** INV-177 (r.3264–3298) «Target vs eseguito». Bp-4 §6.2: le sedute del periodo si raggruppano UNA volta per
 *  scheda|settimana|giorno (O(N)) invece di filtrarle tutte per ogni esercizio e settimana. */
export function bloccoSettimane(d: Dominio, giorni: number, adesso: EpochMs): string {
  const dentro = nelPeriodo(giorni, adesso);
  const gruppi = new Map<string, Sessione[]>();
  const conSedute = new Set<number>();
  for (const x of d.sessioni()) {
    if (!dentro(x)) continue;
    const sc = schedaDi(d, x);
    conSedute.add(sc);
    const k = String(sc) + '|' + String(x.settimana) + '|' + x.giorno;
    const a = gruppi.get(k);
    if (a) a.push(x);
    else gruppi.set(k, [x]);
  }
  const schede = [...d.cat.schede].reverse().filter((sc) => conSedute.has(sc.id));
  let out = '<div class="card rex"><h2 class="sec">Target vs eseguito · settimana per settimana</h2>' +
    '<p class="muted" style="margin-bottom:8px">T = assegnato dal trainer · F = fatto davvero. In grassetto le serie a ripetizioni massime.</p>';
  for (const sc of schede) {
    if (schede.length > 1) {
      out += '<h3 style="font-size:16px;font-weight:900;margin:18px 0 2px">' + esc(sc.nome) +
        ' <span class="muted" style="font-size:12px;font-weight:700">' + fmtData(sc.inizio) + '–' + fmtData(sc.fine) + '</span></h3>';
    }
    for (const g of sc.giorni) {
      let righe = '';
      for (const e of g.esercizi) {
        for (let w = 1; w <= sc.settimane; w++) {
          const sess = gruppi.get(String(sc.id) + '|' + String(w) + '|' + g.id);
          if (!sess) continue;
          const t = d.targetSerie(e, w), f = d.appiattisci(e, w), primo = t[0];
          let fatto = '—';
          if (e.tipo === 'rt') {
            const dato = sess.map((x) => x.rt?.[e.id]).filter((x) => x !== undefined).pop();
            if (dato) {
              const sec = dato.sec || 0;
              fatto = esc(testo('rt.fatto', { reps: dato.reps || 0, m: Math.floor(sec / 60), s: sec % 60 }));
            }
          } else {
            const fatte = sess.flatMap((x) => (x.esercizi[e.id] ?? []).flatMap((y, i) => (y.fatta ? [{ y, i }] : [])));
            if (fatte.length) {
              fatto = compatta(fatte.map(({ y, i }) => {
                const tt = t[i], v = esc(fattoBreve(y, f));
                return tt && !('rt' in tt) && tt.max ? '<b>' + v + '</b>' : v;
              }));
            }
          }
          righe += '<tr><td>' + esc(e.n) + (e.ss ? ' <span class="muted">⇄</span>' : '') + '</td><td class="tnum">S' + String(w) + '</td>' +
            '<td class="tnum">' + esc(primo && 'rt' in primo ? String(primo.rt) + ' RT' : compatta(t.map((x) => serieTxt(x, f)))) + '</td>' +
            '<td class="tnum">' + fatto + '</td></tr>';
        }
      }
      if (righe) {
        out += '<h3 style="font-size:15px;font-weight:900;margin:14px 0 4px">' + esc(nomeDi(g)) + '</h3>' +
          '<table><tr><th>Esercizio</th><th>Sett.</th><th>Target</th><th>Eseguito</th></tr>' + righe + '</table>';
      }
    }
  }
  return out + '</div>';
}

/** INV-179 (r.3256–3262): volume per gruppo sul periodo, solo i gruppi con volume, dal più grande; '' senza volume. */
export function bloccoGruppi(d: Dominio, giorni: number, adesso: EpochMs): string {
  const vg = volumeGruppi(d, giorni, adesso);
  const chiavi = Object.keys(GRUPPI) as IdGruppo[];
  const tot = chiavi.reduce((v, k) => v + vg[k].vol, 0);
  if (!tot) return '';
  return '<div class="card rex"><h2 class="sec">Volume per gruppo muscolare</h2>' +
    '<table><tr><th>Gruppo</th><th>Volume</th><th>Serie</th><th>Quota</th></tr>' +
    chiavi.filter((k) => vg[k].vol > 0).sort((a, b) => vg[b].vol - vg[a].vol).map((k) =>
      '<tr><td>' + esc(GRUPPI[k].nome) + '</td><td class="tnum">' + Math.round(vg[k].vol).toLocaleString('it-IT') + ' kg</td>' +
      '<td class="tnum">' + String(vg[k].serie) + '</td><td class="tnum">' + String(Math.round(vg[k].vol / tot * 100)) + '%</td></tr>').join('') +
    '</table></div>';
}

export interface PuntoEs { readonly data: DataISO; readonly best: number; readonly vol: number; readonly serie: readonly Serie[] }

/** seriePerEsercizio (r.3179–3189): per ogni seduta chiusa del periodo il migliore (kg, o ripetizioni a corpo libero),
 *  il volume e le serie fatte con il valore che conta. */
export function seriePerEsercizio(d: Dominio, ex: Pick<EsercizioPiatto, 'id' | 'corpo'>, giorni: number, adesso: EpochMs): PuntoEs[] {
  const dentro = nelPeriodo(giorni, adesso), corpo = !!ex.corpo, out: PuntoEs[] = [];
  for (const s of d.sessioni()) {
    if (!dentro(s)) continue;
    const arr = (s.esercizi[ex.id] ?? []).filter((x) => x.fatta && (corpo ? x.reps != null : x.kg != null));
    if (!arr.length) continue;
    out.push({
      data: s.data, best: Math.max(...arr.map((x) => (corpo ? x.reps || 0 : x.kg ?? 0))),
      vol: arr.reduce((v, x) => v + volSerie(x), 0), serie: arr,
    });
  }
  return out;
}

/** Il grafico di un blocco esercizio, da disegnare dopo il resto (§4.6) nel riquadro #rep-ch-<id>. */
export interface GraficoEs { readonly id: string; readonly punti: readonly { x: string; y: number }[]; readonly unita: 'kg' | 'rip' }

/** INV-180 (r.3306–3318): un blocco per esercizio con dati nel periodo: KPI, riquadro del grafico, tabella. */
export function blocchiEsercizi(d: Dominio, ctx: Contesto, giorni: number, adesso: EpochMs): { html: string; grafici: GraficoEs[] } {
  let html = '';
  const grafici: GraficoEs[] = [];
  for (const e of tuttiEs(d, ctx)) {
    const pts = seriePerEsercizio(d, e, giorni, adesso);
    if (!pts.length) continue;
    const best = Math.max(...pts.map((p) => p.best)), vol = Math.round(pts.reduce((v, p) => v + p.vol, 0));
    html += '<div class="card rex"><h2 class="sec">' + esc(e.nome) + '</h2>' +
      '<div class="kpi">' + (e.corpo ? '<span><b class="tnum">' + String(best) + ' rip</b>migliori ripetizioni</span>'
        : '<span><b class="tnum">' + esc(kgCorto(best, e)) + ' kg</b>miglior carico</span>') +
      '<span><b class="tnum">' + vol.toLocaleString('it-IT') + ' kg</b>volume totale</span>' +
      '<span><b class="tnum">' + String(pts.length) + '</b>sessioni</span></div>' +
      '<div id="rep-ch-' + esc(e.id) + '" class="chartwrap"></div>' +
      '<table><tr><th>Data</th><th>Serie (kg × rip)</th><th>Best</th><th>Volume</th></tr>' +
      pts.map((p) => '<tr><td class="tnum">' + fmtData(p.data) + '</td><td class="tnum">' +
        esc(p.serie.map((x) => fattoBreve(x, e)).join(' · ')) + '</td><td class="tnum">' + String(p.best) + '</td>' +
        '<td class="tnum">' + String(Math.round(p.vol)) + '</td></tr>').join('') + '</table></div>';
    grafici.push({ id: e.id, punti: pts.map((p) => ({ x: p.data, y: p.best })), unita: e.corpo ? 'rip' : 'kg' });
  }
  return { html, grafici };
}

/** INV-181, INV-182 [Q] (r.3302–3305): le note delle sedute chiuse DEL PERIODO (D-25); « · S{id}» con più schede. */
export function bloccoNote(d: Dominio, giorni: number, adesso: EpochMs): string {
  const dentro = nelPeriodo(giorni, adesso), piuSchede = d.cat.schede.length > 1;
  const righe = d.sessioni().filter((s) => dentro(s) && s.note).map((s) =>
    '<tr><td class="tnum">' + fmtData(s.data) + '</td><td>' + esc(s.giorno) + (piuSchede ? ' · S' + String(schedaDi(d, s)) : '') +
    '</td><td>' + esc(s.note) + '</td></tr>').join('');
  return righe ? '<div class="card rex"><h2 class="sec">Note delle sedute</h2>' +
    '<table><tr><th>Data</th><th>Giorno</th><th>Nota</th></tr>' + righe + '</table></div>' : '';
}

/** INV-183 (r.3299–3301): un resoconto per scheda con testo, dalla più recente. */
export function bloccoResoconti(d: Dominio, resoconti: Readonly<Record<string, string>>): string {
  return [...d.cat.schede].reverse().map((sc) => ({ sc, r: resoconti[String(sc.id)] ?? '' })).filter((x) => x.r).map((x) =>
    '<div class="card rex"><h2 class="sec">Resoconto di Alessandro · ' + esc(x.sc.nome) + '</h2>' +
    '<p style="white-space:pre-wrap;font-size:13.5px;line-height:1.6">' + esc(x.r) + '</p></div>').join('');
}

/** INV-175 (r.3252): «Scheda 2 · obiettivo · inizio–fine · settimana N/6» della scheda del Contesto. */
export function rigaSchedaStampa(ctx: Contesto): string {
  const sc = ctx.scheda;
  return sc.nome + ' · ' + sc.obiettivo + ' · ' + fmtData(sc.inizio) + '–' + fmtData(sc.fine) +
    ' · settimana ' + String(ctx.settimana) + '/' + String(sc.settimane);
}

export interface ModelloReport {
  readonly printScheda: string;
  readonly printPeriod: string;
  /** Il contenuto di #reportBody. */
  readonly corpo: string;
  readonly grafici: readonly GraficoEs[];
  /** §4.6: lo stesso corpo in tre pezzi (corpo = prima + esercizi + dopo), per disegnare i blocchi per esercizio (la parte
   *  più pesante) nel frame dopo il resto, come i grafici. null se non c'è niente da rimandare. */
  readonly differito?: { readonly prima: string; readonly esercizi: string; readonly dopo: string } | null;
}

/** renderReport (r.3247–3322) per un periodo di `giorni` (28, 56, 84; 0 = tutto lo storico). Senza blocchi per
 *  esercizio il corpo è solo «Nessuna sessione nel periodo scelto.» (INV-176). */
export function modelloReport(d: Dominio, ctx: Contesto, giorni: number, adesso: EpochMs,
  resoconti: Readonly<Record<string, string>>): ModelloReport {
  const es = blocchiEsercizi(d, ctx, giorni, adesso);
  const prima = es.html ? bloccoSettimane(d, giorni, adesso) + bloccoGruppi(d, giorni, adesso) : '';
  const dopo = es.html ? bloccoNote(d, giorni, adesso) + bloccoResoconti(d, resoconti) : '';
  return {
    printScheda: rigaSchedaStampa(ctx),
    printPeriod: 'Periodo: ' + (giorni ? 'ultime ' + String(giorni / 7) + ' settimane' : 'tutto lo storico') + generato(adesso),
    corpo: es.html ? prima + es.html + dopo : VUOTO_PERIODO,
    grafici: es.grafici,
    differito: es.html ? { prima, esercizi: es.html, dopo } : null,
  };
}

/** INV-184 (renderReportGiorno r.3325–3356): riepilogo della giornata e, per ogni seduta chiusa di quella data, la sua
 *  scheda compilata (P10, ricevuta per iniezione). La riga «Scheda …» resta quella della scheda del Contesto. */
export function modelloReportGiorno(d: Dominio, ctx: Contesto, data: DataISO, adesso: EpochMs,
  schedaCompilata: (s: Sessione) => string): ModelloReport {
  const sess = d.sessioni().filter((s) => s.chiusa && s.data === data);
  const dl = fmtDataLunga(data, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const base = { printScheda: rigaSchedaStampa(ctx), printPeriod: 'Allenamento di ' + dl + generato(adesso), grafici: [] };
  if (!sess.length) return { ...base, corpo: VUOTO_GIORNO };

  const nome = (s: Sessione): string => nomeGiorno(ctx, s.giorno) || 'Giorno ' + s.giorno;
  const tot = sess.reduce((a, s) => { const x = statSessione(s); return { serie: a.serie + x.serie, vol: a.vol + x.vol }; }, { serie: 0, vol: 0 });
  const durata = sess.reduce((m, s) => m + (s.inizio && s.fine ? Math.round((s.fine - s.inizio) / 60000) : 0), 0);
  const nEs = new Set(sess.flatMap((s) => Object.entries(s.esercizi).filter(([, a]) => a.some((x) => x.fatta)).map(([id]) => id))).size;
  const ad = sess.map((s) => aderenza(d, s)).reduce((m, x) => ({ ok: m.ok + x.ok, tot: m.tot + x.tot }), { ok: 0, tot: 0 });
  const meta = sess.map((s) => esc(nome(s)) +
    (s.inizio ? ' · ' + fmtOra(s.inizio) + (s.fine ? '–' + fmtOra(s.fine) : '') : '') +
    (s.luogoNome ? ' · 📍 ' + esc(s.luogoNome) : '') + (s.pt ? ' · 🧑‍🏫 seguito dal personal trainer' : '')).join('<br>');

  let corpo = '<div class="card"><h2 class="sec">' + esc(dl.charAt(0).toUpperCase() + dl.slice(1)) + '</h2>' +
    '<div class="kpi"><span><b class="tnum">' + String(tot.serie) + '</b>serie</span>' +
    '<span><b class="tnum">' + Math.round(tot.vol).toLocaleString('it-IT') + ' kg</b>volume</span>' +
    (durata ? '<span><b class="tnum">' + String(durata) + '′</b>durata</span>' : '') +
    (ad.tot ? '<span><b class="tnum">' + String(Math.round(ad.ok / ad.tot * 100)) + '%</b>a target (' + String(ad.ok) + '/' +
      String(ad.tot) + ')</span>' : '') +
    '<span><b class="tnum">' + String(nEs) + '</b>esercizi</span></div>' +
    '<p class="muted" style="margin-top:10px">' + meta + '</p>' +
    '</div>';
  for (const s of sess) {
    corpo += '<div class="card rex"><h2 class="sec">' + esc(nome(s)) + ' · scheda compilata</h2>' + schedaCompilata(s) + '</div>';
  }
  return { ...base, corpo };
}
