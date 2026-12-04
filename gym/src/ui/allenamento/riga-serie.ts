/* Riga della serie (contratto §3.10, §5.3; bp-3 §6, bp-4 §9.1/§9.3; INV-077…080, INV-083): pura, stringa HTML.
   Niente <input>: il valore è un bottone che apre il cassetto (P09); il ✓ resta (target giusto → 1 tocco).
   Numeri nuovi con la virgola (fmtNum, §5.2). La stessa riga serve la lista e la modalità trainer (INV-144). */
import type { ConfrontoPrec, EsercizioPiatto, EsitoLive, Serie, ValoreCella } from '../../types.ts';
import { esc } from '../dom.ts';
import { fmtNum } from '../formato.ts';

export interface ModelloRiga {
  ex: EsercizioPiatto; i: number; kg: ValoreCella; reps: ValoreCella; fatta: boolean; pr: boolean;
  next: boolean; max: boolean; sola: boolean; ultimaReps: number | null; prec: ConfrontoPrec | null; live: EsitoLive | null;
  /** In più rispetto a §3.10 (facoltativo): la riga è il bersaglio del cassetto aperto (`.in-modifica`, §5.3). */
  inModifica?: boolean;
  /** In più rispetto a §3.10 (facoltativo): prefisso dell'id del numero. La modalità trainer passa 'fx-' perché la
   *  lista dietro resta nel DOM con le stesse righe: senza, gli id `sr-…` sarebbero doppi (aria-labelledby). */
  prefissoId?: string;
  /** In più rispetto a §3.10 (facoltativo): la serie della volta scorsa da cui viene `prec`, per la forma parlata di
   *  bp-4 §9.1 («la volta scorsa 17,5 chili per lato per 10»). */
  precSerie?: Serie | null;
  /** In più rispetto a §3.10 (facoltativo): il lato della serie per gli esercizi con `lati` (side plank). */
  lato?: 'sx' | 'dx';
}

/** «sinistro 2» per la serie i di un esercizio a lati alternati (serie pari = sinistro). */
export function nomeLato(i: number): string {
  return (i % 2 === 0 ? 'sinistro ' : 'destro ') + String(Math.floor(i / 2) + 1);
}

/** INV-077 (r.2304): l'intestazione della colonna dei kg. */
export function etichettaKg(ex: EsercizioPiatto): string {
  if (ex.corpo) return 'Attrezzo';
  if (ex.assist) return 'Assist. kg';
  if (ex.doppio) return 'Kg per ' + ex.doppio;
  if (ex.uni) return 'Kg per ' + ex.uni;
  return ex.perMano ? 'Kg a mano' : 'Carico kg';
}

/** INV-077; INV-083 (default 2.0): niente colonna kg per gli esercizi a tempo. */
export function intestazioneColonne(ex: EsercizioPiatto): string {
  const tempo = ex.tipo === 'tempo';
  return '<div class="sethead' + (tempo ? ' tempo' : '') + '"><span>#</span>' +
    (tempo ? '' : '<span>' + esc(etichettaKg(ex)) + '</span>') +
    '<span>' + (tempo ? 'Secondi' : 'Ripetizioni') + '</span><span>Fatta</span></div>';
}

/** Unità parlata del carico per l'aria-label (bp-3 §7.8: «22,5 chili per lato», «35 chili di assistenza»). */
function chili(ex: EsercizioPiatto, kg: number): string {
  if (ex.assist && kg <= 0) return fmtNum(Math.abs(kg)) + ' chili di assistenza';
  const per = ex.doppio ? ' per ' + ex.doppio : ex.uni ? ' per ' + ex.uni : ex.perMano ? ' a mano' : '';
  return fmtNum(kg) + ' chili' + per + (ex.assist ? ' di zavorra' : '');
}

