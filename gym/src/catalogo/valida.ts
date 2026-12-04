/* Validatore del catalogo (bp-4 §3.4, 11 regole). Puro, gira solo nei test e negli script, mai a runtime.
   Percorsi in italiano: «scheda-2 › giorni[B] › esercizi[dip-assistiti] › prog.settScala». */
import { aggiungiGiorni } from './calendario.ts';

export interface ProblemaCatalogo { percorso: string; messaggio: string; gravita: 'errore' | 'avviso' }

type Oggetto = Record<string, unknown>;

const GRUPPI = ['gambe', 'dorso', 'petto', 'spalle', 'braccia', 'core'];
const TIPI = ['carico', 'tempo', 'rt'];
const PARTI = ['arm', 'arm2', 'leg', 'leg2', 'torso'];
/** Arità degli attrezzi FIG col prefisso (l, r, e: 5; b: 4; d: 3), verificate sui dati della 1.0. */
const ARITA_ATTREZZO: Readonly<Record<string, number>> = { l: 5, r: 5, b: 4, e: 5, d: 3 };
const CAMPI_TESTO = ['nota', 'attrezzo', 'modo', 'regola', 'corpo', 'corpoBreve', 'ss', 'ssRecTxt'];
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

const oggetto = (v: unknown): v is Oggetto => typeof v === 'object' && v !== null && !Array.isArray(v);
const numero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const intero = (v: unknown): v is number => Number.isInteger(v);
const testo = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const sotto = (p: string, c: string): string => p + ' › ' + c;

export function validaCatalogo(schede: unknown, fig: unknown, guida: unknown): ProblemaCatalogo[] {
  const out: ProblemaCatalogo[] = [];
  const errore = (percorso: string, messaggio: string): void => { out.push({ percorso, messaggio, gravita: 'errore' }); };
  const avviso = (percorso: string, messaggio: string): void => { out.push({ percorso, messaggio, gravita: 'avviso' }); };
  /** id esercizio → percorso del primo che lo usa (regola 2). */
  const ids = new Map<string, string>();

  // ── Regola 1: schede ──
  if (!Array.isArray(schede) || schede.length === 0) {
    errore('schede', 'deve essere un elenco non vuoto di schede');
  } else {
    let prec: Oggetto | null = null;
    schede.forEach((sc: unknown, k: number) => {
      if (!oggetto(sc)) { errore('schede[' + k + ']', 'la scheda deve essere un oggetto'); return; }
      const p = intero(sc.id) ? 'scheda-' + sc.id : 'schede[' + k + ']';
      validaScheda(sc, p, prec, errore, avviso);
      validaGiorni(sc, p, ids, errore, avviso);
      prec = sc;
    });
  }

  // ── Regola 9: FIG ──
  if (!oggetto(fig)) errore('figure', 'deve essere un oggetto id → [posa, posa]');
  else {
    for (const [id, pose] of Object.entries(fig)) {
      const p = 'figure › ' + id;
      if (!ids.has(id)) errore(p, 'id che non esiste fra gli esercizi');
      if (!Array.isArray(pose) || pose.length !== 2) { errore(p, 'servono due pose (partenza → arrivo)'); continue; }
      pose.forEach((po: unknown, k: number) => { validaPosa(po, p + '[' + k + ']', errore); });
    }
  }

  // ── Regola 10: GUIDA ──
  if (!oggetto(guida)) errore('guida', 'deve essere un oggetto id → { come, occhio }');
  else {
    for (const [id, gu] of Object.entries(guida)) {
      const p = 'guida › ' + id;
      if (!ids.has(id)) errore(p, 'id che non esiste fra gli esercizi');
      if (!oggetto(gu)) { errore(p, 'deve essere un oggetto { come, occhio }'); continue; }
      for (const c of ['come', 'occhio']) {
        const a = gu[c];
        if (!Array.isArray(a) || a.length === 0 || !a.every(testo)) errore(p + ' › ' + c, 'deve essere un elenco di frasi non vuote');
      }
    }
  }

  // ── Regola 11: figura senza guida e viceversa ──
  if (oggetto(fig) && oggetto(guida)) {
    for (const id of Object.keys(fig)) if (!Object.hasOwn(guida, id)) avviso('figure › ' + id, 'figura senza guida');
    for (const id of Object.keys(guida)) if (!Object.hasOwn(fig, id)) avviso('guida › ' + id, 'guida senza figura');
  }
  return out;
}

