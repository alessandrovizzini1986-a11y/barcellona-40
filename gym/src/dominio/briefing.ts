/* Briefing per un coach AI, anonimo (contratto §3.6, bp-4 §10). Puro e deterministico.
   LISTA BIANCA: prima una proiezione tipizzata con i soli campi ammessi, poi il Markdown generato da lì. Un campo
   nuovo dello Stato resta fuori finché qualcuno non lo aggiunge di proposito qui. Fuori sempre: nome della persona,
   note, resoconti, luoghi e coordinate, id delle sedute, orari, date di calendario, rampa (bp-4 §10.2). */
import type {
  ClasseEsito, Contesto, Dominio, IdRP, InfoProg, Rir, SchedaDef, Sessione, ZonaRP,
} from '../types.ts';
import { aggiungiGiorni, giorniTra, schedaDiSessione, settDi } from '../catalogo/calendario.ts';
import { esitoEs, segnaliFatica, valoreProg } from './esiti.ts';
import { exById } from './esercizi.ts';
import { aderenza, chiuseConSerie, e1rm } from './metriche.ts';
import { infoProg } from './progressioni.ts';
import { targetTxt } from './target.ts';
import { LANDMARK, NOMI_RP, ORDINE_RP, serieDirette, testoZona, zonaRP } from './landmark.ts';
import { serieSettimanali } from './muscoli.ts';

export type Ambito = 'scheda-corrente' | 'ultime-8-settimane' | 'tutto';

export interface EsercizioAnonimo {
  /** id del catalogo (mai testo dell'utente). */
  readonly id: string;
  readonly nome: string;
  /** targetTxt della settimana della seduta. */
  readonly target: string;
  /** compatta(fattoBreve) delle serie fatte. */
  readonly fatto: string;
  readonly esito: ClasseEsito;
  readonly rir: Rir | null;
  readonly ptEx: boolean;
  /** ripetizioni della serie a max (EsitoEs.maxR); null se il target non ne ha */
  readonly maxRip: number | null;
  /** 1RM stimato (Epley) migliore fra le serie fatte, a un decimale, sul carico come è scritto (per lato o per mano);
   *  null per assistiti, corpo libero senza zavorra ed esercizi a tempo */
  readonly e1rm: number | null;
}
export interface RtAnonimo { readonly nome: string; readonly target: number; readonly reps: number; readonly sec: number }
export interface SedutaAnonima {
  /** progressivo 1..N nell'ambito scelto */
  readonly n: number;
  readonly scheda: number;
  readonly settimana: number;
  /** id del giorno della scheda ('A', 'B'); '?' se la seduta ne porta uno che la scheda non ha */
  readonly giorno: string;
  /** 1 = giorno d'inizio della scheda: nessuna data di calendario */
  readonly giornoDellaScheda: number;
  /** fine − inizio in minuti; niente orari */
  readonly durataMin: number | null;
  readonly pt: boolean;
  readonly aderenzaPct: number | null;
  readonly esercizi: readonly EsercizioAnonimo[];
  readonly rt: readonly RtAnonimo[];
}
export interface RegolaAnonima {
  readonly nome: string;
  /** testo del trainer, verbatim */
  readonly regola: string;
  /** C-17: testo semplice ricavato da infoProg */
  readonly stato: string;
  /** targetTxt della settimana del Contesto */
  readonly target: string;
}
export interface AndamentoAnonimo {
  readonly nome: string;
  readonly unita: '1RM' | 'assist.' | 'rip' | 'sec';
  readonly doppio: '' | 'lato' | 'mano';
  readonly primo: number;
  readonly ultimo: number;
  readonly record: number | null;
}
export interface VolumeAnonimo {
  readonly muscolo: string;
  readonly dirette: number;
  readonly indirette: number;
  readonly zona: ZonaRP | null;
  readonly lm: string;
  readonly verificato: boolean;
}
export interface ProiezioneAnonima {
  readonly ambito: Ambito;
  readonly scheda: {
    readonly id: number; readonly nome: string; readonly obiettivo: string; readonly settimane: number;
    readonly sedute: number; readonly settimanaCorrente: number;
    /** Contesto.fuori: 'dopo' = periodo concluso, 'prima' = non ancora iniziata (INV-032); niente date */
    readonly fuori: 'prima' | 'dopo' | '';
  };
  readonly regole: readonly RegolaAnonima[];
  readonly sedute: readonly SedutaAnonima[];
  readonly andamento: readonly AndamentoAnonimo[];
  /** segnaliFatica in testo semplice, solo sulle sedute della scheda del Contesto */
  readonly segnali: readonly string[];
  readonly volume: readonly VolumeAnonimo[];
}

