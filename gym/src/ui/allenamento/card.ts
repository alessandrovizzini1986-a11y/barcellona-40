/* Card di un esercizio e lista del giorno (INV-074, 076, 077, 080…084, r.2253–2344): pure. Le card chiuse
   (`.chiuso`) non contengono le righe delle serie (§4.6). Le zone [data-z] sono le parti che un aggiornamento mirato
   riscrive senza toccare la lista (vista.aggiorna). Testi ereditati col punto (INV-047). */
import { esc } from '../dom.ts';
import { colorEx } from '../colori.ts';
import { ringSVG } from '../componenti/anello.ts';
import { figuraSVG } from '../componenti/figure.ts';
import type { BloccoDef, Figure, Servizi } from '../../types.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { bloccoSalvato, type StatoBlocco } from '../../dominio/blocco.ts';
import type { ModelloCard } from './modello.ts';
import { rampaHtml } from './rampa.ts';
import { intestazioneColonne, nomeLato, rigaSerie } from './riga-serie.ts';
import { cardRT } from './rt.ts';

/** Ciò che il modello puro non sa: plank in corso (motore) e schermo acceso disponibile (bp-2 §7.4). */
export interface Ambiente {
  readonly plankInCorso: string | null; readonly schermoSupportato: boolean; readonly fig: Figure;
  /** Cronometro EMOM/AMRAP (Scheda 3): il blocco dell'esercizio nel catalogo e quello in corso (CHIAVI_LS.blocco). */
  readonly blocco?: { readonly def: (exId: string) => BloccoDef | null; readonly inCorso: StatoBlocco | null };
}

/** Letture (mai scritture) di motore, schermo e catalogo per il disegno. */
export function ambienteDi(s: Pick<Servizi, 'motore' | 'schermo' | 'cat'>): Ambiente {
  const t = s.motore.stato();
  const plank = t && (t.tipo === 'plank' || t.modo === 'plank') ? t.exId ?? null : null;
  return {
    plankInCorso: plank, schermoSupportato: s.schermo.stato() !== 'non-supportato', fig: s.cat.fig,
    blocco: {
      def: (exId) => s.cat.defById(exId)?.blocco ?? null,
      inCorso: bloccoSalvato(tenta('blocco', () => globalThis.localStorage) ?? null, Date.now()),
    },
  };
}

/** Il bottone del cronometro EMOM/AMRAP sulla card (Scheda 3): «⏱ Avvia EMOM 8′ · …» o «⏱ Riapri il cronometro · 3:12». */
export function rigaBlocco(c: ModelloCard, a: Ambiente): string {
  const bd = a.blocco?.def(c.ex.id);
  if (!bd || c.finito) return '';
  const corre = a.blocco?.inCorso ?? null;
  const min = bd.min[c.settimana - 1] ?? bd.min[bd.min.length - 1] ?? 0;
  let testoBtn: string, spiega: string;
  if (corre && corre.ex.includes(c.ex.id)) {
    testoBtn = '⏱ Riapri il cronometro';
    spiega = 'Il blocco sta andando: le serie si segnano da sole.';
  } else if (bd.tipo === 'emom') {
    testoBtn = '⏱ Avvia EMOM ' + String(min) + '′';
    spiega = (bd.alterna ? 'Minuti alternati col secondo esercizio del superset. ' : 'Una serie a ogni inizio minuto. ') +
      'Voce e vibrazione a ogni minuto; a minuto finito la serie si segna da sola.';
  } else {
    const r = bd.ripRound?.[c.settimana - 1] ?? 1;
    testoBtn = '⏱ Avvia AMRAP ' + String(min) + '′';
    spiega = 'Conto alla rovescia: tocca «+1 round» (' + String(r) + (r === 1 ? ' ripetizione' : ' ripetizioni') +
      ') a ogni giro; a fine tempo il totale va nella serie.';
  }
  return '<div class="plankrow bloccorow"><button class="btn pri" data-a="blocco" data-ex="' + esc(c.ex.id) + '">' + esc(testoBtn) +
    '</button><span class="muted">' + esc(spiega) + (a.schermoSupportato ? ' Lo schermo resta acceso.' : '') + '</span></div>';
}

