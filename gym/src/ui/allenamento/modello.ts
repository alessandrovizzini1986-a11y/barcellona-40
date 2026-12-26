/* Modello della vista Allenamento (contratto §3.10, inventario §8, bp-3 §5–§6, bp-4 §7.5/§9.1): puro, testabile in
   node. Tutto ciò che la vista mostra si calcola qui da dominio, stato e StatoUi. La seduta si CERCA
   (trovaSessioneAperta), non si crea mai: aprire l'app, cambiare giorno o aprire la modalità trainer non scrive nulla
   (C-30, INV-015). Il modello non tocca StatoUi: la vista azzera aperti/chiusi e le rampe manuali dopo il disegno
   (cambioAttivo). */
import type {
  Contesto, EpochMs, EsercizioPiatto, GiornoPiatto, NomeProtocollo, ProgressoScheda, Rir, Servizi, Sessione,
} from '../../types.ts';
import { trovaSessioneAperta } from '../../persistenza/bonifica.ts';
import { giornoCorrente } from '../../dominio/esercizi.ts';
import { esercizioAttivo, esercizioFinito, giornoSuggerito, partnerDi, saltato, serieFatte, stimaMinuti, ultimaVoltaGiorno } from '../../dominio/giorno.ts';
import { GRUPPI, gruppoDi, progressoScheda, statSessione } from '../../dominio/metriche.ts';
import { valoreMostrato } from '../../dominio/prossima.ts';
import { infoProg } from '../../dominio/progressioni.ts';
import { confrontaPrec, precedenteSerie, ultimaSerie } from '../../dominio/record.ts';
import { compatta, fattoBreve, kgCorto, suggerimento, targetTxt } from '../../dominio/target.ts';
import { generaRampa, lavoroDiRiferimento, rampaConsigliata } from '../../dominio/rampa.ts';
import { valutaLive } from '../../dominio/live-pr.ts';
import { secondiRT } from '../../dominio/rt.ts';
import { testoProgHtml, virgole } from '../formato.ts';
import { testo } from '../testi.ts';
import { ritmo } from './percorso.ts';
import type { ModelloRiga } from './riga-serie.ts';

export type ServiziModello = Pick<Servizi, 'dominio' | 'archivio' | 'ui' | 'contesto' | 'adesso' | 'modo'>;

/** Giorno mostrato e la sua seduta aperta (se c'è): la stessa scelta per vista, azioni e timer. */
export interface Corrente {
  readonly ctx: Contesto;
  readonly giorno: GiornoPiatto | null;
  readonly sessione: Sessione | null;
  readonly adesso: EpochMs;
}

/** INV-060 + INV-063 senza fantasmi: il giorno di ui.giorno (o il primo) e la sua seduta aperta, senza crearla. */
export function corrente(s: Pick<Servizi, 'contesto' | 'archivio' | 'ui' | 'adesso'>): Corrente {
  const ctx = s.contesto(), adesso = s.adesso();
  const giorno = giornoCorrente(ctx, s.ui.giorno);
  const sessione = giorno ? trovaSessioneAperta(s.archivio.stato, giorno.id, ctx.scheda.id, adesso) : null;
  return { ctx, giorno, sessione, adesso };
}

