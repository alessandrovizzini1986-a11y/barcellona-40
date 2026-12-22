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
  vista: 'Cosa mostrare',
  modoSettimana: 'Settimana',
  modoScheda: 'Tutta la scheda',
  titoloScheda: 'Tutta la scheda',
  schedaPrec: 'Scheda precedente',
  schedaSucc: 'Scheda successiva',
  andamento: 'Andamento',
  scorri: 'Settimane della scheda: la tabella scorre di lato',
  legendaScheda: 'Una colonna per settimana: in ogni casella le serie fatte (più sedute separate da «/»). — = giorno non fatto quella settimana. Andamento: dalla prima all\'ultima settimana fatta. Scorri di lato per vederle tutte.',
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

/** Lunedì della settimana di calendario di `iso`. */
function lunediDi(iso: DataISO): DataISO {
  return piuGiorni(iso, -((new Date(iso + 'T12:00').getDay() + 6) % 7));
}

/** 22/12: con le settimane saltate la settimana 4 del programma può cadere una settimana dopo: valgono le date delle
 *  sedute, non quelle nominali della scheda. */
function periodoDi(sedute: readonly Sessione[], nominale: DataISO): { dal: DataISO; al: DataISO } {
  const date = sedute.map((s) => s.data).sort();
  const dal = date[0] ? lunediDi(date[0]) : nominale;
  return { dal, al: piuGiorni(lunediDi(date.at(-1) ?? nominale), 6) };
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
  const { dal, al } = periodoDi(sedute, piuGiorni(sc.inizio, (w - 1) * 7));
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
  if (!m) return '<div class="card settimana" data-testid="settimana">' + interruttore('settimana') + '<p class="muted">' + esc(T.vuoto) + '</p></div>';
  const titolo = m.schedaNome + ' · settimana ' + String(m.chiave.settimana) + ' di ' + String(m.settimane);
  const sotto = dataCorta(m.dal) + ' – ' + dataCorta(m.al) + ' · ' + String(m.sedute) + (m.sedute === 1 ? ' seduta' : ' sedute');
  const freccia = (a: 'sett-prec' | 'sett-succ', attiva: boolean, etichetta: string, segno: string): string =>
    '<button type="button" class="btn swnavb" data-a="' + a + '" aria-label="' + esc(etichetta) + '"' + (attiva ? '' : ' disabled') + '>' + segno + '</button>';
  const corpo = m.gruppi.map((g) => '<tbody class="swg">' + testaGiorno(g) +
    g.righe.map((r) => rigaHtml(r, g.sedute.length > 1)).join('') + '</tbody>').join('');
  return '<div class="card settimana" data-testid="settimana">' + interruttore('settimana') +
    '<div class="swnav">' + freccia('sett-prec', m.indice > 0, T.prec, '‹') +
    '<div class="swtit" aria-live="polite"><b>' + esc(titolo) + '</b><span>' + esc(sotto) + '</span></div>' +
    freccia('sett-succ', m.indice < m.totale - 1, T.succ, '›') + '</div>' +
    '<div class="swscroll"><table class="swtab"><caption class="swcap">' + esc(T.titolo + ': ' + titolo) + '</caption>' +
    '<thead><tr><th scope="col">' + esc(T.esercizio) + '</th><th scope="col">' + esc(T.serie) + '</th><th scope="col">' + esc(T.max) +
    '</th><th scope="col">' + esc(T.confronto) + '</th><th scope="col">' + esc(T.volume) + '</th></tr></thead>' + corpo +
    '</table></div><p class="muted swleg">' + esc(T.legenda) + '</p></div>';
}

/* ───────────────────── Tutta la scheda: le settimane affiancate (richiesta di Stefano del 29/11) ─────────────────────
   Una riga per esercizio, una colonna per settimana della scheda: cosa è stato fatto in quella settimana (tutte le sedute
   del giorno), con esito, ★ record e 1RM stimato; in fondo la variazione dalla prima all'ultima settimana fatta, con la
   stessa regola del confronto (INV-161). */

/** L'esercizio in una settimana della scheda; null = in quella settimana il giorno non è stato fatto. */
export interface CellaSettimana {
  readonly fatto: string; readonly cls: ClasseEsito; readonly pr: boolean; readonly rir: Rir | null;
  readonly e1rm: number | null; readonly maxR: number | null;
}
export interface RigaScheda {
  readonly id: string; readonly nome: string;
  readonly celle: readonly (CellaSettimana | null)[];
  /** Dalla prima all'ultima settimana con l'esercizio fatto (rif = «S1→S6»); null se non confrontabile. */
  readonly andamento: Confronto | null;
}
export interface ModelloScheda {
  readonly schedaId: number; readonly schedaNome: string; readonly settimane: number;
  /** Prima e ultima seduta; lunedì vero di ogni settimana, null se non (ancora) fatta. */
  readonly dal: DataISO; readonly al: DataISO; readonly lunedi: readonly (DataISO | null)[];
  readonly sedute: number;
  readonly gruppi: readonly { readonly id: string; readonly nome: string; readonly righe: readonly RigaScheda[] }[];
  /** Posizione fra le schede con sedute (0 = la più vecchia). */
  readonly indice: number; readonly totale: number;
}