/** Sedute in dettaglio nel Markdown (le altre solo nella tabella riassuntiva). */
const MAX_DETTAGLIO = 40;

/** Testo semplice di infoProg (le stesse parole di statoProgTxt, r.1539–1545, senza HTML). */
function testoInfo(i: InfoProg | null): string {
  if (!i) return '';
  if (i.tipo === 'base') return `Settimana ${i.settimana}: si parte dal carico base.`;
  return `Settimana ${i.w}: max ${i.max} rip a ${i.kgTxt} kg → ${i.su ?? 'target invariato'}.`;
}

function seduteAmbito(d: Dominio, ctx: Contesto, ambito: Ambito): Sessione[] {
  const tutte = chiuseConSerie(d);
  if (ambito === 'tutto') return tutte;
  if (ambito === 'scheda-corrente') return tutte.filter((s) => schedaDiSessione(s, d.cat) === ctx.scheda.id);
  const dal = aggiungiGiorni(ctx.oggi, -55);                       // 8 settimane, oggi compreso
  return tutte.filter((s) => s.data >= dal && s.data <= ctx.oggi);
}

function sedutaAnonima(d: Dominio, ctx: Contesto, s: Sessione, n: number): SedutaAnonima {
  const sc = d.cat.schedaPerId(schedaDiSessione(s, d.cat)) ?? ctx.scheda;
  const w = settDi(s, d.cat);
  const giorno = d.schedaSettimana(w, sc).giorni.find((g) => g.id === s.giorno);
  const ordine = giorno ? giorno.esercizi.map((e) => e.id) : [];
  for (const id of Object.keys(s.esercizi)) if (!ordine.includes(id)) ordine.push(id);
  const esercizi: EsercizioAnonimo[] = [];
  for (const id of ordine) {
    const def = d.cat.defById(id);
    const es = def ? esitoEs(d, ctx, s, id) : null;     // null per RT; un esercizio del giorno non toccato è «saltato»
    if (!def || !es) continue;
    const r = s.rir?.[id];
    const stime = def.tipo !== 'carico' ? []          // a tempo: reps sono secondi, niente Epley
      : (s.esercizi[id] ?? []).flatMap((x) => { const v = x.fatta ? e1rm(x.kg, x.reps) : null; return v === null ? [] : [v]; });
    esercizi.push({
      id, nome: def.n, target: targetTxt(d.appiattisci(def, w)), fatto: es.txt, esito: es.cls,
      rir: r === 0 || r === 1 || r === 2 || r === 3 ? r : null, ptEx: s.ptEx?.[id] === true,
      maxRip: es.maxR, e1rm: stime.length ? Math.round(Math.max(...stime) * 10) / 10 : null,
    });
  }
  const rt: RtAnonimo[] = [];
  for (const [id, dato] of Object.entries(s.rt ?? {})) {
    const def = d.cat.defById(id);
    if (def?.tipo === 'rt' && dato?.sec) rt.push({ nome: def.n, target: d.targetRT(w, def), reps: dato.reps ?? 0, sec: dato.sec });
  }
  return {
    n, scheda: sc.id, settimana: w, giorno: giorno ? giorno.id : '?',
    giornoDellaScheda: giorniTra(sc.inizio, s.data) + 1,
    durataMin: s.inizio && s.fine ? Math.max(1, Math.round((s.fine - s.inizio) / 60000)) : null,
    pt: s.pt === true, aderenzaPct: aderenza(d, s).pct, esercizi, rt,
  };
}

/** Le schede delle sedute, nell'ordine del catalogo. */
const schedeDi = (d: Dominio, sedute: readonly Sessione[]): SchedaDef[] => {
  const ids = new Set(sedute.map((s) => schedaDiSessione(s, d.cat)));
  return d.cat.schede.filter((sc) => ids.has(sc.id));
};