/** Il bottone del carico: valore assoluto con il prefisso piccolo «A» per l'assistenza, «+» per la zavorra (bp-3 §6.1:
 *  «A 35», con lo spazio dentro il prefisso). WCAG 2.5.3: axe unisce i nodi di testo senza spazi e cerca le parole
 *  visibili, contigue, nel nome; il nome ripete quindi «A 35» come il tastierino («Ultima: A 35 chili di assistenza»).
 *  Il «+» non è una parola e il nome resta «10 chili di zavorra». */
function bottoneKg(m: ModelloRiga): string {
  const { ex, kg } = m, n = m.i + 1;
  const v = kg.valore;
  let corpo: string, aria: string;
  if (v === null) {
    corpo = 'kg';
    aria = 'Serie ' + String(n) + ', carico in kg: vuoto';
  } else {
    const pre = ex.assist ? (v <= 0 ? 'A' : '+') : '';
    corpo = (pre ? '<small class="pre">' + pre + ' </small>' : '') + esc(fmtNum(ex.assist ? Math.abs(v) : v));
    aria = 'Serie ' + String(n) + ', carico: ' + (pre === 'A' ? 'A ' : '') + chili(ex, v) + (kg.origine === 'scritto' ? '' : ', proposto');
  }
  return valore(m, 'kg', corpo, aria, kg.origine !== 'scritto');
}

/** Il bottone delle ripetizioni (o dei secondi): «max (9)» sulla serie MAX vuota con l'ultima volta (r.2316).
 *  WCAG 2.5.3: col valore vuoto il nome accessibile contiene la parola visibile («max», «rip», «sec», come le etichette
 *  «rip serie 2» della 1.0, r.2316), così il comando vocale «tocca max» trova il bottone. */
function bottoneReps(m: ModelloRiga): string {
  const { ex, reps } = m, n = m.i + 1, tempo = ex.tipo === 'tempo';
  const nome = tempo ? 'secondi' : 'ripetizioni';
  const chi = m.lato ? 'Lato ' + nomeLato(m.i) : 'Serie ' + String(n);
  let corpo: string, aria: string;
  if (reps.valore === null) {
    corpo = m.max ? (m.ultimaReps !== null ? 'max (' + fmtNum(m.ultimaReps) + ')' : 'max') : tempo ? 'sec' : 'rip';
    aria = chi + ', ' + (m.max
      ? nome + ': max' + (m.ultimaReps !== null ? ', la volta scorsa ' + fmtNum(m.ultimaReps) : '')
      : corpo + ': vuoto');
  } else {
    corpo = esc(fmtNum(reps.valore));
    aria = chi + ', ' + nome + ': ' + fmtNum(reps.valore) + (reps.origine === 'scritto' ? '' : ', proposto');
  }
  return valore(m, 'reps', corpo, aria, reps.origine !== 'scritto');
}

function valore(m: ModelloRiga, campo: 'kg' | 'reps', corpo: string, aria: string, proposto: boolean): string {
  const cls = 'val' + (proposto ? ' proposto' : '');
  if (m.sola) return '<span class="' + cls + '" data-f="' + campo + '"><b class="tnum">' + corpo + '</b></span>';
  return '<button class="' + cls + '" data-a="num" data-f="' + campo + '" aria-haspopup="dialog" aria-label="' +
    esc(aria + '. Modifica') + '"><b class="tnum">' + corpo + '</b></button>';
}

const FRECCIA: Readonly<Record<'su' | 'uguale' | 'giu', string>> = { su: '▲', uguale: '=', giu: '▼' };

/** bp-4 §9.3: un solo badge, carico > rip > 1RM stimato; null se nessun record si batte. */
export function badgeLive(l: EsitoLive | null): string | null {
  if (!l) return null;
  if (l.carico) return 'PR';
  if (l.rip) return 'PR RIP';
  return l.e1rm && l.e1rmNuovo !== null ? 'PR 1RM ' + fmtNum(l.e1rmNuovo, 1) : null;
}