/** Le schede con almeno una seduta chiusa con serie, in ordine. */
export function schedeConSedute(d: Dominio): number[] {
  return [...new Set(settimaneConSedute(d).map((k) => k.scheda))];
}

function andamentoDi(def: EsercizioDef, perSett: readonly (readonly Sessione[])[]): Confronto | null {
  const migliore = (mie: readonly Sessione[]): { v: number; u: 'assist' | 'e1rm' | 'rip' } | null => {
    let o: { v: number; u: 'assist' | 'e1rm' | 'rip' } | null = null;
    for (const s of mie) {
      const v = valoreProg(s, def), u = unitaDi(s, def);
      if (v === null || u === null) continue;
      if (!o || (u === o.u && v > o.v) || (u === 'e1rm' && o.u === 'rip')) o = { v, u };
    }
    return o;
  };
  const valori = perSett.map(migliore);
  const i0 = valori.findIndex((x) => x !== null);
  let i1 = -1;
  for (let i = valori.length - 1; i >= 0; i--) if (valori[i]) { i1 = i; break; }
  const a = valori[i0], b = valori[i1];
  if (!a || !b || i1 <= i0 || a.u !== b.u) return null;
  const rif = 'S' + String(i0 + 1) + '→S' + String(i1 + 1);
  const dd = b.v - a.v;
  if (Math.abs(dd) < 0.05) return { testo: '=', rif, segno: 'uguale' };
  return { testo: testoDelta(b.u, dd), rif, segno: dd > 0 ? 'su' : 'giu' };
}

/** Tutta la scheda: senza id (o con un id senza sedute) l'ultima con sedute. null senza sedute. */
export function modelloScheda(d: Dominio, ctx: Contesto, schedaId: number | null): ModelloScheda | null {
  const schede = schedeConSedute(d);
  if (!schede.length) return null;
  let indice = schedaId === null ? -1 : schede.indexOf(schedaId);
  if (indice < 0) indice = schede.length - 1;
  const id = schede[indice] as number;
  const chiuse = chiuseConSerie(d).filter((s) => schedaDi(d, s).id === id);
  const sc: SchedaDef = d.cat.schedaPerId(id) ?? schedaDi(d, chiuse[0] as Sessione);
  const gruppi = sc.giorni.map((g) => {
    const perSett = Array.from({ length: sc.settimane }, (_, k) => chiuse.filter((s) => s.giorno === g.id && settDi(d, s) === k + 1));
    const defs: EsercizioDef[] = [...g.esercizi];
    for (const s of chiuse.filter((x) => x.giorno === g.id)) {
      for (const exId of Object.keys(s.esercizi)) {
        const def = d.cat.defById(exId);
        if (def && !defs.some((x) => x.id === exId) && fatteDi(s, exId).length) defs.push(def);
      }
    }
    const righe = defs.map((def): RigaScheda => {
      const celle = perSett.map((mie, k): CellaSettimana | null => {
        if (!mie.length) return null;
        const r = rigaDi(d, ctx, def, k + 1, mie, periodoDi(chiuse.filter((s) => settDi(d, s) === k + 1), piuGiorni(sc.inizio, k * 7)).dal);
        const fatte = r.sedute.filter((v) => v.fatto);
        const peggiore = (['down', 'part', 'skip', 'ok', 'up'] as const).find((c) => fatte.some((v) => v.cls === c));
        return {
          fatto: fatte.map((v) => v.fatto).join(' / '), cls: fatte.length ? (peggiore ?? 'ok') : 'skip',
          pr: r.sedute.some((v) => v.pr), rir: [...r.sedute].reverse().find((v) => v.rir !== null)?.rir ?? null,
          e1rm: r.e1rm, maxR: r.maxR,
        };
      });
      return { id: def.id, nome: exById(d, ctx, def.id)?.nome ?? def.n, celle, andamento: def.tipo === 'rt' ? null : andamentoDi(def, perSett) };
    });
    return { id: g.id, nome: g.nome, righe };
  });
  return { schedaId: id, schedaNome: sc.nome, settimane: sc.settimane, dal: chiuse[0]?.data ?? sc.inizio, al: chiuse.at(-1)?.data ?? sc.fine,
    lunedi: Array.from({ length: sc.settimane }, (_, k) => { const mie = chiuse.filter((s) => settDi(d, s) === k + 1); return mie.length ? periodoDi(mie, sc.inizio).dal : null; }), sedute: chiuse.length, gruppi, indice, totale: schede.length };
}