/** Come i «progressi» dello Storico della 1.0 (r.3057–3067): dal primo all'ultimo valore, almeno due sedute. */
function andamento(d: Dominio, sedute: readonly Sessione[]): AndamentoAnonimo[] {
  const out: AndamentoAnonimo[] = [];
  for (const sc of schedeDi(d, sedute)) {
    for (const def of sc.giorni.flatMap((g) => g.esercizi)) {
      if (def.tipo === 'rt') continue;
      const v = sedute.flatMap((p) => { const x = valoreProg(p, def); return x !== null && isFinite(x) ? [x] : []; });
      const primo = v[0], ultimo = v[v.length - 1];
      if (v.length < 2 || primo === undefined || ultimo === undefined) continue;
      // la 1.0 chiamava «ripetizioni» anche i secondi del plank: qui gli esercizi a tempo hanno i secondi
      const unita = def.tipo === 'tempo' ? 'sec' : def.assist ? 'assist.'
        : sedute.some((p) => (p.esercizi[def.id] ?? []).some((x) => x.fatta && x.kg !== null && x.kg > 0)) ? '1RM' : 'rip';
      const record = def.tipo === 'tempo' ? null : d.record().recordCarico(def.id);
      out.push({ nome: def.n, unita, doppio: def.doppio ?? '', primo, ultimo, record });
    }
  }
  return out;
}

const intervallo = (x: readonly [number, number]): string => `${x[0]}–${x[1]}`;

/** bp-4 §10.1: la proiezione anonima. Solo sedute chiuse con serie; regole della scheda del Contesto. */
export function proietta(d: Dominio, ctx: Contesto, ambito: Ambito): ProiezioneAnonima {
  const sedute = seduteAmbito(d, ctx, ambito);
  const regole: RegolaAnonima[] = [];
  for (const def of ctx.scheda.giorni.flatMap((g) => g.esercizi)) {
    if (!def.regola) continue;
    const ex = exById(d, ctx, def.id);
    regole.push({ nome: def.n, regola: def.regola, stato: testoInfo(infoProg(d, ctx, def.id)), target: ex ? targetTxt(ex) : '' });
  }
  // segnali sulle sole sedute della scheda del Contesto, come la 1.0 li calcola sulle «mie» di una scheda (r.3012,
  // r.3046): con due schede nell'ambito, «Ultime 2 sedute…» di una scheda chiusa sarebbe un'osservazione falsa
  const mie = sedute.filter((s) => schedaDiSessione(s, d.cat) === ctx.scheda.id);
  const segnali = segnaliFatica(d, ctx, ctx.scheda, mie).map((x) => (x.nome !== null ? x.nome + x.testo : x.testo));
  // volume: i 7 giorni fino all'ultima seduta considerata (con «oggi» uno storico vecchio darebbe tutto zero). Contano
  // tutte le sedute di quei giorni, anche di un'altra scheda: il carico della settimana è uno solo e i landmark RP
  // vanno confrontati con quello. Il titolo della sezione lo dichiara.
  const rif = sedute[sedute.length - 1]?.data ?? ctx.oggi;
  const dirette = serieDirette(serieSettimanali(d, rif, '7g', null));
  const volume = ORDINE_RP.map((rp: IdRP): VolumeAnonimo => {
    const lm = LANDMARK[rp], x = dirette[rp];
    return {
      muscolo: NOMI_RP[rp], dirette: x.serie, indirette: x.indirette, zona: x.serie > 0 ? zonaRP(x.serie, lm) : null,
      lm: `MEV ${intervallo(lm.mev)} · MAV ${intervallo(lm.mav)} · MRV ${intervallo(lm.mrv)}`, verificato: lm.verificato,
    };
  });
  const sc = ctx.scheda;
  return {
    ambito,
    scheda: {
      id: sc.id, nome: sc.nome, obiettivo: sc.obiettivo, settimane: sc.settimane, sedute: sc.sedute,
      settimanaCorrente: ctx.settimana, fuori: ctx.fuori,
    },
    regole, sedute: sedute.map((s, i) => sedutaAnonima(d, ctx, s, i + 1)), andamento: andamento(d, sedute), segnali, volume,
  };
}

