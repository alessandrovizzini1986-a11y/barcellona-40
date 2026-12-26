/* Focus Bar di recupero: stato e markup puri (contratto §3.11, bp-3 §8.2/§8.4 con i tempi di bp-2 §8–§9).
   Sostituisce #timerbar della 1.0 (r.1005–1014, r.2806–2854): stesso anello r 24 (circonferenza 150,8), «VAI!» o
   «VAI / CAVALLO», «tieni la posizione»; «−15»/«+15» al posto di «+30s» (D-10). La finestra dei 10 s dopo lo scadere
   la tiene il motore (P05): dopo, la barra riceve timer(null) e torna «seduta». */
import type {
  EpochMs, GiornoPiatto, InfoTimerVisibile, ModoApp, Sessione, StatoSchermo, TipoTimer,
} from '../../types.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { esc } from '../dom.ts';
import { testo } from '../testi.ts';

export type StatoFocusBar =
  | { tipo: 'nascosta' }
  | { tipo: 'seduta'; minuti: number; fatte: number; tot: number; prossima: string | null }
  | { tipo: 'recupero'; info: InfoTimerVisibile; prossima: string | null }
  | { tipo: 'scaduto'; info: InfoTimerVisibile; prossima: string | null }
  | { tipo: 'plank'; info: InfoTimerVisibile }
  | { tipo: 'rt'; secondi: number; label: string };

/** Precedenze di bp-3 §8.2: trainer → nascosta; cassetto aperto → nascosta (il conto va nella testata del cassetto);
 *  plank → plank; timer in corso → recupero (anche rampa, riscaldamento, stretching); scaduto → scaduto; RT in corsa →
 *  rt; seduta in corso (C-16: `sessione` è quella di sedutaInCorso(), mai una dimenticata) → seduta; altrimenti
 *  nascosta. */
export function statoFocusBar(i: { modo: ModoApp; sessione: Sessione | null; giorno: GiornoPiatto | null; timer: InfoTimerVisibile | null;
  rt: { label: string; secondi: number } | null; adesso: EpochMs; prossima: string | null; cassettoAperto: boolean }): StatoFocusBar {
  if (i.modo === 'trainer' || i.cassettoAperto) return { tipo: 'nascosta' };
  const t = i.timer;
  if (t) {
    if (t.tipo === 'plank') return { tipo: 'plank', info: t };
    return t.scaduto ? { tipo: 'scaduto', info: t, prossima: i.prossima } : { tipo: 'recupero', info: t, prossima: i.prossima };
  }
  if (i.rt) return { tipo: 'rt', secondi: i.rt.secondi, label: i.rt.label };
  if (i.sessione && !i.sessione.chiusa && i.giorno) {
    const inizio = i.sessione.inizio ?? i.sessione.ancora ?? i.adesso;
    return {
      tipo: 'seduta',
      minuti: Math.max(0, Math.round((i.adesso - inizio) / 60000)),       // come «N′ in corso» (r.2221)
      fatte: statSessione(i.sessione).serie,
      tot: i.giorno.esercizi.reduce((n, e) => n + e.serie, 0),           // r.2219
      prossima: i.prossima,
    };
  }
  return { tipo: 'nascosta' };
}

