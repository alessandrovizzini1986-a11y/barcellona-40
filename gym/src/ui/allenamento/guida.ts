/* «Una serie alla volta» (IronHorse 3, passo 2 del 22/12): la seduta a tutto schermo. Una sola cosa per volta: la serie
   da fare col carico scritto enorme e un bottone; poi il recupero con l'anello; alla fine il riepilogo. Non ha regole
   sue: la prossima serie è quella di dominio/prossima.ts, «Fatta» è spuntaSerie, il recupero è il timer del motore, il
   percorso in alto e l'ora d'arrivo sono quelli di percorso.ts. Chi preferisce l'elenco lo ritrova con «Elenco».
   Passa di qui anche ciò che prima si faceva solo dall'elenco, sempre con le sue azioni: il riscaldamento
   prima della prima serie (un passo alla volta, mai obbligatorio), l'avvicinamento dove la rampa è consigliata, «Quante
   ne avevi ancora?» dopo l'ultima serie di ogni esercizio per cui la chiede l'elenco, la nota della seduta e lo
   stretching alla fine.
   L'unico colore è l'alone (--aura): ambra = lavora, ciano = recupera, verde = fatto. */
import type { BloccoDef, EpochMs, ProssimaSerie, Rir, Servizi } from '../../types.ts';
import { CHIAVI_LS } from '../../costanti.ts';
import { bloccoSalvato } from '../../dominio/blocco.ts';
import { esercizioFinito, serieFatte } from '../../dominio/giorno.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { nomeLato, prossimaSerie } from '../../dominio/prossima.ts';
import { RAMPA_REC_TRA_PASSI_S } from '../../dominio/rampa.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { CAVALLO_DEFS, CAVALLO_SVG } from '../componenti/cavallo.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { $, delega, esc, grezzo } from '../dom.ts';
import { fmtNum, fmtOra } from '../formato.ts';
import { azioni, spuntaSerie } from './azioni.ts';
import { corrente, costruisciModelloAllenamento, passoRampa, rampeManuali, type ModelloStretch } from './modello.ts';
import { modelloPercorso, type ModelloPercorso } from './percorso.ts';

export type StatoGuida = 'riscaldamento' | 'rampa' | 'serie' | 'recupero' | 'tenuta' | 'stretching' | 'fine';
export interface ModelloGuida {
  readonly stato: StatoGuida;
  readonly p: ProssimaSerie | null;
  readonly percorso: ModelloPercorso | null;
  /** L'arrivo del percorso, più ciò che resta prima della prima serie e che il ritmo non conta: il riscaldamento
   *  finché lo si sta facendo, e l'avvicinamento del primo esercizio dove la guida lo propone. */
  readonly arrivo: EpochMs | null;
  /** Recupero, tenuta, riscaldamento o stretching in corso: scadenza e durata totale in secondi. */
  readonly timer: { readonly fine: EpochMs; readonly tot: number } | null;
  /** Cronometro EMOM/AMRAP dell'esercizio: da avviare, in corso, o assente. */
  readonly blocco: { readonly def: BloccoDef; readonly corre: boolean; readonly min: number } | null;
  readonly prima: string; readonly poi: string;
  readonly serie: number; readonly minuti: number; readonly saltate: number;
  /** Il passo del riscaldamento sullo schermo: il primo da fare, o quello del suo timer in corso (`ok`: già segnato). */
  readonly warm: { readonly i: number; readonly n: number; readonly nome: string; readonly min: number; readonly d: string; readonly ok: boolean } | null;
  /** Il passo di avvicinamento alla prima serie, dove la rampa è consigliata (o aperta a mano nell'elenco) e non finita. */
  readonly rampa: { readonly k: number; readonly n: number; readonly kg: number; readonly rip: number } | null;
  /** «Quante ne avevi ancora?» per gli esercizi appena finiti (due con un superset), nella prima schermata che segue la
   *  loro ultima serie: il recupero, l'esercizio dopo se un recupero non c'è, la fine. Vuoto = niente da chiedere. */
  readonly rir: readonly { readonly exId: string; readonly nome: string; readonly v: Rir | null }[];
  readonly stretch: ModelloStretch | null;
  readonly nota: string;
}

