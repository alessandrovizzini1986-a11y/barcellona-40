/* Cronometro dei blocchi EMOM e AMRAP sulla vista Allenamento (Scheda 3). Il conto è in dominio/blocco.ts (puro, dallo
   stato salvato in CHIAVI_LS.blocco); qui il guscio: pannello a tutto schermo nel foglio, voce e vibrazione ai cambi di
   minuto e negli ultimi secondi, serie segnate con azioni.segnaDaBlocco (passa da s.esegui, C-03).
   - EMOM: a ogni inizio minuto «Minuto 3 di 8: alzate laterali, 7 ripetizioni»; a ogni minuto finito la sua serie si
     segna fatta coi valori proposti (si correggono dopo dal cassetto, come sempre).
   - AMRAP: conto alla rovescia, «+1 round» (+ripRound ripetizioni), −1/+1; avvisi a 1 minuto e a 10 secondi; a fine tempo
     (o con «Termina e salva») le ripetizioni contate vanno nella serie a max.
   - «Riduci» chiude il pannello e il blocco continua (la card mostra «Riapri»); un ricaricamento lo riprende.
   - Mentre un blocco corre, il recupero non parte e lo schermo resta acceso (allenamento.rtInCorsa lo conta). */
import type { EsercizioPiatto, Servizi } from '../../types.ts';
import { saltato } from '../../dominio/giorno.ts';
import { CHIAVI_LS } from '../../costanti.ts';
import { annota, tenta } from '../../errori/diagnostica.ts';
import {
  bloccoSalvato, daSegnare, finito, minutiPassati, restanteMs, segnaliTra, serieDelMinuto, tempo, type StatoBlocco,
} from '../../dominio/blocco.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { esc, grezzo } from '../dom.ts';
import { segnaDaBlocco } from './azioni.ts';
import { corrente } from './modello.ts';

export interface ControlloBlocco {
  /** Avvia il blocco dell'esercizio (EMOM o AMRAP) sulla seduta del giorno mostrato. */
  avvia(exId: string): void;
  /** Riapre il pannello del blocco in corso. */
  apri(): void;
  inCorso(): StatoBlocco | null;
}

const TICK_MS = 250;


/** Primo indice di serie non fatta fra quelle previste (null se tutte fatte). */
function primaLibera(arr: readonly { fatta: boolean }[] | undefined, serie: number): number | null {
  for (let i = 0; i < serie; i++) if (!arr?.[i]?.fatta) return i;
  return null;
}

/** «5 rip», «7–9 rip», «max» dalla serie i del target. */
function ripDi(ex: EsercizioPiatto | undefined, i: number): string {
  const t = ex?.target[i] ?? ex?.target[ex.target.length - 1];
  if (!t || 'rt' in t) return '';
  if (t.max) return 'max';
  return String(t.rip ?? '') + (t.ripMax ? '–' + String(t.ripMax) : '') + ' rip';
}
const kgDi = (ex: EsercizioPiatto | undefined, i: number): string => {
  const t = ex?.target[i] ?? ex?.target[ex.target.length - 1];
  if (!t || 'rt' in t || t.kg == null || t.kg === 0) return '';
  return ' · ' + (ex?.doppio ? String(t.kg) + '+' + String(t.kg) : String(t.kg)) + ' kg';
};