/** 'm:ss' con i secondi arrotondati per eccesso (INV-121, r.2843). */
export function testoMss(ms: number): string {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return String(Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
}

/** «Recupero, 2 minuti e 30 secondi» (annuncio all'avvio, bp-3 §8.5): il tempo che resta, con i secondi per eccesso
 *  come il conto a schermo (testoMss), così voce e cifre dicono la stessa cosa. */
export function testoDurata(ms: number): string {
  const s = Math.ceil(Math.max(0, ms) / 1000), m = Math.floor(s / 60), r = s % 60;
  const min = m === 1 ? '1 minuto' : String(m) + ' minuti';
  const sec = r === 1 ? '1 secondo' : String(r) + ' secondi';
  return m && r ? min + ' e ' + sec : m ? min : sec;
}

const CIRC = 2 * Math.PI * 24;                      // r.2846: anello r 24, 150,8

const SOTTO: Readonly<Record<'recupero' | 'scaduto' | 'plank' | 'rt', string>> = {
  recupero: 'riposa, poi la prossima serie',        // r.2844
  scaduto: 'recupero finito',                       // r.2814
  plank: 'tieni la posizione',                      // r.2845
  rt: 'cronometro RT in corsa',
};
const SERVE_TOCCO = 'Tocca lo schermo per tenerlo acceso';   // bp-2 §7.4

/** Titolo del recupero: «Recupero · {label}» (bp-3 §15), salvo etichette che lo dicono già («Giro 2 fatto ·
 *  recupero») e i timer che non sono un recupero (rampa, riscaldamento, stretching), che mostrano la loro etichetta. */
function titoloTimer(tipo: TipoTimer, label: string): string {
  if (tipo === 'plank') return '⏱️ ' + label;                       // r.2810
  return tipo === 'recupero' && !/recupero/i.test(label) ? testo('fb.recupero', { label }) : label;
}

/** Titolo e seconda riga di un timer in corso come li scrive la barra, per chi li mostra fuori dalla pagina (la
 *  notifica col conto alla rovescia dell'app Android). */
export function testiTimer(tipo: TipoTimer, label: string, prossima: string | null): { titolo: string; testo: string } {
  return {
    titolo: titoloTimer(tipo, label),
    testo: tipo === 'plank' ? SOTTO.plank : prossima === null ? '' : testo('fb.prossima', { testoProssima: prossima }),
  };
}

/** Le parti che cambiano a ogni secondo; tutto il resto dipende da `formaFocusBar`. */
export interface PartiFocusBar {
  classe: string;
  /** HTML sicuro (cifre o «VAI<i>CAVALLO</i>») */
  tempo: string;
  titolo: string;
  sotto: string;
  prossima: string | null;
  offset: string;
  bottoni: boolean;
  /** «−15» non ha effetto a timer scaduto (bp-2 §8.2) */
  menoAttivo: boolean;
  sole: boolean;
  /** Barra di avanzamento sul bordo basso (SPEC Forge §4.7): la frazione al PROSSIMO tick del motore e i ms che mancano
   *  a quel tick. La transizione CSS lineare (transform: composita, 60 fps senza JS per fotogramma) ci arriva proprio
   *  quando arriva il tick, così la barra non resta indietro di un secondo. 0 ms: salto senza transizione. */
  barra: number;
  barraMs: number;
}

/** Il motore ticca ai secondi interi del conto (restanteMs % 1000): da qui al prossimo tick mancano `ms`, e a quel tick
 *  resterà (restanteMs − ms) / totMs. */
function barraTimer(info: InfoTimerVisibile): { barra: number; barraMs: number } {
  const ms = Math.round(Math.max(0, info.restanteMs)) % 1000 || 1000;
  const barra = info.totMs > 0 ? Math.min(1, Math.max(0, (info.restanteMs - ms) / info.totMs)) : 0;
  return { barra, barraMs: ms };
}

export function partiFocusBar(st: Exclude<StatoFocusBar, { tipo: 'nascosta' }>, schermo: StatoSchermo): PartiFocusBar {
  const sole = schermo === 'attivo';
  const prossima = (p: string | null): string | null => (p === null ? null : testo('fb.prossima', { testoProssima: p }));
  const sotto = (base: string): string => (schermo === 'serve-tocco' ? SERVE_TOCCO : base);
  // con «Tocca lo schermo…» il sotto-titolo si vede (riga 2, al posto di «Prossima»): nei timer gli altri sono solo per i
  // lettori di schermo (SPEC Forge §4.7), questo è l'unico avviso che lo schermo si può spegnere (bp-2 §7.4)
  const tocca = schermo === 'serve-tocco' ? ' fb--tocca' : '';
  switch (st.tipo) {
    case 'seduta': {
      const pct = st.tot > 0 ? Math.min(1, st.fatte / st.tot) : 0;
      return { classe: 'fb fb--seduta', tempo: String(st.minuti) + '′', titolo: testo('fb.seduta', { min: st.minuti, fatte: st.fatte, tot: st.tot }),
        sotto: '', prossima: prossima(st.prossima), offset: (CIRC * (1 - pct)).toFixed(1), bottoni: false, menoAttivo: false, sole,
        barra: pct, barraMs: 0 };
    }
    case 'recupero':
      return { classe: 'fb fb--recupero' + tocca, tempo: testoMss(st.info.restanteMs), titolo: titoloTimer(st.info.tipo, st.info.label),
        sotto: sotto(SOTTO.recupero), prossima: prossima(st.prossima), offset: (CIRC * (1 - st.info.frazione)).toFixed(1),
        bottoni: true, menoAttivo: true, sole, ...barraTimer(st.info) };
    case 'scaduto':
      return { classe: 'fb fb--scaduto' + (st.info.lampo ? ' lampo' : '') + tocca, tempo: st.info.cavallo ? 'VAI<i>CAVALLO</i>' : 'VAI!',
        titolo: titoloTimer(st.info.tipo, st.info.label), sotto: sotto(SOTTO.scaduto), prossima: prossima(st.prossima),
        offset: '0', bottoni: true, menoAttivo: false, sole, barra: 0, barraMs: 0 };
    case 'plank':
      return { classe: 'fb fb--plank' + tocca, tempo: testoMss(st.info.restanteMs), titolo: titoloTimer('plank', st.info.label),
        sotto: sotto(SOTTO.plank), prossima: null, offset: (CIRC * (1 - st.info.frazione)).toFixed(1), bottoni: true,
        menoAttivo: !st.info.scaduto, sole, ...barraTimer(st.info) };
    case 'rt':
      return { classe: 'fb fb--rt', tempo: testoMss(st.secondi * 1000), titolo: st.label, sotto: SOTTO.rt, prossima: null,
        offset: '0', bottoni: false, menoAttivo: false, sole, barra: 0, barraMs: 0 };
  }
}

/** Valore di transform della barra (4 decimali: a 520 px un decimillesimo è meno di un pixel). */
export function scalaBarra(f: number): string {
  return 'scaleX(' + f.toFixed(4) + ')';
}

/** Ciò che, se cambia, richiede di ridisegnare i nodi (non solo i testi): tipo, cavallo, bottoni, sole, prossima. */
export function formaFocusBar(st: StatoFocusBar, schermo: StatoSchermo): string {
  if (st.tipo === 'nascosta') return 'nascosta';
  const p = partiFocusBar(st, schermo);
  return [st.tipo, st.tipo === 'scaduto' && st.info.cavallo ? 'cavallo' : '', p.sole ? 'sole' : '',
    p.prossima === null ? '' : 'prossima', p.menoAttivo ? 'meno' : ''].join('|');
}

/** Markup di .fb dentro #focus-bar (§5.3): corpo [data-a=fb-vai] → s.allenamento.vaiAllaSerie(); −15/+15/✕ ≥ 44×44,
 *  insieme in .fb-btns (col testo ingrandito vanno a capo tutti e tre, sotto il conto); in coda la barra di avanzamento,
 *  decorativa (aria-hidden, non è un bottone: la riga 2 è «Prossima: …»). */
export function renderFocusBar(st: StatoFocusBar, schermo: StatoSchermo): string {
  if (st.tipo === 'nascosta') return '';
  const p = partiFocusBar(st, schermo);
  const c = CIRC.toFixed(1);
  return '<div class="' + p.classe + '" role="group" aria-label="Recupero e prossima serie">' +
    '<button class="fb-corpo" data-a="fb-vai"' + (p.prossima === null ? '' : ' aria-describedby="fb-prossima"') + '>' +
      '<span class="fb-anello"><svg viewBox="0 0 56 56" aria-hidden="true"><circle class="bgc" cx="28" cy="28" r="24"/>' +
        '<circle class="fg" cx="28" cy="28" r="24" stroke-dasharray="' + c + '" stroke-dashoffset="' + p.offset + '"/></svg>' +
        // fb-tempo è il conto del timer (o il cronometro RT): in «seduta» al centro ci sono i minuti, senza testid
        '<b class="fb-tempo tnum"' + (st.tipo === 'seduta' ? '' : ' data-testid="fb-tempo"') + '>' + p.tempo + '</b>' +
        (p.sole ? '<span class="fb-sole" role="img" aria-label="Schermo acceso">☀</span>' : '') + '</span>' +
      '<span class="fb-testi"><b class="fb-titolo" data-testid="fb-titolo">' + esc(p.titolo) + '</b>' +
        (p.sotto ? '<span class="fb-sotto">' + esc(p.sotto) + '</span>' : '') +
        (p.prossima === null ? '' : '<span class="fb-prossima" id="fb-prossima" data-testid="fb-prossima">' + esc(p.prossima) + '</span>') +
      '</span>' +
    '</button>' +
    (p.bottoni
      ? '<span class="fb-btns">' +
        '<button class="fb-btn tnum" data-a="fb-meno15" aria-label="Meno 15 secondi"' + (p.menoAttivo ? '' : ' disabled') + '>−15</button>' +
        '<button class="fb-btn tnum" data-a="fb-piu15" aria-label="Più 15 secondi">+15</button>' +
        '<button class="fb-btn" data-a="fb-stop" aria-label="Chiudi il recupero">✕</button></span>'
      : '') +
    '<span class="fb-barra" aria-hidden="true"><i style="transform:' + scalaBarra(p.barra) + '"></i></span>' +
    '</div>';
}