/** `warmSaltato`: l'id della seduta di cui si è scelto «Salta il riscaldamento» (lo tiene la guida, non si salva).
 *  `ultimoFatto`: l'esercizio dell'ultima serie fatta nel TEMPO, se la guida l'ha vista fare (creaGuida); null = non si
 *  sa, e per «Quante ne avevi ancora?» vale la posizione nella scheda. */
export function modelloGuida(s: Servizi, warmSaltato: string | null = null, ultimoFatto: string | null = null): ModelloGuida | null {
  const c = corrente(s), g = c.giorno;
  if (!g?.esercizi.length) return null;
  const ses = c.sessione, adesso = s.adesso();
  const p = prossimaSerie(s.dominio, c.ctx, g, ses);
  const ma = costruisciModelloAllenamento(s);
  const percorso = modelloPercorso(s.dominio, ma, c.ctx.scheda.id, adesso);
  const t = s.motore.stato();
  const vivo = t && t.fine > adesso && t.esito === undefined ? t : null;
  const tenuta = vivo !== null && (vivo.tipo === 'plank' || vivo.modo === 'plank');
  const bd = p ? s.cat.defById(p.exId)?.blocco ?? null : null;
  const inCorso = bloccoSalvato(tenta('guida', () => globalThis.localStorage) ?? null, adesso);
  const st = ses ? statSessione(ses) : { serie: 0, vol: 0 };

  // riscaldamento: il passo del suo timer in corso; altrimenti il primo da fare, ma solo prima di cominciare (nessuna
  // serie e nessun passo di avvicinamento fatti) e se non lo si è saltato
  const w = ma.warm;
  const daCominciare = p !== null && st.serie === 0 && !Object.values(ses?.rampa ?? {}).some((a) => a.some((x) => x.fatta));
  const iw = !w ? -1 : vivo?.tipo === 'riscaldamento' ? w.voci.findIndex((x) => x.n === vivo.label)
    : !vivo && daCominciare && warmSaltato !== (ses?.id ?? '') ? w.voci.findIndex((x) => !x.ok) : -1;
  const vw = w?.voci[iw];
  const restoWarm = w && vw ? (vivo ? vivo.fine - adesso : 0) + w.voci.reduce((m, x, j) => m + (x.ok || (vivo && j === iw) ? 0 : x.min), 0) * 60_000 : 0;

  // avvicinamento: la rampa dell'elenco (consigliata, o aperta e chiusa a mano: la stessa scelta) per la prima serie
  const rampa = p?.idx === 0 ? passoRampa(s, g, p.exId, ses) : null;
  // …e quanto dura, finché non c'è una serie fatta (percorso.ts: ciò che sta prima della prima serie non è nel ritmo;
  // l'avvicinamento degli esercizi dopo c'è già): un minuto a passo, più il recupero dell'esercizio dopo l'ultimo
  const restoRampa = rampa && p && st.serie === 0
    ? ((rampa.n - rampa.k) * RAMPA_REC_TRA_PASSI_S + (g.esercizi.find((e) => e.id === p.exId)?.rec ?? 0)) * 1000 : 0;

  // «Quante ne avevi ancora?» (INV-110) per ogni esercizio per cui la chiede l'elenco (card.rir). Nel recupero di fine
  // esercizio è quello che dà il nome al timer (esitoSpunta). Dove il timer non lo nomina o non parte (ultimo giro di un
  // superset, cronometro EMOM/AMRAP, esercizio senza recupero, ultimo del giorno) è quello dell'ultima serie fatta prima
  // del punto in cui si è, col compagno di superset: nella schermata che segue, finché l'esercizio dopo non è cominciato.
  // Se la guida ha visto fare l'ultima serie, l'esercizio è il suo, anche quando non è l'ultimo in elenco (un esercizio
  // saltato e ripreso in fondo).
  const dietro = percorso?.passi.filter((x, j) => x.fatta && (percorso.qui < 0 || j < percorso.qui)).at(-1);
  const exDietro = g.esercizi.find((e) => e.id === (ultimoFatto ?? dietro?.exId));
  const coppia = ma.card.filter((x) => x.rir && exDietro && (x.ex.id === exDietro.id || (exDietro.ss !== '' && x.ex.ss === exDietro.ss)));
  const nominato = ma.card.filter((x) => x.rir && x.ex.nome === vivo?.label);
  const fineEsercizio = vivo !== null && !tenuta && (vivo.tipo ?? 'recupero') === 'recupero' && vivo.cavallo === true;
  const senzaRecupero = exDietro !== undefined && (exDietro.rec <= 0 || s.cat.defById(exDietro.id)?.blocco !== undefined);
  const daIniziare = p !== null && p.idx === 0 && !ses?.rampa?.[p.exId]?.some((x) => x.fatta);
  const finiti = fineEsercizio ? (nominato.length ? nominato : coppia) : vivo ? [] : !p || (daIniziare && senzaRecupero) ? coppia : [];
  return {
    stato: tenuta ? 'tenuta' : vw ? 'riscaldamento' : vivo ? (vivo.tipo === 'stretching' ? 'stretching' : 'recupero') : rampa ? 'rampa' : p ? 'serie' : 'fine',
    p, percorso, arrivo: percorso ? percorso.arrivo + restoWarm + restoRampa : null, timer: vivo ? { fine: vivo.fine, tot: vivo.tot } : null,
    blocco: bd && p ? { def: bd, corre: inCorso?.ex.includes(p.exId) === true, min: bd.min[c.ctx.settimana - 1] ?? bd.min.at(-1) ?? 0 } : null,
    prima: percorso?.passi[percorso.qui]?.testoPrima ?? '',
    // durante il recupero: esercizio nuovo → il suo nome; altrimenti carico e ripetizioni, del passo di avvicinamento o della serie
    poi: !p ? '' : p.idx === 0 && vivo?.tipo !== 'rampa' ? 'si cambia: ' + p.nome
      : rampa ? caricoTxt(rampa.kg, p) + ' kg × ' + String(rampa.rip) + ', avvicinamento ' + String(rampa.k + 1) + ' di ' + String(rampa.n) : testoBreve(p),
    serie: st.serie, minuti: ses?.inizio ? Math.max(1, Math.round((adesso - ses.inizio) / 60000)) : 0,
    saltate: percorso?.passi.filter((x) => x.saltata).length ?? 0,
    warm: w && vw ? { i: iw, n: w.voci.length, nome: vw.n, min: vw.min, d: vw.d, ok: vw.ok } : null,
    rampa, rir: finiti.map((x) => ({ exId: x.ex.id, nome: x.ex.nome, v: x.rir?.v ?? null })),
    stretch: ma.stretch, nota: ma.note,
  };
}