export interface ModelloChip { readonly id: string; readonly nome: string; readonly on: boolean; readonly sugg: boolean }
export interface ModelloHero {
  readonly giorno: string; readonly nome: string; readonly pct: number; readonly fatte: number; readonly tot: number;
  readonly vol: number; readonly minuti: number; readonly inizio: EpochMs | null; readonly luogo: string;
  readonly schedaNome: string; readonly prog: ProgressoScheda; readonly pt: boolean;
}
export interface RigaProssimo {
  readonly id: string; readonly nome: string; readonly ss: boolean;
  readonly txt: string; readonly su: boolean; readonly delta: string; readonly serieTxt: string;
}
export interface ModelloProssimo {
  readonly giorno: string; readonly nome: string; readonly esercizi: number; readonly serie: number;
  readonly minuti: number; readonly quando: string; readonly righe: readonly RigaProssimo[];
}
export interface PassoMostrato { readonly kg: number; readonly rip: number; readonly fatta: boolean }
export interface ModelloRampa {
  readonly exId: string; readonly nome: string; readonly passi: readonly PassoMostrato[]; readonly aperta: boolean;
  readonly lavoro: number; readonly protocollo: NomeProtocollo;
}
export interface ModelloRT {
  readonly target: number; readonly sec: number; readonly corre: boolean; readonly reps: number | null;
  /** Secondi registrati a cronometro fermo (riga «N RT in M' S"»), null se nulla da riepilogare. */
  readonly registrati: number | null;
  readonly limite: number; readonly passo: number;
}
export interface ModelloCard {
  readonly ex: EsercizioPiatto;
  readonly aperto: boolean; readonly attivo: boolean; readonly finito: boolean; readonly fatte: number;
  /** Badge «RECORD»: una serie fatta oltre il record di carico (INV-076, INV-111). */
  readonly record: boolean;
  readonly pt: boolean; readonly gruppo: string;
  /** Sommario della card chiusa: «✓ 3× 20×8» o il target (INV-076). */
  readonly sommario: string;
  /** Dichiarato saltato in questa seduta (11/12): card attenuata, «⏭ Saltato», la voce lo passa. */
  readonly saltato: boolean;
  readonly righe: readonly ModelloRiga[];
  /** Bottone del plank (INV-126): la prossima serie non fatta e i suoi secondi; null se finito o non a tempo. */
  readonly plank: { readonly idx: number; readonly sec: number } | null;
  /** Serie alternate sinistro/destro (side plank, `lati` nel catalogo): righe SX/DX, «3 per lato». */
  readonly lati?: true;
  /** HTML di statoProgTxt (r.1539–1545, C-17) da accodare alla regola. */
  readonly progHtml: string;
  readonly target: string;
  /** Settimana del Contesto, per «Target settimana N». */
  readonly settimana: number;
  /** D-1 di bp-4: della riga «Ultima volta» restano record di carico e max di ripetizioni. */
  readonly ultima: { readonly record: string | null; readonly max: number | null } | null;
  /** INV-110: solo a esercizio finito e non a tempo. */
  readonly rir: { readonly v: Rir | null } | null;
  readonly rampa: ModelloRampa | null;
  readonly rt: ModelloRT | null;
}
export interface ModelloWarm {
  readonly voci: readonly { readonly n: string; readonly min: number; readonly d: string; readonly ok: boolean }[];
  readonly fatti: number; readonly minuti: number; readonly completo: boolean;
  /** INV-104: tutte spuntate e non riaperta → riga «✓ Riscaldamento fatto». */
  readonly ridotto: boolean;
}
export interface ModelloStretch { readonly min: number; readonly d: string; readonly ok: boolean }
export interface ModelloAllenamento {
  /** C-05: «{scheda} · settimana {n} · seduta in corso» quando il Contesto è tenuto dalla seduta. */
  readonly testata: string | null;
  readonly giorno: GiornoPiatto | null;
  readonly sessione: Sessione | null;
  readonly settimana: number;
  readonly chip: readonly ModelloChip[];
  readonly prossimo: ModelloProssimo | null;
  readonly hero: ModelloHero | null;
  readonly card: readonly ModelloCard[];
  readonly attivo: string | null;
  /** L'esercizio attivo è cambiato rispetto al disegno precedente (r.2276): scelte manuali da azzerare, scorrimento. */
  readonly cambioAttivo: boolean;
  readonly warm: ModelloWarm | null;
  readonly stretch: ModelloStretch | null;
  readonly note: string;
}

/** Rampe aperte o chiuse a mano, per esercizio: stato della sola UI che StatoUi (§2, congelato) non prevede. Vive
 *  accanto a StatoUi (una mappa per oggetto ui), così lista e modalità trainer vedono la stessa scelta; mai salvato.
 *  Si azzera dove si azzerano aperti e chiusi (cambiaGiorno, cambio dell'esercizio attivo in dopo() di vista.ts):
 *  la scelta vale finché l'attivo non cambia, come la fisarmonica di INV-074. */
const RAMPE = new WeakMap<object, Map<string, boolean>>();
export function rampeManuali(ui: object): Map<string, boolean> {
  let m = RAMPE.get(ui);
  if (!m) RAMPE.set(ui, (m = new Map<string, boolean>()));
  return m;
}

/** INV-126: la serie del plank da avviare (la prima non fatta) e i suoi secondi (target, default 30); null se finito. */
export function prossimoPlank(ex: EsercizioPiatto, ses: Sessione | null): { idx: number; sec: number } | null {
  if (ex.tipo !== 'tempo') return null;
  const arr = ses?.esercizi[ex.id] ?? [];
  const k = arr.findIndex((x) => !x.fatta);
  const idx = k >= 0 ? k : arr.length < ex.serie ? arr.length : -1;
  if (idx < 0) return null;
  const t = ex.target[idx];
  return { idx, sec: (t && !('rt' in t) ? t.rip : null) || 30 };
}