type Segnala = (percorso: string, messaggio: string) => void;

/** Regola 1 sulla singola scheda e rispetto alla precedente. */
function validaScheda(sc: Oggetto, p: string, prec: Oggetto | null, errore: Segnala, avviso: Segnala): void {
  if (!intero(sc.id) || sc.id < 1) errore(p + ' › id', 'deve essere un intero ≥ 1');
  for (const c of ['nome', 'obiettivo']) if (!testo(sc[c])) errore(p + ' › ' + c, 'testo mancante');
  if (!intero(sc.sedute) || sc.sedute < 1) errore(p + ' › sedute', 'deve essere un intero ≥ 1');
  if (!intero(sc.settimane) || sc.settimane < 1) errore(p + ' › settimane', 'deve essere un intero ≥ 1');
  const date = typeof sc.inizio === 'string' && RE_DATA.test(sc.inizio) && typeof sc.fine === 'string' && RE_DATA.test(sc.fine);
  if (!date) errore(p, 'inizio e fine devono essere date AAAA-MM-GG');
  else {
    const inizio = sc.inizio as string, fine = sc.fine as string;
    if (!(inizio < fine)) errore(p, 'inizio deve precedere fine');
    if (intero(sc.settimane) && aggiungiGiorni(inizio, 7 * sc.settimane - 1) !== fine) {
      errore(p + ' › fine', 'deve essere inizio + 7·settimane − 1 giorno (' + aggiungiGiorni(inizio, 7 * sc.settimane - 1) + ')');
    }
  }
  if (prec) {
    if (intero(prec.id) && intero(sc.id) && sc.id <= prec.id) errore(p + ' › id', 'gli id delle schede devono essere unici e crescenti');
    if (typeof prec.fine === 'string' && typeof sc.inizio === 'string' && !(sc.inizio > prec.fine)) {
      errore(p + ' › inizio', 'le schede devono essere ordinate per inizio e non sovrapporsi');
    }
  }
  const risc = sc.riscaldamento;
  if (!Array.isArray(risc) || !risc.every((r) => oggetto(r) && testo(r.n) && numero(r.min) && r.min >= 0 && testo(r.d))) {
    errore(p + ' › riscaldamento', 'elenco di { n, min, d }');
  }
  const st = sc.stretching;
  if (!oggetto(st) || !numero(st.min) || st.min < 0 || !testo(st.d)) errore(p + ' › stretching', 'deve essere { min, d }');
  if (sc.consigli !== undefined && (!Array.isArray(sc.consigli) || !sc.consigli.every(testo))) {
    errore(p + ' › consigli', 'elenco di frasi non vuote');
  }
  if (!Array.isArray(sc.giorni) || sc.giorni.length === 0) errore(p + ' › giorni', 'elenco non vuoto di giorni');
  else if (intero(sc.sedute) && sc.sedute !== sc.giorni.length) avviso(p + ' › sedute', 'diverso dal numero di giorni');
}

/** Giorni ed esercizi di una scheda: regole 2–8. */
function validaGiorni(sc: Oggetto, p: string, ids: Map<string, string>, errore: Segnala, avviso: Segnala): void {
  if (!Array.isArray(sc.giorni)) return;
  const settimane = intero(sc.settimane) ? sc.settimane : 0;
  const idGiorni = new Set<string>();
  sc.giorni.forEach((g: unknown, k: number) => {
    if (!oggetto(g)) { errore(p + ' › giorni[' + k + ']', 'il giorno deve essere un oggetto'); return; }
    const pg = sotto(p, 'giorni[' + (testo(g.id) ? g.id : k) + ']');
    if (!testo(g.id)) errore(pg + ' › id', 'testo mancante');
    else if (idGiorni.has(g.id)) errore(pg + ' › id', 'giorno ripetuto nella scheda');
    else idGiorni.add(g.id);
    if (!testo(g.nome)) errore(pg + ' › nome', 'testo mancante');
    if (!Array.isArray(g.esercizi) || g.esercizi.length === 0) { errore(pg + ' › esercizi', 'elenco non vuoto di esercizi'); return; }
    const esercizi: unknown[] = g.esercizi;
    esercizi.forEach((e: unknown, j: number) => {
      if (!oggetto(e)) { errore(pg + ' › esercizi[' + j + ']', "l'esercizio deve essere un oggetto"); return; }
      const pe = sotto(pg, 'esercizi[' + (testo(e.id) ? e.id : j) + ']');
      // Regola 2: id unici fra tutte le schede (lo presuppone DEF, r.1469)
      if (!testo(e.id)) errore(pe + ' › id', 'testo mancante');
      else if (ids.has(e.id)) errore(pe + ' › id', 'id già usato in ' + String(ids.get(e.id)));
      else ids.set(e.id, pe);
      validaEsercizio(e, pe, settimane, errore, avviso);
    });
    validaSuperset(esercizi, pg, errore, avviso);
  });
}