function cellaScheda(c: CellaSettimana | null): string {
  if (!c) return '<span class="swm">—</span>';
  const [icona, etichetta] = ESITO[c.cls];
  return '<div class="swf ' + c.cls + '"><i class="swi" title="' + esc(etichetta) + '" aria-label="' + esc(etichetta) + '">' + icona + '</i>' +
    '<span class="swv">' + esc(c.fatto || T.saltato) + '</span>' + (c.pr ? '<span class="prbadge">★ PR</span>' : '') +
    (c.rir !== null ? '<span class="rirbadge">RIR ' + (c.rir >= 3 ? '3+' : String(c.rir)) + '</span>' : '') + '</div>' +
    (c.maxR !== null ? '<div class="swm">max ' + String(c.maxR) + ' rip</div>' : '') +
    (c.e1rm !== null ? '<div class="swm">1RM ≈ ' + esc(kg(c.e1rm)) + '</div>' : '');
}

/** La card in modalità «tutta la scheda» (stesse frecce e interruttore della settimana). */
export function schedaHtml(m: ModelloScheda | null): string {
  if (!m) return '<div class="card settimana" data-testid="settimana">' + interruttore('scheda') + '<p class="muted">' + esc(T.vuoto) + '</p></div>';
  const titolo = m.schedaNome + ' · ' + String(m.settimane) + ' settimane';
  const sotto = dataCorta(m.dal) + ' – ' + dataCorta(m.al) + ' · ' + String(m.sedute) +
    (m.sedute === 1 ? ' seduta' : ' sedute');
  const freccia = (a: 'sett-prec' | 'sett-succ', attiva: boolean, etichetta: string, segno: string): string =>
    '<button type="button" class="btn swnavb" data-a="' + a + '" aria-label="' + esc(etichetta) + '"' + (attiva ? '' : ' disabled') + '>' + segno + '</button>';
  const sett = Array.from({ length: m.settimane }, (_, k) => k);
  // l'ultima settimana con almeno una seduta: la vista ci porta lo scorrimento orizzontale
  const ora = Math.max(0, ...m.gruppi.flatMap((g) => g.righe.flatMap((r) => r.celle.flatMap((c, k) => (c ? [k] : [])))));
  const testa = '<thead><tr><th scope="col" class="swfix">' + esc(T.esercizio) + '</th>' +
    sett.map((k) => '<th scope="col"' + (k === ora ? ' class="swora"' : '') + '>S' + String(k + 1) + '<small>' +
      (m.lunedi[k] ? esc(dataCorta(m.lunedi[k])) : '—') + '</small></th>').join('') +
    '<th scope="col">' + esc(T.andamento) + '</th></tr></thead>';
  const corpo = m.gruppi.map((g) => '<tbody class="swg"><tr class="swgiorno"><th colspan="' + String(m.settimane + 2) +
    '" scope="colgroup"><span class="swgn">' + esc(g.nome) + '</span></th></tr>' +
    g.righe.map((r) => '<tr class="swr" data-ex="' + esc(r.id) + '"><th scope="row" class="swfix"><b>' + esc(r.nome) + '</b></th>' +
      r.celle.map((c) => '<td>' + cellaScheda(c) + '</td>').join('') +
      '<td>' + (r.andamento ? cellaConfronto({ confronto: r.andamento } as RigaEsercizio) : '<span class="swm">—</span>') + '</td></tr>').join('') +
    '</tbody>').join('');
  return '<div class="card settimana scheda-intera" data-testid="settimana">' + interruttore('scheda') +
    '<div class="swnav">' + freccia('sett-prec', m.indice > 0, T.schedaPrec, '‹') +
    '<div class="swtit" aria-live="polite"><b>' + esc(titolo) + '</b><span>' + esc(sotto) + '</span></div>' +
    freccia('sett-succ', m.indice < m.totale - 1, T.schedaSucc, '›') + '</div>' +
    '<p class="swscorri" aria-hidden="true">‹ scorri la tabella per tutte le settimane ›</p>' +
    '<div class="swscroll swlargo" tabindex="0" role="region" aria-label="' + esc(T.scorri) + '"><table class="swtab swmat" style="--sw-n:' + String(m.settimane) + '"><caption class="swcap">' + esc(T.titoloScheda + ': ' + titolo) + '</caption>' +
    testa + corpo + '</table></div><p class="muted swleg">' + esc(T.legendaScheda) + '</p></div>';
}

/** Interruttore «Settimana | Tutta la scheda» (aria-pressed). */
export function interruttore(modo: 'settimana' | 'scheda'): string {
  const b = (v: 'settimana' | 'scheda', t: string): string => '<button type="button" class="btn sm swmodo" data-a="sett-modo" data-v="' + v +
    '" aria-pressed="' + String(modo === v) + '">' + esc(t) + '</button>';
  return '<div class="swmodi" role="group" aria-label="' + esc(T.vista) + '">' + b('settimana', T.modoSettimana) + b('scheda', T.modoScheda) + '</div>';
}
