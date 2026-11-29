/* «Settimana per esercizio» (vista trainer, richiesta di Stefano del 29/11/2026). Una settimana della scheda in una
   tabella: una riga per esercizio, raggruppate per giorno della scheda, con tutto quello che serve per leggere la
   progressione senza aprire le sedute una per una:
   - le serie fatte in ogni seduta della settimana (compattate, con esito, RIR, PT e ★ record di carico);
   - il target della settimana;
   - il massimale: serie «a max» (rip fatte e volta prima), 1RM stimato migliore della settimana e record fino a lì;
   - il confronto con l'ultima volta prima della settimana, con la regola dello stallo (INV-161): meno assistenza per
     gli assistiti, 1RM stimato, altrimenti ripetizioni;
   - il volume della settimana.
   La nota di Ale nel modello dati è della seduta (Sessione.note), non dell'esercizio: sta sotto il giorno a cui
   appartiene, accanto agli esercizi di quella seduta.
   Modello puro (solo lettura, C-30) e HTML separati; niente DOM, niente orologio. */
import type { ClasseEsito, Contesto, DataISO, Dominio, EsercizioDef, Rir, SchedaDef, Sessione } from '../../types.ts';
import { exById } from '../../dominio/esercizi.ts';
import { esitoEs, valoreProg } from '../../dominio/esiti.ts';
import { chiuseConSerie, e1rm, volSerie } from '../../dominio/metriche.ts';
import { targetTxt } from '../../dominio/target.ts';
import { esc } from '../dom.ts';
import { fmtDataLunga, fmtNum } from '../formato.ts';
import { ESITO } from './colpo-occhio.ts';
import { durataMin, schedaDi, settDi } from './modello.ts';

export const T = {
  titolo: 'Settimana per esercizio',
  spiega: 'Una riga per esercizio: serie di ogni seduta, massimale, confronto con la volta prima e volume.',
  prec: 'Settimana precedente',
  succ: 'Settimana successiva',
  esercizio: 'Esercizio',
  serie: 'Serie fatte',
  max: 'Max · 1RM',
  confronto: 'Vs prima',
  volume: 'Volume',
  nonFatto: 'non fatto questa settimana',
  saltato: 'non fatto',
  nota: 'Nota di Ale',
  vuoto: 'Ancora nessuna seduta pubblicata.',
  legenda: '✓ a target · ▲ sopra · ▼ sotto · ◐ incompleto · — saltato · 1RM stimato con Epley',
} as const;

/** Una settimana della scheda: la chiave della tabella. */
export interface ChiaveSettimana { readonly scheda: number; readonly settimana: number }

/** L'esercizio in una seduta della settimana. */
export interface VoceSeduta {
  readonly sedutaId: string; readonly data: DataISO;
  /** Serie compattate («3× 60×8 · 62.5×7»), o «12 rip in 7'40"» per l'RT; '' se non fatto. */
  readonly fatto: string;
  readonly cls: ClasseEsito;
  readonly rir: Rir | null; readonly pt: boolean; readonly pr: boolean;
  /** Ripetizioni della serie «a max» di questa seduta e della volta prima (null se non c'è). */
  readonly maxR: number | null; readonly maxPrima: number | null;
}

/** testo: «+4,1 kg 1RM», «−5 kg assist.», «+2 rip» o «=»; rif: la data della volta prima («05/11»). */
export interface Confronto { readonly testo: string; readonly rif: string; readonly segno: 'su' | 'uguale' | 'giu' }

export interface RigaEsercizio {
  readonly id: string; readonly nome: string;
  /** Target della settimana dalla scheda («3 × 60 kg×8»); '' se l'esercizio non è nella scheda. */
  readonly target: string;
  /** Una voce per seduta del giorno, nell'ordine delle date. */
  readonly sedute: readonly VoceSeduta[];
  /** Miglior 1RM stimato della settimana e record fino all'ultima seduta della settimana (kg). */
  readonly e1rm: number | null; readonly recordE1rm: number | null;
  /** Ultima serie a max della settimana, con la volta prima. */
  readonly maxR: number | null; readonly maxPrima: number | null;
  readonly confronto: Confronto | null;
  /** kg sollevati nella settimana (assistenza e corpo libero non fanno volume, INV-055). */
  readonly volume: number;
}