export function titoloCard(c: ModelloCard): string {
  return esc(c.ex.nome) + (c.record ? '<span class="prbadge">RECORD</span>' : '') + (c.pt ? '<span class="ptbadge">PT</span>' : '');
}

/** INV-076: «N giri»/«N serie» · «→ recTxt» o «rec recTxt» · gruppo · «kg a mano». */
export function rigaTarget(c: ModelloCard): string {
  const e = c.ex;
  return (e.ss ? String(e.serie) + ' giri' : c.lati ? String(e.serie / 2) + ' serie per lato' : String(e.serie) + ' serie') + ' · ' +
    (e.ssPos === 1 ? '→ ' + e.recTxt : 'rec ' + (e.recTxt || String(e.rec) + 's')) + ' · ' + c.gruppo + (e.perMano ? ' · kg a mano' : '');
}

/** INV-076: riga attrezzo «🏋️ …» con « · kg per lato|mano», « · una gamba|un braccio alla volta». */
export function rigaAttrezzo(c: ModelloCard): string {
  const e = c.ex;
  if (!e.attrezzo) return '';
  return '🏋️ ' + e.attrezzo + (e.doppio ? ' · kg per ' + e.doppio : '') +
    (e.uni ? ' · ' + (e.uni === 'gamba' ? 'una gamba' : 'un braccio') + ' alla volta' : '');
}

/** INV-126: «▶ Avvia serie N · S"» o «■ Ferma il plank», con la nota. */
export function rigaPlank(c: ModelloCard, a: Ambiente): string {
  if (!c.plank) return rigaBlocco(c, a);
  const inCorso = a.plankInCorso === c.ex.id;
  return '<div class="plankrow"><button class="btn pri" data-a="plank">' +
    (inCorso ? '■ Ferma il plank' : '▶ Avvia ' + (c.lati ? nomeLato(c.plank.idx) : 'serie ' + String(c.plank.idx + 1)) + ' · ' +
      String(c.plank.sec) + '"') + '</button>' +
    '<span class="muted">Parte il countdown: a fine tempo vibra e segna la serie da sola.' + (a.schermoSupportato ? ' Lo schermo resta acceso.' : '') +
    '</span></div>';
}

/** INV-110: «Quante ne avevi ancora?» con 0, 1, 2, 3+. */
export function rigaRir(c: ModelloCard): string {
  if (!c.rir) return '';
  return '<div class="rirrow"><span>Quante ne avevi ancora?<i>nell\'ultima serie · 0 = cedimento</i></span>' +
    ([0, 1, 2, 3] as const).map((v) => '<button data-a="rir" data-v="' + String(v) + '" class="' + (c.rir?.v === v ? 'on' : '') +
      '" aria-pressed="' + String(c.rir?.v === v) + '" aria-label="Riserva ' + String(v) + '">' + (v === 3 ? '3+' : String(v)) + '</button>').join('') +
    '</div>';
}

/** D-1 di bp-4 (la volta scorsa è ora sulla riga): restano «record X kg» e «max N rip». */
export function rigaUltima(c: ModelloCard): string {
  if (!c.ultima) return '';
  const parti: string[] = [];
  if (c.ultima.record !== null) parti.push('<b>record</b> ' + esc(c.ultima.record) + ' kg');
  if (c.ultima.max !== null) parti.push('<b>max</b> ' + String(c.ultima.max) + ' rip');
  return '<div class="lastrow">' + parti.join('   ·   ') + '</div>';
}

/** Il corpo della card aperta: rampa, colonne, righe, plank, regola, target, record, RIR (INV-081). */
export function corpoCard(c: ModelloCard, a: Ambiente): string {
  const e = c.ex;
  return '<div data-z="rampa">' + rampaHtml(c.rampa) + '</div>' +
    intestazioneColonne(e) + c.righe.map(rigaSerie).join('') +
    '<div data-z="plank">' + rigaPlank(c, a) + '</div>' +
    (e.regola ? '<div class="regola"><b>📈 Regola del trainer</b> · ' + esc(e.regola) + '<span data-z="prog">' + c.progHtml + '</span></div>' : '') +
    '<div class="tgline">Target settimana ' + String(c.settimana) + ' · ' + esc(c.target) + '</div>' +
    '<div data-z="ultima">' + rigaUltima(c) + '</div>' +
    '<div data-z="rir">' + rigaRir(c) + '</div>' + rigaSalta(c);
}