/** «160 kg × 6», «7 ripetizioni», «25″», «al massimo». */
function testoBreve(p: ProssimaSerie): string {
  const kg = carico(p), rip = p.reps === null ? (p.max ? 'al massimo' : '') : fmtNum(p.reps);
  if (p.tipo === 'tempo') return rip + '″';
  return kg ? kg + ' kg' + (rip ? ' × ' + rip : '') : p.max && p.reps === null ? rip : rip + ' ripetizioni';
}

const mmss = (ms: number): string => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(sec / 60)) + ':' + String(sec % 60).padStart(2, '0');
};
const RAGGIO = 146, GIRO = 2 * Math.PI * RAGGIO;

function barra(m: ModelloPercorso | null): string {
  if (!m) return '';
  return '<div class="gd-barra" aria-hidden="true">' + m.monti.map((mo) => '<span>' + mo.passi.map((i) => {
    const x = m.passi[i];
    return '<i class="' + (x?.fatta ? 'ok' : x?.saltata ? 'no' : i === m.qui ? 'ora' : '') + '"></i>';
  }).join('') + '</span>').join('') + '</div>';
}

const arrivoTxt = (m: ModelloGuida): string => (m.arrivo !== null && m.p ? 'arrivo previsto ' + fmtOra(m.arrivo) : '');

function testa(m: ModelloGuida): string {
  return barra(m.percorso) + '<div class="gd-alta"><span class="tnum" data-z="gd-arrivo">' + esc(arrivoTxt(m)) + '</span>' +
    '<button type="button" data-a="gd-nota">Nota</button><button type="button" data-a="gd-elenco">Elenco</button></div>';
}

/** «150», «16+16» (manubri o dischi per lato), «35» per l'assistenza. */
const caricoTxt = (kg: number, p: ProssimaSerie): string => (p.doppio && kg > 0 ? fmtNum(kg) + '+' + fmtNum(kg) : fmtNum(Math.abs(kg)));