function modelloRiga(s: ServiziModello, ex: EsercizioPiatto, i: number, ses: Sessione | null, next: boolean,
  record: number | null, lati = false): ModelloRiga {
  const d = s.dominio;
  const serie = ses?.esercizi[ex.id]?.[i];
  const tg = ex.target[i];
  const ultima = ultimaSerie(d, ex.id, i);
  const kg = valoreMostrato(serie, tg, ultima, 'kg'), reps = valoreMostrato(serie, tg, ultima, 'reps');
  const max = !!tg && !('rt' in tg) && tg.max;
  const fatta = !!serie?.fatta;
  const prec = precedenteSerie(d, ex.id, i);
  const kgMostrato = ex.corpo || ex.tipo === 'tempo' ? null : kg.valore;
  // Live PR solo sul valore SCRITTO (bp-4 §9.3): un valore proposto non è un record
  const scrittoKg = kg.origine === 'scritto' && !ex.corpo ? kg.valore : null;
  const scrittoReps = reps.origine === 'scritto' ? reps.valore : null;
  const live = !fatta && ex.tipo === 'carico' && (scrittoKg !== null || scrittoReps !== null)
    ? valutaLive(d, ex, i, scrittoKg, scrittoReps) : null;
  const c = s.ui.cassetto;
  return {
    ex, i, kg, reps, fatta, max, next, sola: s.modo === 'trainer',
    pr: record !== null && !!serie && serie.fatta && serie.kg !== null && serie.kg > record,
    ultimaReps: ultima?.reps ?? null,
    prec: prec ? confrontaPrec(ex, prec, kgMostrato, reps.valore, max) : null,
    precSerie: prec,
    live,
    inModifica: !!c && c.exId === ex.id && c.i === i,
    ...(lati ? { lato: i % 2 === 0 ? 'sx' as const : 'dx' as const } : {}),
  };
}

/** bp-4 §7.3–7.5: la rampa proposta per la 1ª serie di lavoro; null se non serve (non-applicabile, troppo leggero:
 *  niente card vuote). I passi già spuntati restano come sono stati fatti, gli altri seguono il carico attuale. */
export function modelloRampa(s: ServiziModello, g: GiornoPiatto, ex: EsercizioPiatto, ses: Sessione | null,
  aperta?: boolean): ModelloRampa | null {
  if (ex.tipo !== 'carico') return null;
  const rif = lavoroDiRiferimento(ex, ses, ultimaSerie(s.dominio, ex.id, 0));
  const r = generaRampa(ex, rif.kg, rif.rip, undefined, rif.base);
  if (!r.passi.length || r.protocollo === null) return null;
  const fatti = ses?.rampa?.[ex.id] ?? [];
  const passi: PassoMostrato[] = r.passi.map((p, k) => {
    const f = fatti[k];
    return f?.fatta ? { kg: f.kg, rip: f.rip, fatta: true } : { kg: p.kg, rip: p.rip, fatta: false };
  });
  for (let k = passi.length; k < fatti.length; k++) {
    const f = fatti[k];
    if (f?.fatta) passi.push({ kg: f.kg, rip: f.rip, fatta: true });
  }
  return { exId: ex.id, nome: ex.nome, passi, aperta: aperta ?? rampaConsigliata(g, ex, r, ses), lavoro: r.lavoro, protocollo: r.protocollo };
}

/** Il passo di avvicinamento da fare prima della prima serie di `exId`: la rampa dell'elenco (consigliata, o aperta e
 *  chiusa a mano: la stessa scelta) se è aperta e ha ancora un passo non fatto; null altrimenti. Una sola definizione:
 *  la leggono la guida e, dalla Scheda 3, voce, Focus Bar e timer nativo (per-timer.ts). */
export function passoRampa(s: ServiziModello, g: GiornoPiatto, exId: string, ses: Sessione | null): { k: number; n: number; kg: number; rip: number } | null {
  const ex = g.esercizi.find((e) => e.id === exId);
  const r = ex ? modelloRampa(s, g, ex, ses, rampeManuali(s.ui).get(ex.id)) : null;
  const k = r?.aperta ? r.passi.findIndex((x) => !x.fatta) : -1, passo = r?.passi[k];
  return r && passo ? { k, n: r.passi.length, kg: passo.kg, rip: passo.rip } : null;
}

