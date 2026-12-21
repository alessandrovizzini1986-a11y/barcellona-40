/* Riepilogo dello Storico (richiesta del 01/12: «non pagine e pagine, un recap con immaginone e poi il dettaglio»).
   La pagina dello Storico si apre su poche card grandi, una per argomento; il tocco porta alla pagina di dettaglio
   (vista.ts), che contiene le sezioni di sempre. Vale per il proprietario e per la vista trainer.
   Modello e HTML puri, solo lettura (C-30); in vista trainer i «7 giorni» finiscono all'ultima seduta pubblicata
   (come la mappa, bp-3 §9.3 regola 5). */
import type { Contesto, Dominio, EpochMs, IdGruppo, Sessione } from '../../types.ts';
import { esitoEs } from '../../dominio/esiti.ts';
import { GRUPPI, aderenza, chiuseConSerie, volumeGruppi } from '../../dominio/metriche.ts';
import { ringSVG } from '../componenti/anello.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';
import { pctATarget } from './colpo-occhio.ts';
import { durataMin, mezzogiornoDi, schedaDi, settDi, settimanaDi, statDi } from './modello.ts';

/** Evento sul documento: chi lo manda (lo Spotlight Tour prima di aprirsi) riporta lo Storico al riepilogo. */
export const EVENTO_RIEPILOGO = 'ih:storico-riepilogo';

/** Le pagine di dettaglio dello Storico. */
export type PaginaStorico = 'seduta' | 'scheda' | 'muscoli' | 'progressi' | 'sedute' | 'dati';
export const PAGINE: readonly PaginaStorico[] = ['seduta', 'scheda', 'muscoli', 'progressi', 'sedute', 'dati'];

export const TITOLI: Readonly<Record<PaginaStorico, string>> = {
  seduta: 'Ultima seduta', scheda: 'Scheda e settimane', muscoli: 'Muscoli', progressi: 'Progressi', sedute: 'Sedute',
  dati: 'Dati e backup',
};

export interface ModelloRiepilogo {
  readonly ultima: {
    readonly id: string; readonly data: string; readonly giorno: string; readonly settimana: number; readonly pct: number | null;
    readonly minuti: number | null; readonly serie: number; readonly vol: number;
    readonly su: number; readonly ok: number; readonly giu: number; readonly part: number;
  } | null;
  readonly scheda: { readonly nome: string; readonly settimana: number; readonly settimane: number; readonly fatte: number; readonly previste: number } | null;
  /** Serie per gruppo negli ultimi 7 giorni, dal gruppo con più serie. */
  readonly muscoli: readonly { readonly id: IdGruppo; readonly nome: string; readonly serie: number }[];
  /** Volume delle ultime 8 sedute (la più recente in fondo) e record di carico nella scheda della più recente. */
  readonly volumi: readonly { readonly data: string; readonly vol: number }[];
  readonly record: number;
  readonly sedute: { readonly totali: number; readonly settimana: number; readonly ultime: readonly { readonly data: string; readonly giorno: string }[] };
  /** Solo proprietario: sedute da sistemare e ultimo backup (null = mai). */
  readonly daSistemare: number;
  readonly ultimoBackup: EpochMs | null;
}

export function modelloRiepilogo(d: Dominio, ctx: Contesto, o: { trainer: boolean; adesso: EpochMs; daSistemare: number;
  ultimoBackup: EpochMs | null }): ModelloRiepilogo {
  const chiuse = chiuseConSerie(d);
  const s: Sessione | undefined = chiuse[chiuse.length - 1];
  // fine della finestra dei 7 giorni: oggi, o in vista trainer il giorno dell'ultima seduta pubblicata
  const fine = o.trainer && s ? mezzogiornoDi(s.data) + 12 * 3600_000 : o.adesso;
  let ultima: ModelloRiepilogo['ultima'] = null, scheda: ModelloRiepilogo['scheda'] = null, record = 0;
  if (s) {
    const sc = schedaDi(d, s), w = settDi(d, s), st = statDi(d, s);
    const esiti = Object.keys(s.esercizi).flatMap((id) => { const e = esitoEs(d, ctx, s, id); return e ? [e] : []; });
    const conta = (c: string): number => esiti.filter((e) => e.cls === c).length;
    ultima = {
      id: s.id, data: s.data, giorno: s.giorno, settimana: w, pct: pctATarget(aderenza(d, s), esiti),
      minuti: durataMin(s), serie: st.serie, vol: st.vol, su: conta('up'), ok: conta('ok'), giu: conta('down'), part: conta('part'),
    };
    const mie = chiuse.filter((x) => schedaDi(d, x).id === sc.id);
    const oggiW = o.trainer ? w : ctx.scheda.id === sc.id ? ctx.settimana : settimanaDi(ctx.oggi, sc);
    scheda = { nome: sc.nome, settimana: Math.max(w, oggiW), settimane: sc.settimane, fatte: mie.length, previste: sc.sedute * sc.settimane };
    record = mie.reduce((n, x) => n + Object.keys(x.esercizi).filter((id) => esitoEs(d, ctx, x, id)?.pr === true).length, 0);
  }
  const vg = volumeGruppi(d, 7, fine);
  const muscoli = (Object.keys(GRUPPI) as IdGruppo[]).map((id) => ({ id, nome: GRUPPI[id].nome, serie: vg[id].serie }))
    .filter((x) => x.serie > 0).sort((a, b) => b.serie - a.serie);
  const ultime8 = chiuse.slice(-8);
  const sett = chiuse.filter((x) => fine - mezzogiornoDi(x.data) < 7 * 864e5 && mezzogiornoDi(x.data) <= fine);
  return {
    ultima, scheda, muscoli, record,
    volumi: ultime8.map((x) => ({ data: x.data, vol: statDi(d, x).vol })),
    sedute: { totali: chiuse.length, settimana: sett.length, ultime: chiuse.slice(-3).reverse().map((x) => ({ data: x.data, giorno: x.giorno })) },
    daSistemare: o.daSistemare, ultimoBackup: o.ultimoBackup,
  };
}