export interface SedutaGiorno {
  readonly id: string; readonly data: DataISO; readonly note: string; readonly pt: boolean; readonly durataMin: number | null;
}

export interface GruppoGiorno {
  readonly id: string; readonly nome: string;
  /** Vuoto = giorno della scheda non fatto in questa settimana. */
  readonly sedute: readonly SedutaGiorno[];
  readonly righe: readonly RigaEsercizio[];
}

export interface ModelloSettimana {
  readonly chiave: ChiaveSettimana;
  readonly schedaNome: string; readonly settimane: number;
  /** Lunedì e domenica nominali della settimana della scheda. */
  readonly dal: DataISO; readonly al: DataISO;
  readonly sedute: number;
  readonly gruppi: readonly GruppoGiorno[];
  /** Posizione fra le settimane con sedute (0 = la più vecchia). */
  readonly indice: number; readonly totale: number;
}

const stessa = (a: ChiaveSettimana, b: ChiaveSettimana): boolean => a.scheda === b.scheda && a.settimana === b.settimana;
const chiaveDi = (d: Dominio, s: Sessione): ChiaveSettimana => ({ scheda: schedaDi(d, s).id, settimana: settDi(d, s) });

/** Le settimane con almeno una seduta chiusa con serie, dalla più vecchia alla più recente (ordine delle date). */
export function settimaneConSedute(d: Dominio): ChiaveSettimana[] {
  const out: ChiaveSettimana[] = [];
  for (const s of chiuseConSerie(d)) {
    const k = chiaveDi(d, s);
    if (!out.some((x) => stessa(x, k))) out.push(k);
  }
  return out;
}