/* ───────────── Markdown ───────────── */

/** Numeri nuovi della 2.0: virgola, al più un decimale (§5.2). */
const num = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',').replace('-', '−');
/** Testo dentro una cella di tabella: niente `|` né a capo. */
const cella = (t: string): string => t.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const riga = (celle: readonly string[]): string => '| ' + celle.map(cella).join(' | ') + ' |';
const testata = (celle: readonly string[]): string[] => [riga(celle), '|' + celle.map(() => '---|').join('')];

const ESITO: Readonly<Record<ClasseEsito, string>> = { ok: '✓', up: '▲', down: '▼', part: '◐', skip: '—' };
const AMBITO: Readonly<Record<Ambito, string>> = {
  'scheda-corrente': 'scheda corrente', 'ultime-8-settimane': 'ultime 8 settimane', tutto: 'tutto lo storico',
};
const MISURA: Readonly<Record<AndamentoAnonimo['unita'], string>> = {
  '1RM': '1RM stimato', 'assist.': 'assistenza (meno è meglio)', rip: 'ripetizioni', sec: 'secondi',
};
/** Durata senza orari: «7′59″» (mai «m:ss», che sembrerebbe un'ora). */
const minSec = (sec: number): string => `${Math.floor(sec / 60)}′${String(sec % 60).padStart(2, '0')}″`;
const rir = (r: Rir | null): string => (r === null ? '' : r >= 3 ? '3+' : String(r));

/** Righe della tabella di dettaglio di una seduta (il numero rimanda alla tabella riassuntiva). */
function dettaglio(s: SedutaAnonima): string[] {
  const n = String(s.n);
  const out = s.esercizi.map((e) => riga([n, e.nome, e.target, e.fatto || '—', ESITO[e.esito] + (e.ptEx ? ' PT' : ''),
    rir(e.rir), e.maxRip === null ? '' : String(e.maxRip), e.e1rm === null ? '' : num(e.e1rm)]));
  for (const r of s.rt) {
    out.push(riga([n, r.nome, `${r.target} rip totali a tempo`, `${r.reps} rip in ${minSec(r.sec)}`, r.reps >= r.target ? '✓' : '▼', '', '', '']));
  }
  return out;
}

/** Dove sta la scheda nel suo periodo (INV-032: «Periodo concluso: resta visibile la settimana 6», r.2003–2005). */
function periodo(sc: ProiezioneAnonima['scheda']): string {
  if (sc.fuori === 'dopo') return `periodo concluso (resta la settimana ${sc.settimanaCorrente} di ${sc.settimane})`;
  if (sc.fuori === 'prima') return `non ancora iniziata (per ora la settimana ${sc.settimanaCorrente} di ${sc.settimane})`;
  return `settimana ${sc.settimanaCorrente} di ${sc.settimane}`;
}