function modelloRT(s: ServiziModello, ex: EsercizioPiatto, ses: Sessione | null, adesso: EpochMs): ModelloRT {
  const def = s.dominio.cat.defById(ex.id);
  const dato = ses?.rt?.[ex.id];
  const t0 = ex.target[0];
  const corre = !!dato?.start;
  return {
    target: t0 && 'rt' in t0 ? t0.rt : 0,
    sec: secondiRT(dato, adesso), corre, reps: dato?.reps ?? null,
    registrati: !corre && dato?.sec ? dato.sec : null,
    limite: def?.tipo === 'rt' ? def.rtLimite : 0, passo: def?.tipo === 'rt' ? def.rtStep : 0,
  };
}

/** La card di un esercizio (lista e modalità trainer). `aperto` decide se ci sono le righe (§4.6). */
export function modelloCard(s: ServiziModello, c: Corrente, g: GiornoPiatto, ex: EsercizioPiatto,
  o: { attivo: string | null; aperto: boolean; rampa?: boolean }): ModelloCard {
  const d = s.dominio, ses = c.sessione;
  const arr = ses?.esercizi[ex.id] ?? [];
  const fatte = serieFatte(ses, ex.id), finito = esercizioFinito(ex, ses);
  const record = ex.tipo === 'tempo' ? null : d.record().recordCarico(ex.id, ses?.id);
  const nextIdx = arr.findIndex((x) => !x.fatta);
  const n = Math.max(ex.serie, arr.length);
  const righe: ModelloRiga[] = [];
  // side plank: serie alternate sinistro/destro (richiesta del 04/12: «3 per un lato e 3 per l'altro»)
  const lati = d.cat.defById(ex.id)?.lati === true;
  if (o.aperto && ex.tipo !== 'rt') {
    for (let i = 0; i < n; i++) {
      const next = ex.id === o.attivo && (nextIdx === -1 ? i === arr.length : i === nextIdx);
      righe.push(modelloRiga(s, ex, i, ses, next, record, lati));
    }
  }
  const plank = prossimoPlank(ex, ses);
  const salta = saltato(ses, ex.id) && !finito;
  // «6 × 20"» con i lati è «3 × 20" per lato»
  const tgt = lati ? targetTxt(ex).replace(/^(\d+) × (.*)$/, (_, n: string, r: string) => String(Number(n) / 2) + ' × ' + r + ' per lato') : virgole(targetTxt(ex));
  const haUltima = ultimaSerie(d, ex.id, 0) !== null;
  const rr = ex.target.some((t) => !('rt' in t) && t.max) ? d.record().recordRip(ex.id, ses?.id) : null;
  const ultima = haUltima && (record !== null || rr !== null)
    ? { record: record !== null ? virgole(kgCorto(record, ex)) : null, max: rr } : null;
  return {
    ex, aperto: o.aperto, attivo: ex.id === o.attivo, finito, fatte,
    record: record !== null && arr.some((x) => x.fatta && x.kg !== null && x.kg > record),
    pt: !!ses?.ptEx?.[ex.id],
    gruppo: GRUPPI[gruppoDi(ex)].nome,
    sommario: finito ? '✓ ' + virgole(compatta(arr.filter((x) => x.fatta).map((x) => fattoBreve(x, ex)))) : salta ? '⏭ Saltato' : tgt,
    saltato: salta,
    righe, plank,
    progHtml: ex.regola ? virgole(testoProgHtml(infoProg(d, c.ctx, ex.id))) : '',
    target: tgt,
    ...(lati ? { lati: true as const } : {}),
    settimana: c.ctx.settimana,
    ultima,
    rir: finito && ex.tipo === 'carico' ? { v: ses?.rir?.[ex.id] ?? null } : null,
    rampa: o.aperto ? modelloRampa(s, g, ex, ses, o.rampa) : null,
    rt: ex.tipo === 'rt' ? modelloRT(s, ex, ses, c.adesso) : null,
  };
}

/** Gli esercizi aperti: l'attivo e il suo partner di superset, più le scelte manuali (INV-074). */
export function aperti(s: Pick<Servizi, 'ui'>, g: GiornoPiatto, attivo: string | null): (id: string) => boolean {
  const pulito = attivo !== s.ui.attivoPrima;
  const attivi = new Set<string>();
  const a = g.esercizi.find((e) => e.id === attivo);
  if (a) {
    attivi.add(a.id);
    const p = partnerDi(g, a);
    if (p) attivi.add(p.id);
  }
  return (id) => (!pulito && s.ui.aperti.has(id)) || (attivi.has(id) && (pulito || !s.ui.chiusi.has(id)));
}