/** Il carico scritto grande: «150 kg», «16+16 kg», «assistenza 35 kg»; '' a corpo libero. */
function carico(p: ProssimaSerie): string {
  if (p.corpo || p.kg === null || (p.kg === 0 && !p.assist) || p.tipo === 'tempo') return '';
  return caricoTxt(p.kg, p);
}

const titoloWarm = (w: NonNullable<ModelloGuida['warm']>): string => 'Riscaldamento' + (w.n > 1 ? ' · ' + String(w.i + 1) + ' di ' + String(w.n) : '');

/** Un passo del riscaldamento: il bottone avvia il suo timer (e lo segna); «Già fatto» lo segna e basta. */
function schermoWarm(m: ModelloGuida, w: NonNullable<ModelloGuida['warm']>): string {
  return testa(m) + '<div class="gd-centro"><p class="gd-eyebrow">' + esc(titoloWarm(w)) + '</p><p class="gd-nome">' + esc(w.nome) + '</p>' +
    '<p class="gd-grande tnum">' + String(w.min) + '<small>min</small></p><p class="gd-dice">' + esc(w.d) + '</p></div>' +
    '<div class="gd-piede"><div class="gd-lievi"><button type="button" class="gd-lieve" data-a="gd-warm">Già fatto</button>' +
    '<button type="button" class="gd-lieve" data-a="gd-warm-salta">Salta il riscaldamento</button></div>' +
    '<button type="button" class="gd-via" data-a="gd-warm-via">Avvia ' + String(w.min) + '′</button></div>';
}

/** Un passo di avvicinamento: grande come una serie, ma dichiarato; i suoi numeri li decide la rampa, non si toccano. */
function schermoRampa(m: ModelloGuida, p: ProssimaSerie, r: NonNullable<ModelloGuida['rampa']>): string {
  return testa(m) + '<div class="gd-centro"><p class="gd-eyebrow">Avvicinamento · ' + String(r.k + 1) + ' di ' + String(r.n) + '</p>' +
    '<p class="gd-nome">' + esc(p.nome) + '</p><p class="gd-quale">prima di ' + esc(testoBreve(p)) + '</p>' +
    '<p class="gd-grande tnum">' + esc(caricoTxt(r.kg, p)) + '<small>kg</small></p><p class="gd-per tnum">× ' + String(r.rip) + ' <span>ripetizioni</span></p>' +
    '<p class="gd-prima">non conta nel volume né nei record</p>' + domandaRir(m.rir, true) + '</div>' +
    '<div class="gd-piede"><div class="gd-lievi"><button type="button" class="gd-lieve" data-a="gd-rampa-salta">Salta l\'avvicinamento</button>' +
    '<button type="button" class="gd-lieve" data-a="gd-salta">Salta questo esercizio</button></div>' +
    '<button type="button" class="gd-via" data-a="gd-rampa">Fatta</button></div>';
}

function schermoSerie(m: ModelloGuida, p: ProssimaSerie): string {
  const kg = carico(p), tempo = p.tipo === 'tempo';
  const quale = (p.lati ? 'lato ' + nomeLato(p.idx) : p.superset ? 'giro ' + String(p.superset.giro) + ' di ' + String(p.superset.giri)
    : 'serie ' + String(p.idx + 1) + ' di ' + String(p.nSerie)) + (p.assist ? ' · assistenza' : p.corpo ? ' · ' + (p.corpoBreve || p.corpo) : '');
  const rip = p.reps === null ? (p.max ? 'max' : '—') : fmtNum(p.reps);
  const unita = tempo ? '″' : 'rip';
  const numeri = kg
    ? '<button type="button" class="gd-grande tnum" data-a="gd-kg" title="Tocca per cambiare il carico">' + esc(kg) + '<small>kg</small></button>' +
      '<button type="button" class="gd-per tnum" data-a="gd-rip" title="Tocca per cambiare le ripetizioni">× ' + esc(rip) +
      (p.max ? '' : ' <span>ripetizioni</span>') + '</button>'
    : '<button type="button" class="gd-grande tnum" data-a="gd-rip" title="Tocca per cambiare">' +
      esc(rip) + (p.reps === null ? '' : '<small>' + unita + '</small>') + '</button>';
  let azione: string;
  if (m.blocco && !m.blocco.corre) {
    azione = '<button type="button" class="gd-via" data-a="gd-blocco">Avvia ' + (m.blocco.def.tipo === 'emom' ? 'EMOM' : 'AMRAP') + ' ' + String(m.blocco.min) + '′</button>';
  } else if (m.blocco) azione = '<button type="button" class="gd-via" data-a="gd-blocco">Riapri il cronometro</button>';
  else if (tempo) azione = '<button type="button" class="gd-via" data-a="gd-tieni">Avvia ' + esc(rip) + '″</button>';
  else azione = '<button type="button" class="gd-via" data-a="gd-fatta">Fatta</button>';
  return testa(m) + '<div class="gd-centro"><p class="gd-nome">' + esc(p.nome) + '</p><p class="gd-quale">' + esc(quale) + '</p>' + numeri +
    (m.prima ? '<p class="gd-prima">l\'ultima volta: ' + esc(m.prima) + '</p>' : '') + domandaRir(m.rir, true) + '</div>' +
    '<div class="gd-piede"><button type="button" class="gd-lieve" data-a="gd-salta">Salta questo esercizio</button>' + azione + '</div>';
}