const kg = (v: number): string => Math.round(v).toLocaleString('it-IT') + ' kg';

function card(p: PaginaStorico, titolo: string, corpo: string, piede: string, extra = ''): string {
  return '<button type="button" class="hcard" data-a="pag" data-p="' + p + '"' + extra + '>' +
    '<span class="hc-tit">' + esc(titolo) + '</span>' + corpo + '<span class="hc-piede">' + esc(piede) + ' ›</span></button>';
}

/** Le card del riepilogo. trainer: niente card dei dati. */
export function riepilogoHtml(m: ModelloRiepilogo, trainer: boolean): string {
  const u = m.ultima;
  const seduta = card('seduta', 'Ultima seduta', u
    ? '<span class="ring hc-ring">' + ringSVG((u.pct ?? 0) / 100, 96) + '<span class="hc-pct"><b class="tnum">' + String(u.pct ?? '—') +
      '%</b><i>a target</i></span></span>' +
      '<span class="hc-big">Giorno ' + esc(u.giorno) + ' <small>· sett. ' + String(u.settimana) + '</small></span>' +
      '<span class="hc-sub">' + esc(fmtData(u.data)) + (u.minuti ? ' · ' + String(u.minuti) + '′' : '') + ' · ' + String(u.serie) +
      ' serie · ' + esc(kg(u.vol)) + '</span>' +
      '<span class="hc-esiti">' + (u.su ? '<span class="up">▲ ' + String(u.su) + '</span>' : '') + (u.ok ? '<span class="ok">✓ ' + String(u.ok) + '</span>' : '') +
      (u.giu ? '<span class="down">▼ ' + String(u.giu) + '</span>' : '') + (u.part ? '<span class="part">◐ ' + String(u.part) + '</span>' : '') + '</span>'
    : '<span class="hc-vuoto">Ancora nessuna seduta</span>', 'Esiti, RIR, stallo e fatica', ' data-ruolo="principale"');

  const sc = m.scheda;
  const pctScheda = sc ? Math.min(100, Math.round((sc.fatte / Math.max(1, sc.previste)) * 100)) : 0;
  const scheda = card('scheda', sc ? sc.nome : 'Scheda', sc
    ? '<span class="hc-big tnum">' + String(sc.fatte) + '<small> / ' + String(sc.previste) + ' sedute</small></span>' +
      '<span class="hc-barra"><i style="--hc-p:' + (pctScheda / 100).toFixed(3) + '"></i></span>' +
      '<span class="hc-sub">Settimana ' + String(sc.settimana) + ' di ' + String(sc.settimane) + '</span>'
    : '<span class="hc-vuoto">Nessuna seduta nella scheda</span>', 'Le settimane esercizio per esercizio');

  const maxS = Math.max(1, ...m.muscoli.map((x) => x.serie));
  const muscoli = card('muscoli', 'Muscoli · 7 giorni', m.muscoli.length
    ? '<span class="hc-gruppi">' + m.muscoli.slice(0, 4).map((x) => '<span class="hc-g"><span>' + esc(x.nome) + '</span><span class="hc-gb"><i style="--hc-p:' +
      (x.serie / maxS).toFixed(3) + ';--hc-c:var(' + GRUPPI[x.id].colore + ')"></i></span><b class="tnum">' + String(x.serie) + '</b></span>').join('') + '</span>'
    : '<span class="hc-vuoto">Nessuna serie negli ultimi 7 giorni</span>', 'Mappa e volumi');

  const maxV = Math.max(1, ...m.volumi.map((x) => x.vol));
  const progressi = card('progressi', 'Progressi', m.volumi.length
    ? '<span class="hc-colonne">' + m.volumi.map((x) => '<i style="--hc-p:' + Math.max(0.08, x.vol / maxV).toFixed(3) + '" title="' +
      esc(fmtData(x.data) + ' · ' + kg(x.vol)) + '"></i>').join('') + '</span>' +
      '<span class="hc-sub">' + (m.record ? '🏆 ' + String(m.record) + (m.record === 1 ? ' record di carico' : ' record di carico') + ' nella scheda'
        : 'Volume delle ultime ' + String(m.volumi.length) + ' sedute') + '</span>'
    : '<span class="hc-vuoto">Ancora nessun dato</span>', 'Grafico per esercizio');

  const sedute = card('sedute', 'Sedute', '<span class="hc-big tnum">' + String(m.sedute.totali) + '<small> totali · ' + String(m.sedute.settimana) +
    ' in 7 giorni</small></span>' +
    (m.sedute.ultime.length ? '<span class="hc-lista">' + m.sedute.ultime.map((x) => '<span>' + esc(fmtData(x.data)) + ' · Giorno ' + esc(x.giorno) +
      '</span>').join('') + '</span>' : '') +
    (!trainer && m.daSistemare ? '<span class="hc-avviso">⚠ ' + String(m.daSistemare) + ' da sistemare</span>' : ''),
  'Tutte le sedute, serie per serie');

  const dati = trainer ? '' : card('dati', 'Dati e backup', '<span class="hc-sub">' + (m.ultimoBackup
    ? 'Ultimo backup: ' + esc(fmtData(m.ultimoBackup)) : 'Nessun backup ancora') + '</span>', 'Backup, import e link per Stefano');

  return '<div class="hgrid" data-testid="riepilogo">' + seduta + scheda + muscoli + progressi + sedute + dati + '</div>';
}