/** Regole 3, 4, 5, 6, 8 sul singolo esercizio. */
function validaEsercizio(e: Oggetto, pe: string, settimane: number, errore: Segnala, avviso: Segnala): void {
  // Regola 3
  if (!TIPI.includes(e.tipo as string)) errore(pe + ' › tipo', 'deve essere carico, tempo o rt');
  if (!GRUPPI.includes(e.gruppo as string)) errore(pe + ' › gruppo', 'gruppo sconosciuto (gambe, dorso, petto, spalle, braccia, core)');
  if (!numero(e.rec) || e.rec < 0) errore(pe + ' › rec', 'deve essere un numero ≥ 0');
  for (const c of ['n', 'recTxt']) if (!testo(e[c])) errore(pe + ' › ' + c, 'testo mancante');
  for (const c of CAMPI_TESTO) if (e[c] !== undefined && typeof e[c] !== 'string') errore(pe + ' › ' + c, 'deve essere un testo');
  for (const c of ['perMano', 'assist']) if (e[c] !== undefined && e[c] !== true) errore(pe + ' › ' + c, 'se presente vale true');

  // Regola 4: uno e uno solo fra w, prog e campi rt*
  const campiRt = ['rtBase', 'rtStep', 'rtLimite'];
  const haRt = campiRt.some((c) => e[c] !== undefined);
  if (e.tipo === 'rt') {
    for (const c of campiRt) if (!numero(e[c]) || e[c] <= 0) errore(pe + ' › ' + c, 'deve essere un numero > 0');
    if (e.w !== undefined || e.prog !== undefined) errore(pe, 'un esercizio rt non ha né w né prog');
  } else {
    if (haRt) errore(pe, 'rtBase, rtStep, rtLimite solo per tipo rt');
    if (e.prog !== undefined && e.w !== undefined) errore(pe, 'prog e w si escludono');
    if (e.prog !== undefined && e.tipo !== 'carico') errore(pe + ' › prog', 'solo per tipo carico');
    if (e.prog === undefined && e.w === undefined) errore(pe + ' › w', 'obbligatorio senza prog');
  }

  // Regola 5: settimane e righe
  if (e.w !== undefined) validaSettimane(e, pe, settimane, errore, avviso);

  // Regola 6: progressioni
  if (e.prog !== undefined) {
    const pr = e.prog;
    const pp = pe + ' › prog';
    if (!oggetto(pr)) errore(pp, 'deve essere un oggetto');
    else if (pr.tipo === 'kgMax') {
      if (!numero(pr.base) || pr.base <= 0) errore(pp + '.base', 'deve essere > 0');
      if (!numero(pr.passo) || pr.passo <= 0) errore(pp + '.passo', 'deve essere > 0');
      if (!intero(pr.rip) || pr.rip < 1) errore(pp + '.rip', 'deve essere un intero ≥ 1');
      if (!intero(pr.soglia) || !intero(pr.rip) || pr.soglia <= pr.rip) errore(pp + '.soglia', 'deve essere un intero > rip');
      if (!intero(pr.serie) || pr.serie < 1) errore(pp + '.serie', 'deve essere un intero ≥ 1');
    } else if (pr.tipo === 'dip') {
      if (!numero(pr.base) || pr.base >= 0) errore(pp + '.base', 'deve essere < 0 (assistenza)');
      if (e.assist !== true) errore(pe + ' › assist', 'una progressione dip richiede assist');
      if (!intero(pr.rip) || pr.rip < 1) errore(pp + '.rip', 'deve essere un intero ≥ 1');
      if (!intero(pr.serie) || pr.serie < 1) errore(pp + '.serie', 'deve essere un intero ≥ 1');
      if (!intero(pr.settScala) || pr.settScala < 1 || pr.settScala > settimane) errore(pp + '.settScala', 'deve stare fra 1 e settimane');
      if (!intero(pr.ripScala) || !intero(pr.rip) || pr.ripScala <= pr.rip) errore(pp + '.ripScala', 'deve essere un intero > rip');
      if (!numero(pr.passoKg) || pr.passoKg <= 0) errore(pp + '.passoKg', 'deve essere > 0');
    } else errore(pp + '.tipo', 'deve essere kgMax o dip');
    if (!testo(e.regola)) avviso(pe + ' › regola', 'progressione senza regola scritta');
  }

  // Regola 12: blocco a tempo (EMOM/AMRAP)
  if (e.blocco !== undefined) {
    const b = e.blocco, pb = pe + ' › blocco';
    const elenco = (v: unknown, min: number): boolean => Array.isArray(v) && v.length === settimane && v.every((x) => intero(x) && x >= min && x <= 60);
    if (!oggetto(b)) errore(pb, 'deve essere un oggetto { tipo, min }');
    else {
      if (b.tipo !== 'emom' && b.tipo !== 'amrap') errore(pb + '.tipo', 'deve essere emom o amrap');
      if (!elenco(b.min, 1)) errore(pb + '.min', 'un intero fra 1 e 60 per ogni settimana');
      if (b.ripRound !== undefined && !elenco(b.ripRound, 1)) errore(pb + '.ripRound', 'un intero ≥ 1 per ogni settimana');
      if (b.alterna !== undefined && (b.alterna !== true || e.ssPos !== 1 || b.tipo !== 'emom')) errore(pb + '.alterna', 'solo true, su un EMOM primo di un superset');
      if (e.tipo !== 'carico' || !Array.isArray(e.w)) errore(pb, 'solo per esercizi a carico con w');
    }
  }

  // Regola 13: serie alternate sinistro/destro, solo a tempo e in numero pari ogni settimana
  if (e.lati !== undefined) {
    if (e.lati !== true || e.tipo !== 'tempo') errore(pe + ' › lati', 'solo true, su un esercizio a tempo');
    else if (Array.isArray(e.w) && !e.w.every((s) => Array.isArray(s) && s.length % 2 === 0)) errore(pe + ' › lati', 'serie in numero pari ogni settimana (un sinistro e un destro)');
  }

  // Regola 8
  if (e.passo !== undefined && (!numero(e.passo) || e.passo <= 0)) errore(pe + ' › passo', 'deve essere > 0');
  if (e.doppio !== undefined && e.doppio !== 'lato' && e.doppio !== 'mano') errore(pe + ' › doppio', 'deve essere lato o mano');
  if (e.uni !== undefined && e.uni !== 'gamba' && e.uni !== 'braccio') errore(pe + ' › uni', 'deve essere gamba o braccio');
  if (e.doppio !== undefined && e.perMano !== undefined) errore(pe, 'doppio e perMano si escludono');
}