/** INV-110 nella guida: le stesse quattro risposte dell'elenco per ogni esercizio appena finito; chi non risponde va
 *  avanti lo stesso. Con due esercizi (superset) ogni riga porta il suo nome. `diChi`: la schermata non è quella del
 *  recupero dell'esercizio (è già quella dell'esercizio dopo, o la fine), quindi la domanda dice di quale parla. */
function domandaRir(rir: ModelloGuida['rir'], diChi: boolean): string {
  const [uno] = rir, piu = rir.length > 1;
  if (!uno) return '';
  return '<div class="gd-rir' + (piu ? ' gd-piu' : '') + '" role="group" aria-label="Quante ne avevi ancora?"><p>Quante ne avevi ancora?<span>' +
    (diChi && !piu ? esc(uno.nome) : 'nell\'ultima serie') + ' · 0 = cedimento</span></p>' +
    rir.map((r) => '<div' + (piu ? ' role="group" aria-label="' + esc(r.nome) + '"><b>' + esc(r.nome) + '</b>' : '>') +
      ([0, 1, 2, 3] as const).map((x) => '<button type="button" class="tnum" data-ex="' + esc(r.exId) + '" data-a="gd-rir" data-v="' + String(x) +
        '" aria-pressed="' + String(r.v === x) + '">' + (x === 3 ? '3+' : String(x)) + '</button>').join('') + '</div>').join('') + '</div>';
}

/** L'anello col conto alla rovescia: recupero (ciano), tenuta, e i timer di riscaldamento e stretching. */
function schermoAttesa(m: ModelloGuida, adesso: EpochMs): string {
  const t = m.timer, tenuta = m.stato === 'tenuta', warm = m.stato === 'riscaldamento' ? m.warm : null, recupero = m.stato === 'recupero';
  if (!t) return '';
  const resta = t.fine - adesso;
  const sotto = warm ? esc(warm.nome) : tenuta ? esc(m.p?.nome ?? '') : m.poi ? 'Poi <b>' + esc(m.poi) + '</b>' : m.p ? '' : 'Poi hai <b>finito</b>';
  return testa(m) + '<div class="gd-centro' + (m.rir.length > 1 ? ' gd-stretto' : '') + '"><div class="gd-cerchio"><svg class="gd-anello" viewBox="0 0 300 300" aria-hidden="true"><circle class="b" cx="150" cy="150" r="' + String(RAGGIO) + '"/>' +
    '<circle class="f" data-z="gd-arco" cx="150" cy="150" r="' + String(RAGGIO) + '" stroke-dasharray="' + GIRO.toFixed(1) + '" stroke-dashoffset="' +
    (GIRO * (1 - Math.max(0, resta) / (t.tot * 1000))).toFixed(1) + '"/></svg>' +
    '<p class="gd-eyebrow">' + (tenuta ? 'Tieni' : warm ? esc(titoloWarm(warm)) : recupero ? 'Recupera' : 'Stretching') + '</p>' +
    '<p class="gd-grande gd-conto tnum" data-z="gd-conto">' + mmss(resta) + '</p>' + (sotto ? '<p class="gd-poi">' + sotto + '</p>' : '') + '</div>' +
    domandaRir(m.rir, false) + '</div>' +
    '<div class="gd-piede">' + (recupero ? '<div class="gd-tempi"><button type="button" data-a="gd-meno">− 15″</button><button type="button" data-a="gd-piu">+ 15″</button></div>' : '') +
    '<button type="button" class="gd-via' + (tenuta ? '' : ' gd-quieta') + '" data-a="' + (tenuta ? 'gd-tieni' : 'gd-pronto') + '">' +
    (tenuta ? 'Ferma' : recupero ? 'Sono pronto' : 'Fatto') + '</button></div>';
}