/** 11/12: «⏭ Salto questo esercizio» (la voce e la Focus Bar lo passano) e il ritorno «↩ Lo faccio comunque». Non su un
 *  esercizio già finito. */
export function rigaSalta(c: ModelloCard): string {
  if (c.finito) return '';
  return '<div class="saltarow"><button class="btn salta" data-a="salta" data-ex="' + esc(c.ex.id) + '">' +
    (c.saltato ? '↩ Lo faccio comunque' : '⏭ Salto questo esercizio') + '</button></div>';
}

/** INV-076. Classi: exdone, active, chiuso; colore --exc per esercizio (INV-085). */
export function cardEsercizio(c: ModelloCard, a: Ambiente): string {
  if (c.rt) return cardRT(c);
  const e = c.ex;
  const att = rigaAttrezzo(c);
  const bottone = e.fig ? '<button class="figbtn" data-a="come" data-ex="' + esc(e.id) + '" aria-label="Come si fa">' + figuraSVG(e.id, a.fig) + '</button>'
    : e.desc ? '<button class="howbtn" data-a="come" data-ex="' + esc(e.id) + '" aria-label="Come si fa">📖</button>' : '';
  return '<article class="card ex' + (c.finito ? ' exdone' : '') + (c.attivo ? ' active' : '') + (c.aperto ? '' : ' chiuso') + (c.saltato ? ' saltato' : '') +
    '" data-ex="' + esc(e.id) + '" style="--exc:' + colorEx(e.id) + '">' +
    '<div class="head" data-a="testa"><div class="miniring" data-z="anello">' + ringSVG(e.serie ? c.fatte / e.serie : 0, 38) +
    '<i>' + String(c.fatte) + '/' + String(e.serie) + '</i></div>' +
    '<div class="grow"><h3 data-z="titolo">' + titoloCard(c) + '</h3><div class="tgt tnum">' + esc(rigaTarget(c)) + '</div>' +
    (att ? '<div class="att">' + esc(att) + '</div>' : '') + (e.modo ? '<div class="modo">⏱ ' + esc(e.modo) + '</div>' : '') +
    '<div class="sum tnum" data-z="sum">' + esc(c.sommario) + '</div></div>' +
    '<span class="chev" aria-hidden="true"></span>' +
    '<button class="focusbtn" data-a="focus" data-ex="' + esc(e.id) + '" aria-label="Modalità trainer">🔍</button>' + bottone + '</div>' +
    (c.aperto ? corpoCard(c, a) : '') + '</article>';
}

/** INV-082: le due card del superset dentro «⇄ Superset · N giri» con «nessuna pausa tra i due · rec …»;
 *  INV-084: giorno senza esercizi. */
export function listaHtml(card: readonly ModelloCard[], a: Ambiente): string {
  if (!card.length) {
    return '<div class="empty"><span class="big">🗒️</span>Nessun esercizio in questo giorno.<br>Aggiungili dalla tab <b>Scheda</b>.</div>';
  }
  let h = '';
  for (let k = 0; k < card.length; k++) {
    const c = card[k], b = card[k + 1];
    if (!c) continue;
    if (c.ex.ssPos === 1 && b && b.ex.ss === c.ex.ss) {
      h += '<div class="ssgroup" data-ss="' + esc(c.ex.ss) + '"><div class="sshead">⇄ Superset · ' + String(c.ex.giri) +
        ' giri <span>nessuna pausa tra i due · rec ' + esc(c.ex.ssRecTxt) + '</span></div>' + cardEsercizio(c, a) + cardEsercizio(b, a) + '</div>';
      k++;
      continue;
    }
    h += cardEsercizio(c, a);
  }
  return h;
}