/** Regola 5: w[settimana][riga] con le cinque forme [n,n] [n,n,n] [n,'max'] [null,n] [null,n,n]. */
function validaSettimane(e: Oggetto, pe: string, settimane: number, errore: Segnala, avviso: Segnala): void {
  const w = e.w;
  if (!Array.isArray(w) || w.length === 0) { errore(pe + ' › w', 'elenco non vuoto di settimane'); return; }
  if (w.length < settimane) avviso(pe + ' › w', 'meno settimane della scheda: si ripete l\'ultima (r.1555)');
  if (w.length > settimane) errore(pe + ' › w', 'più settimane della scheda');
  w.forEach((sett: unknown, k: number) => {
    const ps = pe + ' › w[' + k + ']';
    if (!Array.isArray(sett) || sett.length === 0) { errore(ps, 'settimana vuota'); return; }
    sett.forEach((r: unknown, j: number) => {
      const pr = ps + '[' + j + ']';
      if (!Array.isArray(r) || (r.length !== 2 && r.length !== 3)) { errore(pr, 'riga di 2 o 3 elementi'); return; }
      const [carico, rip, ripMax] = r as unknown[];
      if (carico !== null && !numero(carico)) { errore(pr, 'carico numero o null'); return; }
      if (rip === 'max') {
        if (r.length !== 2) errore(pr, "'max' solo nella forma [carico, 'max']");
        if (carico === null) errore(pr, "[null, 'max'] non è una forma ammessa");
      } else if (!intero(rip) || rip < 1) errore(pr, "ripetizioni intere ≥ 1 o 'max' in seconda posizione");
      if (r.length === 3 && (!intero(ripMax) || !intero(rip) || ripMax <= rip)) errore(pr, 'ripMax deve essere un intero > rip');
      if (numero(carico) && carico < 0 && e.assist !== true) errore(pr, 'carico negativo solo con assist');
      if (carico === null && !testo(e.corpo)) errore(pr, 'carico null solo con corpo');
      if (e.tipo === 'tempo' && carico !== 0) errore(pr, 'un esercizio a tempo ha carico 0');
    });
  });
}