/** La fine: il riepilogo, poi ciò che resta facoltativo («Quante ne avevi ancora?» per l'ultimo esercizio, stretching e
 *  nota) e «Chiudi e salva». */
function schermoFine(m: ModelloGuida): string {
  const st = m.stretch;
  const stretching = !st ? '' : st.ok ? '<button type="button" class="gd-lieve gd-ok" data-a="gd-stretch" aria-pressed="true">✓ Stretching fatto</button>'
    : '<div class="gd-dopo"><p><b>Stretching</b> · ' + String(st.min) + '′<span>' + esc(st.d) + '</span></p><div class="gd-tempi">' +
      '<button type="button" data-a="gd-stretch-via">Avvia ' + String(st.min) + '′</button><button type="button" data-a="gd-stretch">Fatto</button></div></div>';
  return testa(m) + '<div class="gd-centro' + (m.rir.length ? ' gd-stretto' : '') + '"><span class="gd-cavallo" aria-hidden="true">' + CAVALLO_SVG + '</span>' +
    '<p class="gd-eyebrow">' + (m.saltate ? String(m.saltate) + (m.saltate === 1 ? ' serie saltata' : ' serie saltate') : 'Tutte le serie fatte') + '</p>' +
    '<p class="gd-titolo">Seduta <b>completa</b>.</p>' +
    '<div class="gd-cifre"><div><b class="tnum">' + String(m.serie) + '</b><span>serie</span></div><div><b class="tnum">' + String(m.minuti) + '′</b><span>durata</span></div></div></div>' +
    '<div class="gd-piede">' + domandaRir(m.rir, true) + stretching +
    '<button type="button" class="gd-notina" data-a="gd-nota">' + (m.nota ? '<small>Nota</small><span>' + esc(m.nota) + '</span>' : 'Aggiungi una nota') + '</button>' +
    '<button type="button" class="gd-via" data-a="gd-chiudi">Chiudi e salva</button></div>';
}

export function guidaHtml(m: ModelloGuida, adesso: EpochMs): string {
  const corpo = m.timer ? schermoAttesa(m, adesso) : m.warm ? schermoWarm(m, m.warm) : m.p && m.rampa ? schermoRampa(m, m.p, m.rampa)
    : m.p ? schermoSerie(m, m.p) : schermoFine(m);
  return '<div class="guida" data-stato="' + m.stato + '" role="dialog" aria-modal="true" aria-label="Seduta, una serie alla volta">' +
    '<div class="gd-aura" aria-hidden="true"></div>' + corpo + '</div>';
}

/** Ciò che, cambiando, chiede un disegno nuovo; il conto alla rovescia e l'arco si aggiornano senza ridisegnare (un
 *  bottone sostituito a metà tocco perderebbe il tocco). */
const chiave = (m: ModelloGuida): string => JSON.stringify([m.stato, m.p?.exId, m.p?.idx, m.p?.kg, m.p?.reps, m.timer?.tot, m.blocco?.corre,
  m.poi, m.prima, m.serie, m.saltate, m.percorso?.passi.map((x) => (x.fatta ? 1 : x.saltata ? 2 : 0)).join(''),
  m.warm?.i, m.rampa?.k, m.rir, m.stretch?.ok, m.nota]);

/** true se «Inizia» deve aprire l'elenco di sempre invece della guida (scelta ricordata sul telefono). */
export function preferisceElenco(storage: Storage | null): boolean {
  return tenta('guida.pref', () => storage?.getItem(CHIAVI_LS.elenco) === '1') === true;
}

export interface Guida {
  apri(): void; chiudi(): void; aperta(): boolean; aggiorna(): void;
  /** L'ora d'arrivo che la guida mostra aprendola adesso: la stessa per «Oggi» e per il percorso dell'elenco. */
  arrivo(): EpochMs | null;
}