export function costruisciModelloAllenamento(s: ServiziModello): ModelloAllenamento {
  const c = corrente(s);
  const { ctx, giorno: g, sessione: ses, adesso } = c;
  const d = s.dominio;
  const testata = ctx.daSeduta !== null ? testo('contesto.daSeduta', { scheda: ctx.scheda.nome, n: ctx.settimana }) : null;
  const sugg = giornoSuggerito(d, ctx);
  const chip = ctx.schedaSettimana.giorni.map((x) => ({ id: x.id, nome: x.nome, on: x.id === g?.id, sugg: x.id === sugg }));
  const vuoto = { testata, giorno: g, sessione: ses, settimana: ctx.settimana, chip, prossimo: null, hero: null, card: [],
    attivo: null, cambioAttivo: s.ui.attivoPrima !== null, warm: null, stretch: null, note: ses?.note ?? '' };
  if (!g) return vuoto;

  const st = ses ? statSessione(ses) : { serie: 0, vol: 0 };
  const tot = g.esercizi.reduce((n, e) => n + e.serie, 0) || 1;
  const hero: ModelloHero = {
    giorno: g.id, nome: g.nome, pct: Math.min(1, st.serie / tot), fatte: st.serie, tot, vol: st.vol,
    minuti: ses?.inizio ? Math.max(0, Math.round((adesso - ses.inizio) / 60000)) : 0,
    inizio: ses?.inizio ?? null, luogo: ses?.luogoNome ?? s.ui.luogoAttuale?.nome ?? '',
    schedaNome: ctx.scheda.nome, prog: progressoScheda(d, ctx), pt: !!ses?.pt,
  };

  // INV-070: solo con esercizi e seduta non iniziata
  const prossimo: ModelloProssimo | null = g.esercizi.length && !ses?.inizio ? {
    giorno: g.id, nome: g.nome, esercizi: g.esercizi.length, serie: g.esercizi.reduce((n, e) => n + e.serie, 0),
    // 22/12: la stima della 1.0 corretta col ritmo vero, la stessa dell'arrivo del «Percorso di oggi»
    minuti: Math.round(stimaMinuti(g) * ritmo(d, g.id, ctx.scheda.id)), quando: ultimaVoltaGiorno(d, g.id, ctx.oggi),
    righe: g.esercizi.map((e) => {
      const su = suggerimento(d, ctx, e);
      // side plank: «3×25" per lato», come nella sua card
      const txt = d.cat.defById(e.id)?.lati ? su.txt.replace(/^\d+/, String(e.serie / 2)) + ' per lato' : su.txt;
      return { id: e.id, nome: e.nome, ss: !!e.ss, txt: virgole(txt), su: su.su, delta: virgole(su.delta), serieTxt: su.serieTxt };
    }),
  } : null;

  const attivo = esercizioAttivo(g, ses);
  const aperto = aperti(s, g, attivo);
  // come in aperti(): nel disegno in cui l'attivo cambia le rampe manuali non contano più (dopo() le azzera)
  const manuali = attivo === s.ui.attivoPrima ? rampeManuali(s.ui) : null;
  const card = g.esercizi.map((e) => {
    const r = manuali?.get(e.id);
    return modelloCard(s, c, g, e, { attivo, aperto: e.tipo === 'rt' || aperto(e.id), ...(r !== undefined ? { rampa: r } : {}) });
  });

  const sc = ctx.scheda;
  const w = ses?.warm ?? {};
  const voci = sc.riscaldamento.map((x, i) => ({ n: x.n, min: x.min, d: x.d, ok: !!w[`w${i}`] }));
  const fatti = voci.filter((x) => x.ok).length, completo = fatti >= voci.length;
  return {
    ...vuoto, prossimo, hero, card, attivo, cambioAttivo: attivo !== s.ui.attivoPrima,
    warm: { voci, fatti, minuti: voci.reduce((m, x) => m + x.min, 0), completo, ridotto: completo && !ses?.warmOpen },
    stretch: { min: sc.stretching.min, d: sc.stretching.d, ok: !!w.stretch },
  };
}

/** Firma della struttura del disegno: se non cambia, un aggiornamento mirato basta (vista.aggiorna). */
export function firmaStruttura(m: ModelloAllenamento): string {
  return JSON.stringify([m.giorno?.id ?? null, m.attivo, m.prossimo !== null, m.hero !== null,
    m.chip.map((c) => [c.id, c.on, c.sugg]),
    m.card.map((c) => [c.ex.id, c.aperto, c.fatte, c.finito, c.righe.length, c.rir !== null, c.plank?.idx ?? null])]);
}