export function creaControlloBlocco(s: Servizi, d: { win: Window; doc: Document; host: HTMLElement; storage: Storage | null }): ControlloBlocco {
  const { win, doc, storage } = d;
  let pannello: { chiudi(): void; el: HTMLElement } | null = null;
  let h: number | null = null;
  /** Ultimo istante già valutato per i segnali (non si ripetono). */
  let ultimo = Date.now();

  const leggi = (): StatoBlocco | null => bloccoSalvato(storage, s.adesso());
  const salva = (b: StatoBlocco): void => { tenta('blocco', () => { storage?.setItem(CHIAVI_LS.blocco, JSON.stringify(b)); }, 'avviso'); };
  const togli = (): void => { tenta('blocco', () => { storage?.removeItem(CHIAVI_LS.blocco); }, 'avviso'); };
  const esercizio = (b: StatoBlocco, exId: string): EsercizioPiatto | undefined =>
    s.contesto().schedaSettimana.giorni.find((g) => g.id === b.giorno)?.esercizi.find((e) => e.id === exId);
  const nome = (b: StatoBlocco, exId: string): string => esercizio(b, exId)?.nome ?? s.cat.defById(exId)?.n ?? exId;

  const parla = (t: string): void => { s.voce.parla(t); };

  function segna(b: StatoBlocco, exId: string, i: number, reps: number | null): void {
    s.esegui('blocco', () => segnaDaBlocco(s, b.giorno, exId, i, reps));
  }

  /** Il corpo del pannello (rifatto a ogni tick: pochi nodi). */
  function corpo(b: StatoBlocco, ora: number): string {
    const rest = restanteMs(b, ora);
    if (b.tipo === 'emom') {
      const m = Math.min(minutiPassati(b, ora), b.min - 1), ora1 = serieDelMinuto(b, m), poi = m + 1 < b.min ? serieDelMinuto(b, m + 1) : null;
      const exOra = esercizio(b, ora1.exId), exPoi = poi ? esercizio(b, poi.exId) : undefined;
      return '<div class="blk" data-tipo="emom">' +
        '<div class="blk-et">EMOM · minuto <b>' + String(m + 1) + '</b> di ' + String(b.min) + '</div>' +
        '<div class="blk-tempo tnum" aria-live="off">' + tempo(rest) + '</div>' +
        '<div class="blk-bar"><i style="--blk-p:' + (1 - rest / 60_000).toFixed(3) + '"></i></div>' +
        '<div class="blk-ora"><b>' + esc(nome(b, ora1.exId)) + '</b><span>' + esc(ripDi(exOra, ora1.i) + kgDi(exOra, ora1.i)) + '</span></div>' +
        (poi ? '<div class="blk-poi">Poi: ' + esc(nome(b, poi.exId)) + ' · ' + esc(ripDi(exPoi, poi.i)) + '</div>' : '<div class="blk-poi">Ultimo minuto</div>') +
        '<p class="muted blk-nota">A ogni minuto finito la serie si segna da sola: i valori si correggono dopo, nella riga.</p>' +
        '<div class="blk-azioni"><button type="button" class="btn" data-a="bl-riduci">Riduci</button>' +
        '<button type="button" class="btn" data-a="bl-termina">Termina</button></div></div>';
    }
    return '<div class="blk" data-tipo="amrap">' +
      '<div class="blk-et">AMRAP · ' + String(b.min) + '′ · ' + esc(nome(b, b.ex[0] ?? '')) + '</div>' +
      '<div class="blk-tempo tnum" aria-live="off">' + tempo(rest) + '</div>' +
      '<div class="blk-bar"><i style="--blk-p:' + (1 - rest / (b.min * 60_000)).toFixed(3) + '"></i></div>' +
      '<div class="blk-conto"><b class="tnum" aria-live="polite">' + String(b.rip) + '</b><span>ripetizioni' +
      (b.ripRound > 1 ? ' · ' + String(Math.floor(b.rip / b.ripRound)) + ' round' : '') + '</span></div>' +
      '<button type="button" class="btn pri blk-round" data-a="bl-round">+1 round' + (b.ripRound > 1 ? ' (+' + String(b.ripRound) + ' rip)' : '') + '</button>' +
      '<div class="blk-azioni"><button type="button" class="btn" data-a="bl-meno">−1 rip</button>' +
      '<button type="button" class="btn" data-a="bl-piu">+1 rip</button></div>' +
      '<div class="blk-azioni"><button type="button" class="btn" data-a="bl-riduci">Riduci</button>' +
      '<button type="button" class="btn" data-a="bl-termina">Termina e salva</button></div></div>';
  }

  /** Pillola fissa sopra la nav quando il pannello è ridotto: tempo che corre e tocco per riaprire (audit del 01/12:
   *  dopo «Riduci» il conto spariva dalla vista). */
  let pillola: HTMLButtonElement | null = null;
  function aggiornaPillola(b: StatoBlocco | null): void {
    if (!b || pannello) {
      if (pillola) pillola.hidden = true;
      return;
    }
    if (!pillola) {
      pillola = doc.createElement('button');
      pillola.type = 'button';
      pillola.className = 'blk-pillola';
      pillola.addEventListener('click', () => { apriPannello(); });
      doc.body.appendChild(pillola);
    }
    pillola.hidden = false;
    const ora = s.adesso();
    const testoP = b.tipo === 'emom'
      ? '⏱ EMOM · minuto ' + String(Math.min(minutiPassati(b, ora), b.min - 1) + 1) + '/' + String(b.min) + ' · ' + tempo(restanteMs(b, ora))
      : '⏱ AMRAP · ' + tempo(restanteMs(b, ora)) + ' · ' + String(b.rip) + ' rip';
    if (pillola.textContent !== testoP) pillola.textContent = testoP;
    pillola.setAttribute('aria-label', 'Riapri il cronometro: ' + testoP.replace('⏱ ', ''));
    // sopra la Focus Bar se c'è, altrimenti sopra la nav
    const fb = doc.getElementById('focus-bar'), nav = doc.querySelector('nav.tabs');
    const sopra = fb && !fb.hidden && fb.getBoundingClientRect().height > 0 ? fb : nav;
    const cima = sopra ? sopra.getBoundingClientRect().top : win.innerHeight;
    pillola.style.bottom = String(Math.max(16, Math.round(win.innerHeight - cima + 12))) + 'px';
  }

  function disegna(b: StatoBlocco | null): void {
    aggiornaPillola(b);
    if (!pannello) return;
    if (!b) { pannello.chiudi(); return; }
    const c = pannello.el.querySelector('.pan .blk-host');
    if (c) c.innerHTML = corpo(b, s.adesso());
  }

  /** Fine del blocco: le serie, i segnali e la chiave tolta. */
  function chiudiBlocco(b: StatoBlocco, salvaAmrap: boolean): void {
    togli();
    if (b.tipo === 'amrap') {
      if (salvaAmrap) {
        segna(b, b.ex[0] ?? '', b.idx[0] ?? 0, b.rip);
        s.toast('AMRAP finito: ' + String(b.rip) + (b.rip === 1 ? ' ripetizione segnata' : ' ripetizioni segnate'), 'good');
      }
    } else {
      s.toast('EMOM finito: ' + String(b.segnati) + (b.segnati === 1 ? ' serie segnata' : ' serie segnate'), 'good');
    }
    pannello?.chiudi();
    s.schermo.aggiorna();
    s.router.invalida('ui');
  }

  function tick(): void {
    if (h !== null) win.clearTimeout(h);
    h = null;
    const b0 = leggi();
    if (!b0) { disegna(null); return; }
    const ora = s.adesso();
    let b = b0;
    // serie dei minuti finiti (anche quelli passati a pagina nascosta)
    const nuove = daSegnare(b, ora);
    for (const x of nuove) segna(b, x.exId, x.i, null);
    if (nuove.length) {
      b = { ...b, segnati: b.segnati + nuove.length };
      salva(b);
    }
    for (const e of segnaliTra(b, ultimo, ora)) {
      if (e.k === 'minuto') {
        const x = serieDelMinuto(b, e.m), ex = esercizio(b, x.exId);
        s.aptica.vibra('serie', 'sistema');
        parla('Minuto ' + String(e.m + 1) + ': ' + nome(b, x.exId) + ', ' + ripDi(ex, x.i).replace('rip', 'ripetizioni'));
      } else if (e.k === 'avviso') {
        s.aptica.vibra('tap', 'sistema');
        parla(e.sec === 60 ? 'Un minuto' : 'Dieci secondi');
      } else {
        s.aptica.vibra('esercizio', 'sistema');
        parla(b.tipo === 'amrap' ? 'Tempo! ' + String(b.rip) + ' ripetizioni' : 'Fine EMOM');
      }
    }
    ultimo = ora;
    if (finito(b, ora)) { chiudiBlocco(b, true); return; }
    disegna(b);
    if (doc.visibilityState === 'visible') h = win.setTimeout(tick, TICK_MS);
  }

  function apriPannello(): void {
    const b = leggi();
    if (!b) return;
    pannello = apriFoglio(d.host, {
      titolo: b.tipo === 'emom' ? 'Cronometro EMOM' : 'Cronometro AMRAP', corpo: grezzo('<div class="blk-host"></div>'),
      classe: 'blocco', chiudiSfondo: false, onChiudi: () => { pannello = null; aggiornaPillola(leggi()); s.router.invalida('ui'); },
    });
    pannello.el.addEventListener('click', (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-a]') : null;
      if (!el) return;
      const a = el.dataset['a'];
      const cur = leggi();
      if (!cur) { pannello?.chiudi(); return; }
      s.schermo.tocco();
      if (a === 'bl-riduci') { pannello?.chiudi(); return; }
      if (a === 'bl-termina') {
        const domanda = cur.tipo === 'amrap' ? 'Fermare l\'AMRAP e salvare ' + String(cur.rip) + (cur.rip === 1 ? ' ripetizione?' : ' ripetizioni?')
          : 'Fermare l\'EMOM? Quello che hai fatto nei minuti finiti resta segnato.';
        if (!s.conferma(domanda)) return;
        chiudiBlocco(cur, true);
        return;
      }
      if (cur.tipo !== 'amrap') return;
      const delta = a === 'bl-round' ? cur.ripRound : a === 'bl-piu' ? 1 : a === 'bl-meno' ? -1 : 0;
      if (!delta) return;
      const b = { ...cur, rip: Math.max(0, cur.rip + delta) };
      salva(b);
      s.aptica.vibra('tap', 'tocco');
      disegna(b);
    });
    tick();
  }

  doc.addEventListener('visibilitychange', () => { if (leggi()) tick(); });

  const api: ControlloBlocco = {
    avvia(exId) {
      if (api.inCorso()) { apriPannello(); return; }
      const c = corrente(s), g = c.giorno, ex = g?.esercizi.find((e) => e.id === exId), def = s.cat.defById(exId);
      const bd = def?.blocco, w = c.ctx.settimana;
      if (!g || !ex || !bd) return;
      const ids = [exId];
      if (bd.alterna) {
        const partner = g.esercizi.find((e) => e.ss === ex.ss && e.ssPos === 2);
        if (partner && !saltato(c.sessione, partner.id)) ids.push(partner.id);   // saltato: solo i minuti di questo
      }
      const idx: number[] = [];
      for (const id of ids) {
        const e = g.esercizi.find((x) => x.id === id);
        const i = e ? primaLibera(c.sessione?.esercizi[id], e.serie) : null;
        if (i === null) { s.toast('Serie già tutte fatte: niente da cronometrare', 'warn'); return; }
        idx.push(i);
      }
      const minW = bd.min[w - 1] ?? bd.min[bd.min.length - 1] ?? 1;
      let min = minW;
      if (bd.tipo === 'emom') {
        // ripartendo a metà si fanno solo i minuti delle serie che restano
        const resti = ids.map((id, k) => (g.esercizi.find((x) => x.id === id)?.serie ?? 0) - (idx[k] ?? 0));
        min = Math.min(minW, ids.length * Math.min(...resti));
      }
      const b: StatoBlocco = {
        v: 1, tipo: bd.tipo, giorno: g.id, data: c.ctx.oggi, ex: ids, idx, inizio: s.adesso(), min,
        ripRound: bd.ripRound?.[w - 1] ?? 1, rip: 0, segnati: 0,
      };
      if (s.motore.attivo()) s.motore.ferma();             // il ritmo lo dà il cronometro, non il recupero
      s.voce.sblocca();
      salva(b);
      ultimo = b.inizio;
      s.aptica.vibra('serie', 'tocco');
      const primo = serieDelMinuto(b, 0);
      parla(b.tipo === 'emom'
        ? 'Via! EMOM ' + String(min) + ' minuti. ' + nome(b, primo.exId) + ', ' + ripDi(esercizio(b, primo.exId), primo.i).replace('rip', 'ripetizioni')
        : 'Via! AMRAP ' + String(min) + ' minuti');
      s.schermo.tocco();
      s.schermo.aggiorna();
      apriPannello();
      s.router.invalida('ui');
    },
    apri: apriPannello,
    inCorso: leggi,
  };

  // un blocco rimasto aperto (ricaricamento, crash): si riprende col pannello
  if (leggi()) {
    win.setTimeout(() => {
      try { apriPannello(); } catch (e) { annota('errore', 'blocco', e); }
    }, 0);
  }
  return api;
}