/** Regola 7: superset di esattamente due esercizi consecutivi dello stesso giorno. */
function validaSuperset(esercizi: unknown[], pg: string, errore: Segnala, avviso: Segnala): void {
  const gruppi = new Map<string, number[]>();
  esercizi.forEach((e: unknown, j: number) => {
    if (!oggetto(e)) return;
    if (e.ss === undefined) {
      if (e.ssPos !== undefined || e.giri !== undefined) errore(sotto(pg, 'esercizi[' + String(e.id) + ']'), 'ssPos e giri solo con ss');
      return;
    }
    if (typeof e.ss !== 'string') return;
    gruppi.set(e.ss, [...(gruppi.get(e.ss) ?? []), j]);
  });
  for (const [ss, pos] of gruppi) {
    const ps = pg + ' › ss ' + ss;
    const [i1, i2] = pos;
    if (pos.length !== 2 || i1 === undefined || i2 === undefined) { errore(ps, 'servono esattamente due esercizi'); continue; }
    if (i2 !== i1 + 1) errore(ps, 'i due esercizi devono essere consecutivi');
    const a = esercizi[i1] as Oggetto, b = esercizi[i2] as Oggetto;
    if (a.ssPos !== 1 || b.ssPos !== 2) errore(ps, 'ssPos 1 e 2, in quest\'ordine');
    if (!intero(a.giri) || a.giri < 1 || a.giri !== b.giri) errore(ps, 'stesso giri (intero ≥ 1) per i due esercizi');
    for (const e of [a, b]) {
      if (!Array.isArray(e.w) || !intero(a.giri)) continue;
      const sett: unknown[] = e.w;
      if (!sett.every((x) => Array.isArray(x) && x.length === a.giri)) errore(ps, 'ogni settimana di ' + String(e.id) + ' deve avere giri righe');
    }
    if (!numero(a.ssRec) || !testo(a.ssRecTxt)) avviso(ps, 'ssRec e ssRecTxt attesi sul primo esercizio');
  }
}

/** Regola 9 sulla singola posa. */
function validaPosa(po: unknown, p: string, errore: Segnala): void {
  if (!oggetto(po)) { errore(p, 'la posa deve essere un oggetto'); return; }
  const punto = (v: unknown): boolean =>
    Array.isArray(v) && v.length === 2 && v.every((x) => numero(x) && x >= 0 && x <= 100);
  const punti = (v: unknown, n: number): boolean => Array.isArray(v) && v.length === n && v.every(punto);
  for (const c of ['h', 'sh', 'hip']) if (!punto(po[c])) errore(p + ' › ' + c, 'punto [x, y] in [0, 100]');
  if (!punti(po.arm, 2)) errore(p + ' › arm', 'due punti [gomito, mano]');
  if (po.arm2 !== undefined && !punti(po.arm2, 2)) errore(p + ' › arm2', 'due punti [gomito, mano]');
  if (!punti(po.leg, 3)) errore(p + ' › leg', 'tre punti [ginocchio, caviglia, piede]');
  if (po.leg2 !== undefined && !punti(po.leg2, 3)) errore(p + ' › leg2', 'tre punti [ginocchio, caviglia, piede]');
  if (po.hi !== undefined && (!Array.isArray(po.hi) || !po.hi.every((x) => PARTI.includes(x as string)))) {
    errore(p + ' › hi', 'parti ammesse: ' + PARTI.join(', '));
  }
  if (po.eq !== undefined) {
    if (!Array.isArray(po.eq)) { errore(p + ' › eq', 'elenco di attrezzi'); return; }
    po.eq.forEach((a: unknown, k: number) => {
      const ar = Array.isArray(a) && typeof a[0] === 'string' ? ARITA_ATTREZZO[a[0]] : undefined;
      if (!Array.isArray(a) || ar === undefined || a.length !== ar || !a.slice(1).every(numero)) {
        errore(p + ' › eq[' + k + ']', 'attrezzo con prefisso l, r, d, b, e e arità della tabella');
      }
    });
  }
}