export function creaGuida(s: Servizi, d: { doc: Document; win: Window; blocco: (exId: string) => void }): Guida {
  const { doc, win } = d;
  let host: HTMLElement | null = null, ultima = '', tick: number | null = null;
  /** «Salta il riscaldamento»: la seduta per cui non lo si propone più (solo qui: non si salva). */
  let warmSaltato: string | null = null;
  let foglio: { chiudi(): void } | null = null;
  /** L'esercizio dell'ultima serie fatta nel tempo (non nell'ordine della scheda), per «Quante ne avevi ancora?»: a ogni
   *  lettura del modello si confronta, esercizio per esercizio, quanto è fatto con la lettura prima (le serie fatte, più
   *  uno se è finito: così conta anche un esercizio a cronometro). Uno solo è andato avanti: è lui. Più d'uno insieme,
   *  una sua spunta tolta o un'altra seduta: non lo si sa più (null) e vale la posizione. Solo qui: non si salva. */
  let ultimoFatto: string | null = null;
  let visto: { seduta: string; fatto: ReadonlyMap<string, number> } | null = null;

  function modello(): ModelloGuida | null {
    const c = corrente(s), seduta = c.sessione?.id ?? '';
    const fatto = new Map((c.giorno?.esercizi ?? []).map((e) => [e.id, serieFatte(c.sessione, e.id) + (esercizioFinito(e, c.sessione) ? 1 : 0)]));
    const prima = visto?.seduta === seduta ? visto.fatto : null;
    const avanti = prima ? [...fatto].filter(([id, n]) => n > (prima.get(id) ?? 0)).map(([id]) => id) : [];
    const tolta = prima !== null && ultimoFatto !== null && (fatto.get(ultimoFatto) ?? 0) < (prima.get(ultimoFatto) ?? 0);
    if (!prima || avanti.length > 1 || tolta) ultimoFatto = null;
    else if (avanti[0] !== undefined) ultimoFatto = avanti[0];
    visto = { seduta, fatto };
    return modelloGuida(s, warmSaltato, ultimoFatto);
  }

  function disegna(): void {
    if (!host) return;
    const m = modello();
    if (!m) { api.chiudi(); return; }
    const adesso = s.adesso(), k = chiave(m);
    if (k !== ultima) {
      ultima = k;
      host.innerHTML = guidaHtml(m, adesso);
      return;
    }
    const conto = $('[data-z="gd-conto"]', host), arco = $('[data-z="gd-arco"]', host), arrivo = $('[data-z="gd-arrivo"]', host);
    if (m.timer && conto) {
      const resta = m.timer.fine - adesso, t = mmss(resta);
      if (conto.textContent !== t) conto.textContent = t;
      arco?.setAttribute('stroke-dashoffset', (GIRO * (1 - Math.max(0, resta) / (m.timer.tot * 1000))).toFixed(1));
    }
    const a = arrivoTxt(m);
    if (arrivo && arrivo.textContent !== a) arrivo.textContent = a;
  }

  /** Il foglio della nota della seduta: ogni digitazione la salva, come il campo dell'elenco (INV-107). */
  function apriNota(): void {
    const dove = doc.getElementById('sheetHost');
    if (!dove) return;
    const f = apriFoglio(dove, {
      titolo: 'Nota della seduta', classe: 'gd-foglio', onChiudi: disegna,
      corpo: grezzo('<textarea aria-label="Nota della seduta" placeholder="Come è andata? Dolori, sensazioni, macchine occupate…"></textarea>' +
        '<button type="button" data-close>Fatto</button>'),
    });
    foglio = f;
    const area = $<HTMLTextAreaElement>('textarea', f.el);
    if (!area) return;
    area.value = corrente(s).sessione?.note ?? '';
    area.addEventListener('input', () => { const t = area.value; s.esegui('guida-nota', () => azioni.nota(s, t)); });
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }

  function clic(azione: string, el: HTMLElement): void {
    const m = modello(), p = m?.p ?? null, w = m?.warm ?? null, r = m?.rampa ?? null;
    switch (azione) {
      case 'gd-elenco': api.chiudi(); break;
      case 'gd-nota': apriNota(); break;
      case 'gd-fatta': if (p) s.esegui('guida-fatta', () => spuntaSerie(s, p.exId, p.idx)); break;
      case 'gd-kg': if (p) s.cassetto.apri({ exId: p.exId, i: p.idx, campo: 'kg' }); break;
      case 'gd-rip': if (p) s.cassetto.apri({ exId: p.exId, i: p.idx, campo: 'reps' }); break;
      case 'gd-salta': if (p) s.esegui('guida-salta', () => azioni.salta(s, p.exId)); break;
      case 'gd-blocco': if (p) s.esegui('guida-blocco', () => { d.blocco(p.exId); }); break;
      case 'gd-tieni': if (p) s.esegui('guida-tieni', () => azioni.plank(s, p.exId)); break;
      case 'gd-meno': s.motore.aggiungi(-15); break;
      case 'gd-piu': s.motore.aggiungi(15); break;
      case 'gd-pronto':
        s.motore.ferma();
        // un timer di riscaldamento o di stretching avviato dall'elenco non ha segnato nulla: «Fatto» lo segna qui
        if (m?.timer && w && !w.ok) s.esegui('guida-warm', () => azioni.warm(s, w.i));
        else if (m?.stato === 'stretching' && m.stretch && !m.stretch.ok) s.esegui('guida-stretch', () => azioni.stretch(s));
        else s.aptica.vibra('tap', 'tocco');
        break;
      // il passo si segna alla partenza del suo timer: a tempo scaduto (anche a telefono in tasca) si è già al passo dopo
      case 'gd-warm-via': if (w && !m?.timer) s.esegui('guida-warm', () => { const fatto = azioni.warm(s, w.i); void azioni.warmGo(s, w.i); return fatto; }); break;
      case 'gd-warm': if (w && !m?.timer) s.esegui('guida-warm', () => azioni.warm(s, w.i)); break;
      case 'gd-warm-salta': warmSaltato = corrente(s).sessione?.id ?? ''; s.aptica.vibra('tap', 'tocco'); break;
      case 'gd-rampa': if (p && r) s.esegui('guida-rampa', () => azioni.rampaSpunta(s, p.exId, r.k)); break;
      // come chiudere la rampa nell'elenco: la stessa scelta, che lì si vede
      case 'gd-rampa-salta': if (p) { rampeManuali(s.ui).set(p.exId, false); s.aptica.vibra('tap', 'tocco'); s.router.invalida('ui'); } break;
      case 'gd-rir': {
        const v = Number(el.dataset['v']), exId = m?.rir.find((x) => x.exId === el.dataset['ex'])?.exId;
        if (exId && (v === 0 || v === 1 || v === 2 || v === 3)) s.esegui('guida-rir', () => azioni.rir(s, exId, v));
        break;
      }
      case 'gd-stretch-via': if (m?.stretch && !m.stretch.ok) s.esegui('guida-stretch', () => { const fatto = azioni.stretch(s); void azioni.stretchGo(s); return fatto; }); break;
      case 'gd-stretch': s.esegui('guida-stretch', () => azioni.stretch(s)); break;
      // la guida si chiude se QUESTA seduta si è chiusa (resta aperta solo se chiudiSeduta ha rifiutato: nessuna serie);
      // un'altra seduta in corso, per esempio un «Inizia» dato per sbaglio a un altro giorno, non la tiene aperta
      case 'gd-chiudi': {
        const id = corrente(s).sessione?.id;
        s.esegui('guida-chiudi', async () => {
          await azioni.chiudiSeduta(s);
          if (!s.archivio.stato.sessioni.some((x) => x.id === id && !x.chiusa)) api.chiudi();
        });
        break;
      }
      default: return;
    }
    disegna();
  }

  const api: Guida = {
    apri() {
      if (host) return;
      s.cassetto.chiudi();
      if (!doc.getElementById('cv-oro')) doc.body.insertAdjacentHTML('beforeend', CAVALLO_DEFS);
      host = doc.createElement('div');
      host.id = 'guidaHost';
      doc.body.appendChild(host);
      doc.body.classList.add('guida-aperta');
      delega(host, 'click', clic);
      ultima = '';
      disegna();
      tick = win.setInterval(disegna, 250);
    },
    chiudi() {
      if (!host) return;
      if (tick !== null) win.clearInterval(tick);
      tick = null;
      host.remove();
      host = null;
      foglio?.chiudi();
      foglio = null;
      doc.body.classList.remove('guida-aperta');
      s.router.invalida('ui');
    },
    aperta: () => host !== null,
    aggiorna: disegna,
    arrivo: () => modello()?.arrivo ?? null,
  };
  return api;
}