/** 'AAAA-MM-GG' + n giorni, sul mezzogiorno locale (lontano dai cambi d'ora). */
function piuGiorni(iso: DataISO, n: number): DataISO {
  const d = new Date(iso + 'T12:00');
  d.setDate(d.getDate() + n);
  return String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const fatteDi = (s: Sessione, id: string) => (s.esercizi[id] ?? []).filter((x) => x.fatta);

/** Il modo in cui valoreProg misura la seduta (INV-161): serve a confrontare solo valori della stessa natura. */
function unitaDi(s: Sessione, def: EsercizioDef): 'assist' | 'e1rm' | 'rip' | null {
  const arr = fatteDi(s, def.id);
  if (!arr.length) return null;
  if (def.assist) return 'assist';
  return arr.some((x) => e1rm(x.kg, x.reps) !== null) ? 'e1rm' : 'rip';
}

function testoDelta(unita: 'assist' | 'e1rm' | 'rip', dd: number): string {
  if (unita === 'assist') return (dd > 0 ? '−' : '+') + fmtNum(Math.abs(dd)) + ' kg assist.';
  const segno = dd > 0 ? '+' : '−';
  return unita === 'e1rm' ? segno + fmtNum(Math.abs(dd), 1) + ' kg 1RM' : segno + fmtNum(Math.abs(dd)) + ' rip';
}

/** Miglior seduta della settimana contro l'ultima seduta chiusa con l'esercizio prima della settimana. */
function confrontoDi(d: Dominio, def: EsercizioDef, mie: readonly Sessione[], primaDel: DataISO): Confronto | null {
  let ora: { v: number; u: 'assist' | 'e1rm' | 'rip' } | null = null;
  for (const s of mie) {
    const v = valoreProg(s, def), u = unitaDi(s, def);
    if (v === null || u === null) continue;
    if (!ora || (u === ora.u && v > ora.v) || (u === 'e1rm' && ora.u === 'rip')) ora = { v, u };
  }
  if (!ora) return null;
  const prec = chiuseConSerie(d).filter((s) => s.data < primaDel && fatteDi(s, def.id).length).pop();
  if (!prec) return null;
  const vp = valoreProg(prec, def), up = unitaDi(prec, def);
  if (vp === null || up !== ora.u) return null;
  const dd = ora.v - vp;
  if (ora.u === 'assist' && Math.abs(dd) < 0.05) {
    // stessa assistenza: contano le ripetizioni a quell'assistenza (punteggio di INV-161, r.2978–2982)
    const ripA = (s: Sessione): number => Math.max(0, ...fatteDi(s, def.id).filter((x) => x.kg === ora.v).map((x) => x.reps || 0));
    const dr = Math.max(...mie.map(ripA)) - ripA(prec);
    if (dr !== 0) {
      return { testo: (dr > 0 ? '+' : '−') + String(Math.abs(dr)) + ' rip a ' + fmtNum(ora.v) + ' kg', rif: fmtData(prec.data), segno: dr > 0 ? 'su' : 'giu' };
    }
  }
  if (Math.abs(dd) < 0.05) return { testo: '=', rif: fmtData(prec.data), segno: 'uguale' };
  return { testo: testoDelta(ora.u, dd), rif: fmtData(prec.data), segno: dd > 0 ? 'su' : 'giu' };
}

/** '26/10', per i confronti (corto: la colonna è stretta). */
function fmtData(iso: DataISO): string {
  const [, m = '', g = ''] = iso.split('-');
  return g + '/' + m;
}

function voceRT(d: Dominio, def: Extract<EsercizioDef, { tipo: 'rt' }>, s: Sessione, w: number): VoceSeduta {
  const dato = s.rt?.[def.id], t = d.targetRT(w, def);
  const reps = dato?.reps ?? 0, sec = dato?.sec ?? 0;
  const fatto = dato && (reps || sec)
    ? String(reps) + ' rip' + (sec ? ' in ' + String(Math.floor(sec / 60)) + "'" + String(sec % 60).padStart(2, '0') + '"' : '')
    : '';
  const cls: ClasseEsito = !fatto ? 'skip' : reps >= t ? 'ok' : 'down';
  return { sedutaId: s.id, data: s.data, fatto, cls, rir: s.rir?.[def.id] ?? null, pt: s.ptEx?.[def.id] === true, pr: false, maxR: null, maxPrima: null };
}

function rigaDi(d: Dominio, ctx: Contesto, def: EsercizioDef, w: number, mie: readonly Sessione[], dal: DataISO): RigaEsercizio {
  const ex = exById(d, ctx, def.id);
  const nome = ex?.nome ?? def.n;
  const target = def.tipo === 'rt' ? String(d.targetRT(w, def)) + ' rip totali' : targetTxt(d.appiattisci(def, w));
  const sedute = mie.map((s): VoceSeduta => {
    if (def.tipo === 'rt') return voceRT(d, def, s, w);
    const e = esitoEs(d, ctx, s, def.id);
    return {
      sedutaId: s.id, data: s.data, fatto: e && e.fatte ? e.txt : '', cls: e && e.fatte ? e.cls : 'skip',
      rir: s.rir?.[def.id] ?? null, pt: s.ptEx?.[def.id] === true, pr: e?.pr ?? false,
      maxR: e?.maxR ?? null, maxPrima: e?.maxPrima ?? null,
    };
  });
  let best: number | null = null, volume = 0;
  for (const s of mie) {
    for (const x of fatteDi(s, def.id)) {
      const v = e1rm(x.kg, x.reps);
      if (v !== null) best = Math.max(best ?? 0, v);
      volume += volSerie(x);
    }
  }
  // record fino all'ultima seduta della settimana: guardando una settimana vecchia non si vede il futuro
  const fino = mie[mie.length - 1]?.data ?? dal;
  let record: number | null = null;
  if (best !== null) {
    for (const s of chiuseConSerie(d)) {
      if (s.data > fino) continue;
      for (const x of fatteDi(s, def.id)) { const v = e1rm(x.kg, x.reps); if (v !== null) record = Math.max(record ?? 0, v); }
    }
  }
  const conMax = [...sedute].reverse().find((v) => v.maxR !== null);
  return {
    id: def.id, nome, target, sedute, e1rm: best, recordE1rm: record,
    maxR: conMax?.maxR ?? null, maxPrima: conMax?.maxPrima ?? null,
    confronto: def.tipo === 'rt' ? null : confrontoDi(d, def, mie, dal), volume,
  };
}

/** Il modello di una settimana; senza chiave (o con una chiave sparita) l'ultima con sedute. null senza sedute. */
export function modelloSettimana(d: Dominio, ctx: Contesto, scelta: ChiaveSettimana | null): ModelloSettimana | null {
  const tutte = settimaneConSedute(d);
  if (!tutte.length) return null;
  let indice = scelta ? tutte.findIndex((k) => stessa(k, scelta)) : -1;
  if (indice < 0) indice = tutte.length - 1;
  const chiave = tutte[indice] as ChiaveSettimana;
  const sedute = chiuseConSerie(d).filter((s) => stessa(chiaveDi(d, s), chiave));
  const sc: SchedaDef = d.cat.schedaPerId(chiave.scheda) ?? schedaDi(d, sedute[0] as Sessione);
  const w = chiave.settimana;
  const dal = piuGiorni(sc.inizio, (w - 1) * 7), al = piuGiorni(dal, 6);
  const idsScheda = new Set(sc.giorni.map((g) => g.id));
  const giorni = [...sc.giorni.map((g) => ({ id: g.id, nome: g.nome, defs: g.esercizi })),
    // giorni delle sedute che la scheda non conosce (non dovrebbe succedere): esercizi dal catalogo
    ...[...new Set(sedute.map((s) => s.giorno))].filter((g) => !idsScheda.has(g)).map((g) => ({ id: g, nome: 'Giorno ' + g, defs: [] }))];
  const gruppi = giorni.map((g): GruppoGiorno => {
    const mie = sedute.filter((s) => s.giorno === g.id);
    const defs = [...g.defs];
    for (const s of mie) {
      for (const id of [...Object.keys(s.esercizi), ...Object.keys(s.rt ?? {})]) {
        const def = d.cat.defById(id);
        if (def && !defs.some((x) => x.id === id) && (fatteDi(s, id).length || s.rt?.[id])) defs.push(def);
      }
    }
    return {
      id: g.id, nome: g.nome,
      sedute: mie.map((s) => ({ id: s.id, data: s.data, note: (s.note ?? '').trim(), pt: s.pt === true, durataMin: durataMin(s) })),
      righe: mie.length ? defs.map((def) => rigaDi(d, ctx, def, w, mie, dal)) : [],
    };
  });
  return { chiave, schedaNome: sc.nome, settimane: sc.settimane, dal, al, sedute: sedute.length, gruppi, indice, totale: tutte.length };
}

/* ───────────────────────────── HTML ───────────────────────────── */

const giornoCorto = (iso: DataISO): string => fmtDataLunga(iso, { weekday: 'short', day: 'numeric', month: 'numeric' });
const dataCorta = (iso: DataISO): string => fmtDataLunga(iso, { day: 'numeric', month: 'short' });
const kg = (n: number): string => fmtNum(n, 1) + ' kg';

function cellaSerie(r: RigaEsercizio, conGiorno: boolean): string {
  return r.sedute.map((v) => {
    const [icona, etichetta] = ESITO[v.cls];
    return '<div class="swf ' + v.cls + '">' +
      (conGiorno ? '<span class="swd">' + esc(giornoCorto(v.data)) + '</span>' : '') +
      '<i class="swi" title="' + esc(etichetta) + '" aria-label="' + esc(etichetta) + '">' + icona + '</i>' +
      '<span class="swv">' + esc(v.fatto || T.saltato) + '</span>' +
      (v.pr ? '<span class="prbadge">★ PR</span>' : '') + (v.pt ? '<span class="ptbadge">PT</span>' : '') +
      (v.rir !== null ? '<span class="rirbadge">RIR ' + (v.rir >= 3 ? '3+' : String(v.rir)) + '</span>' : '') + '</div>';
  }).join('');
}

function cellaMax(r: RigaEsercizio): string {
  const p: string[] = [];
  if (r.maxR !== null) {
    p.push('<b>max ' + String(r.maxR) + ' rip</b>' + (r.maxPrima !== null ? ' <span class="swm">(prima ' + String(r.maxPrima) + ')</span>' : ''));
  }
  if (r.e1rm !== null) {
    const nuovo = r.recordE1rm !== null && r.e1rm >= r.recordE1rm - 0.05;
    p.push('<b>1RM ≈ ' + esc(kg(r.e1rm)) + '</b>' + (r.recordE1rm !== null
      ? (nuovo ? ' <span class="swrec">record</span>' : ' <span class="swm">rec. ' + esc(kg(r.recordE1rm)) + '</span>') : ''));
  }
  return p.length ? p.map((x) => '<div>' + x + '</div>').join('') : '<span class="swm">—</span>';
}

function cellaConfronto(r: RigaEsercizio): string {
  if (!r.confronto) return '<span class="swm">—</span>';
  const ic = r.confronto.segno === 'su' ? '▲ ' : r.confronto.segno === 'giu' ? '▼ ' : '';
  return '<span class="swc ' + r.confronto.segno + '">' + ic + esc(r.confronto.testo) + '</span> <small class="swm">vs ' +
    esc(r.confronto.rif) + '</small>';
}

function rigaHtml(r: RigaEsercizio, conGiorno: boolean): string {
  const fatte = r.sedute.filter((v) => v.fatto).length;
  return '<tr class="swr' + (fatte ? '' : ' vuota') + '" data-ex="' + esc(r.id) + '">' +
    '<th scope="row"><b>' + esc(r.nome) + '</b>' + (r.target ? '<small>target ' + esc(r.target) + '</small>' : '') + '</th>' +
    '<td data-l="' + esc(T.serie) + '"><div>' + cellaSerie(r, conGiorno) + '</div></td>' +
    '<td data-l="' + esc(T.max) + '"><div>' + cellaMax(r) + '</div></td>' +
    '<td data-l="' + esc(T.confronto) + '"><div>' + cellaConfronto(r) + '</div></td>' +
    '<td data-l="' + esc(T.volume) + '"><div>' + (r.volume > 0 ? esc(fmtNum(r.volume, 0)) + ' kg' : '<span class="swm">—</span>') + '</div></td></tr>';
}

function testaGiorno(g: GruppoGiorno): string {
  const sedute = g.sedute.map((s) => '<span class="swsd">' + esc(giornoCorto(s.data)) +
    (s.durataMin ? ' · ' + String(s.durataMin) + ' min' : '') + (s.pt ? ' · <span class="ptbadge">PT</span>' : '') + '</span>').join('');
  const note = g.sedute.filter((s) => s.note).map((s) => '<div class="swnota"><b>💬 ' + esc(T.nota) +
    (g.sedute.length > 1 ? ' · ' + esc(giornoCorto(s.data)) : '') + '</b> ' + esc(s.note) + '</div>').join('');
  return '<tr class="swgiorno"><th colspan="5" scope="colgroup"><span class="swgn">' + esc(g.nome) + '</span>' +
    (g.sedute.length ? sedute : '<span class="swm">' + esc(T.nonFatto) + '</span>') + note + '</th></tr>';
}

/** La card intera; m null = niente sedute pubblicate. */
export function settimanaHtml(m: ModelloSettimana | null): string {
  if (!m) return '<div class="card settimana" data-testid="settimana"><p class="muted">' + esc(T.vuoto) + '</p></div>';
  const titolo = m.schedaNome + ' · settimana ' + String(m.chiave.settimana) + ' di ' + String(m.settimane);
  const sotto = dataCorta(m.dal) + ' – ' + dataCorta(m.al) + ' · ' + String(m.sedute) + (m.sedute === 1 ? ' seduta' : ' sedute');
  const freccia = (a: 'sett-prec' | 'sett-succ', attiva: boolean, etichetta: string, segno: string): string =>
    '<button type="button" class="btn swnavb" data-a="' + a + '" aria-label="' + esc(etichetta) + '"' + (attiva ? '' : ' disabled') + '>' + segno + '</button>';
  const corpo = m.gruppi.map((g) => '<tbody class="swg">' + testaGiorno(g) +
    g.righe.map((r) => rigaHtml(r, g.sedute.length > 1)).join('') + '</tbody>').join('');
  return '<div class="card settimana" data-testid="settimana">' +
    '<div class="swnav">' + freccia('sett-prec', m.indice > 0, T.prec, '‹') +
    '<div class="swtit" aria-live="polite"><b>' + esc(titolo) + '</b><span>' + esc(sotto) + '</span></div>' +
    freccia('sett-succ', m.indice < m.totale - 1, T.succ, '›') + '</div>' +
    '<div class="swscroll"><table class="swtab"><caption class="swcap">' + esc(T.titolo + ': ' + titolo) + '</caption>' +
    '<thead><tr><th scope="col">' + esc(T.esercizio) + '</th><th scope="col">' + esc(T.serie) + '</th><th scope="col">' + esc(T.max) +
    '</th><th scope="col">' + esc(T.confronto) + '</th><th scope="col">' + esc(T.volume) + '</th></tr></thead>' + corpo +
    '</table></div><p class="muted swleg">' + esc(T.legenda) + '</p></div>';
}