/** bp-4 §10.3: Markdown deterministico dalla sola proiezione. */
export function creaBriefing(p: ProiezioneAnonima): string {
  const sc = p.scheda;
  const ad = p.sedute.flatMap((s) => (s.aderenzaPct === null ? [] : [s.aderenzaPct]));
  const media = ad.length ? `${Math.round(ad.reduce((t, x) => t + x, 0) / ad.length)} %` : '—';
  const out: string[] = [
    '# Briefing allenamento · IronHorse',
    '',
    '> Riepilogo **anonimo** generato dall\'app. Il programma è scritto da un personal trainer: le «Regole del trainer» sono',
    '> vincoli. Non proporre modifiche ai carichi della settimana in corso; segnala osservazioni e domande da portare al trainer.',
    '> Unità: kg; «10+10» = 10 kg per lato o per mano; carichi negativi = assistenza della macchina (meno assistenza = più',
    '> difficile). RIR = ripetizioni lasciate nell\'ultima serie (0 = cedimento).',
    '',
    '## Contesto',
    `- ${sc.nome} · obiettivo: ${sc.obiettivo} · ${periodo(sc)} · ${sc.sedute} sedute a settimana`,
    `- Sedute considerate: ${p.sedute.length} (ambito: ${AMBITO[p.ambito]}) · aderenza media ${media}`,
    '',
    '## Regole del trainer',
  ];
  if (!p.regole.length) out.push('- Nessuna regola di progressione in questa scheda.');
  for (const r of p.regole) {
    out.push(`- **${r.nome}** — «${r.regola}»` + (r.stato ? ` · Stato: ${r.stato}` : '')
      + (r.target ? ` · Target settimana ${sc.settimanaCorrente}: ${r.target}` : ''));
  }

  out.push('', '## Sedute');
  if (!p.sedute.length) out.push('Nessuna seduta chiusa nell\'ambito scelto.');
  else {
    out.push(...testata(['#', 'Scheda', 'Sett.', 'Giorno', 'Giorno scheda', 'Durata', 'Aderenza', 'PT']));
    for (const s of p.sedute) {
      out.push(riga([String(s.n), String(s.scheda), String(s.settimana), s.giorno, String(s.giornoDellaScheda),
        s.durataMin === null ? '—' : `${s.durataMin}′`, s.aderenzaPct === null ? '—' : `${s.aderenzaPct} %`, s.pt ? 'sì' : 'no']));
    }
    const piu = p.sedute.length > MAX_DETTAGLIO ? ` (le ultime ${MAX_DETTAGLIO})` : '';
    out.push('', `### Dettaglio delle sedute${piu}`,
      'Esito: ✓ a target · ▲ sopra · ▼ sotto · ◐ incompleto · — saltato; PT = seguito dal trainer. Max = ripetizioni della'
      + ' serie a max; 1RM = stimato (Epley) sul carico come è scritto, quindi per lato o per mano se il carico è «10+10».',
      ...testata(['#', 'Esercizio', 'Target', 'Fatto', 'Esito', 'RIR', 'Max', '1RM']));
    for (const s of p.sedute.slice(-MAX_DETTAGLIO)) out.push(...dettaglio(s));
  }

  out.push('', '## Andamento');
  if (!p.andamento.length) out.push('Servono almeno due sedute con lo stesso esercizio.');
  else {
    out.push(...testata(['Esercizio', 'Misura', 'Primo', 'Ultimo', 'Record carico']));
    for (const a of p.andamento) {
      const misura = MISURA[a.unita] + (a.unita === '1RM' && a.doppio ? ` per ${a.doppio}` : '');
      const rec = a.record === null ? '—' : a.doppio && a.record > 0 ? `${num(a.record)}+${num(a.record)}` : num(a.record);
      out.push(riga([a.nome, misura, num(a.primo), num(a.ultimo), rec]));
    }
  }

  out.push('', `## Segnali sulla Scheda ${sc.id} (solo osservazioni, nessuna modifica automatica)`);
  if (!p.segnali.length) out.push('- Nessun segnale.');
  for (const x of p.segnali) out.push('- ' + x);

  out.push('', '## Volume settimanale per muscolo (serie dirette, 7 giorni fino all\'ultima seduta, anche fuori ambito)',
    'Contano tutte le sedute di quei 7 giorni, di qualunque scheda: il volume della settimana non segue l\'ambito.',
    ...testata(['Muscolo', 'Serie', 'Riferimento RP per intermedi (indicativo)']));
  for (const v of p.volume) {
    const serie = num(v.dirette) + (v.indirette > 0 ? ` (+${num(v.indirette)} indirette, non contate da RP)` : '');
    const zona = v.zona === null ? '' : ` → ${testoZona(v.zona)}`;
    out.push(riga([v.muscolo, serie, v.lm + zona + (v.verificato ? '' : ' (da verificare)')]));
  }
  out.push('', 'Valori di Renaissance Periodization per intermedi; per chi inizia il minimo efficace è più basso. Contano'
    + ' solo le serie dirette. La scheda la decide il trainer.',
  '', '_Non inclusi per scelta: nome, note personali, resoconti, luoghi e posizione, date e orari._', '');
  return out.join('\n');
}

/** 'briefing-ironhorse-scheda2-sett6.md': senza data (bp-4 §10.4). */
export function nomeFileBriefing(ctx: Contesto): string {
  return `briefing-ironhorse-scheda${ctx.scheda.id}-sett${ctx.settimana}.md`;
}