/** bp-4 §9.1: «la volta scorsa 17,5 chili per lato per 10»; senza la serie, il testo visibile con le parole intere. */
function parlatoPrec(m: ModelloRiga, prec: ConfrontoPrec): string {
  const { ex } = m, x = m.precSerie;
  if (!x) return prec.testo.replace(/^prima /, 'la volta scorsa ');
  const rip = x.reps === null ? '—' : fmtNum(x.reps);
  if (m.max) return 'la volta scorsa al massimo ' + rip;
  if (ex.tipo === 'tempo') return 'la volta scorsa ' + rip + (x.reps === null ? '' : ' secondi');
  if (ex.corpo || x.kg === null || (x.kg === 0 && !ex.assist)) return 'la volta scorsa ' + rip + (x.reps === null ? '' : ' ripetizioni');
  return 'la volta scorsa ' + chili(ex, x.kg) + ' per ' + rip;
}

/** La seconda linea della riga: la volta scorsa (bp-4 §9.1) e il Live PR (bp-4 §9.3). Uno span generico non può avere
 *  un nome (ARIA 1.2): il testo visibile è aria-hidden e la forma parlata sta in uno span nascosto alla vista. */
function sotto(m: ModelloRiga): string {
  const prec = m.prec && m.prec.testo ? m.prec : null;
  const live = m.fatta ? null : badgeLive(m.live);
  if (!prec && !live) return '';
  let h = '<div class="sotto">';
  if (prec) {
    const freccia = prec.segno ? ' <i>' + FRECCIA[prec.segno] + '</i>' : '';
    h += '<span class="prec' + (prec.segno ? ' ' + prec.segno : '') + '"><span data-testid="prec-' + esc(m.ex.id) + '-' + String(m.i) +
      '" aria-hidden="true">' + esc(prec.testo) + freccia + '</span><span class="parlato">' + esc(parlatoPrec(m, prec)) + '</span></span>';
  }
  if (live) h += '<span class="livepr" data-testid="live-pr">' + esc(live) + '</span>';
  return h + '</div>';
}

/** bp-3 §6.1. Classi: fatta, pr, maxset, next, in-modifica (§5.3); «tempo» toglie la colonna kg (INV-083). */
export function rigaSerie(m: ModelloRiga): string {
  const { ex, i } = m;
  const chi = m.lato ? 'Lato ' + nomeLato(i) : 'Serie ' + String(i + 1);
  const id = (m.prefissoId ?? '') + 'sr-' + esc(ex.id) + '-' + String(i);
  const cls = 'serie' + (ex.tipo === 'tempo' ? ' tempo' : '') + (m.fatta ? ' fatta' : '') + (m.pr ? ' pr' : '') +
    (m.max ? ' maxset' : '') + (m.next ? ' next' : '') + (m.inModifica ? ' in-modifica' : '');
  const kg = ex.tipo === 'tempo' ? '' : ex.corpo ? '<div class="fld ro"><span>' + esc(ex.corpo) + '</span></div>' : bottoneKg(m);
  const ck = m.sola
    ? (m.fatta ? '<span class="ck" role="img" aria-label="' + chi + ' fatta">✓</span>' : '<span class="ck"></span>')
    : '<button class="ck" data-a="ck" aria-pressed="' + String(m.fatta) + '" aria-label="' + chi + ' fatta">✓</button>';
  return '<div class="' + cls + '" data-i="' + String(i) + '" role="group" aria-labelledby="' + id + '">' +
    '<span class="n tnum" id="' + id + '">' + (m.lato
      ? String(Math.floor(i / 2) + 1) + '<i class="mx lato">' + (m.lato === 'sx' ? 'SX' : 'DX') + '</i>'
      : String(i + 1) + (m.max ? '<i class="mx">MAX</i>' : '')) + '</span>' +
    kg + bottoneReps(m) + ck + sotto(m) + '</div>';
}
