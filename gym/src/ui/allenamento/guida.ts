/* «Una serie alla volta» (IronHorse 3, passo 2 del 22/12): la seduta a tutto schermo. Una sola cosa per volta: la serie
   da fare col carico scritto enorme e un bottone; poi il recupero con l'anello; alla fine il riepilogo. Non ha regole
   sue: la prossima serie è quella di dominio/prossima.ts, «Fatta» è spuntaSerie, il recupero è il timer del motore, il
   percorso in alto e l'ora d'arrivo sono quelli di percorso.ts. Chi preferisce l'elenco lo ritrova con «Elenco».
   L'unico colore è l'alone (--aura): ambra = lavora, ciano = recupera, verde = fatto. */
import type { BloccoDef, EpochMs, ProssimaSerie, Servizi } from '../../types.ts';
import { CHIAVI_LS } from '../../costanti.ts';
import { bloccoSalvato } from '../../dominio/blocco.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { nomeLato, prossimaSerie } from '../../dominio/prossima.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { CAVALLO_DEFS, CAVALLO_SVG } from '../componenti/cavallo.ts';
import { $, delega, esc } from '../dom.ts';
import { fmtNum, fmtOra } from '../formato.ts';
import { azioni, spuntaSerie } from './azioni.ts';
import { corrente, costruisciModelloAllenamento } from './modello.ts';
import { modelloPercorso, type ModelloPercorso } from './percorso.ts';

export type StatoGuida = 'serie' | 'recupero' | 'tenuta' | 'fine';
export interface ModelloGuida {
  readonly stato: StatoGuida;
  readonly p: ProssimaSerie | null;
  readonly percorso: ModelloPercorso | null;
  /** Recupero o tenuta in corso: scadenza e durata totale in secondi. */
  readonly timer: { readonly fine: EpochMs; readonly tot: number } | null;
  /** Cronometro EMOM/AMRAP dell'esercizio: da avviare, in corso, o assente. */
  readonly blocco: { readonly def: BloccoDef; readonly corre: boolean; readonly min: number } | null;
  readonly prima: string; readonly poi: string;
  readonly serie: number; readonly minuti: number; readonly saltate: number;
}

export function modelloGuida(s: Servizi): ModelloGuida | null {
  const c = corrente(s), g = c.giorno;
  if (!g?.esercizi.length) return null;
  const ses = c.sessione, adesso = s.adesso();
  const p = prossimaSerie(s.dominio, c.ctx, g, ses);
  const percorso = modelloPercorso(s.dominio, costruisciModelloAllenamento(s), c.ctx.scheda.id, adesso);
  const t = s.motore.stato();
  const vivo = t && t.fine > adesso && t.esito === undefined ? { fine: t.fine, tot: t.tot } : null;
  const tenuta = vivo !== null && (t?.tipo === 'plank' || t?.modo === 'plank');
  const bd = p ? s.cat.defById(p.exId)?.blocco ?? null : null;
  const inCorso = bloccoSalvato(tenta('guida', () => globalThis.localStorage) ?? null, adesso);
  const w = c.ctx.settimana;
  const st = ses ? statSessione(ses) : { serie: 0, vol: 0 };
  return {
    stato: tenuta ? 'tenuta' : vivo ? 'recupero' : p ? 'serie' : 'fine',
    p, percorso, timer: vivo,
    blocco: bd && p ? { def: bd, corre: inCorso?.ex.includes(p.exId) === true, min: bd.min[w - 1] ?? bd.min.at(-1) ?? 0 } : null,
    prima: percorso?.passi[percorso.qui]?.testoPrima ?? '',
    // durante il recupero: stesso esercizio → solo carico e ripetizioni; esercizio nuovo → il suo nome
    poi: s.motore.stato()?.annuncio?.testo ?? (p ? (p.idx === 0 ? 'si cambia: ' + p.nome : testoBreve(p)) : ''),
    serie: st.serie, minuti: ses?.inizio ? Math.max(1, Math.round((adesso - ses.inizio) / 60000)) : 0,
    saltate: percorso?.passi.filter((x) => x.saltata).length ?? 0,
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

function testa(m: ModelloGuida): string {
  const arrivo = m.percorso && m.stato !== 'fine' ? 'arrivo previsto ' + fmtOra(m.percorso.arrivo) : '';
  return barra(m.percorso) + '<div class="gd-alta"><span class="tnum" data-z="gd-arrivo">' + esc(arrivo) + '</span>' +
    '<button type="button" data-a="gd-elenco">Elenco</button></div>';
}

/** Il carico scritto grande: «150 kg», «16+16 kg», «assistenza 35 kg»; '' a corpo libero. */
function carico(p: ProssimaSerie): string {
  if (p.corpo || p.kg === null || (p.kg === 0 && !p.assist) || p.tipo === 'tempo') return '';
  return p.doppio && p.kg > 0 ? fmtNum(p.kg) + '+' + fmtNum(p.kg) : fmtNum(Math.abs(p.kg));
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
    (m.prima ? '<p class="gd-prima">l\'ultima volta: ' + esc(m.prima) + '</p>' : '') + '</div>' +
    '<div class="gd-piede"><button type="button" class="gd-lieve" data-a="gd-salta">Salta questo esercizio</button>' + azione + '</div>';
}

function schermoAttesa(m: ModelloGuida, adesso: EpochMs): string {
  const t = m.timer, tenuta = m.stato === 'tenuta';
  if (!t) return '';
  const resta = t.fine - adesso;
  return testa(m) + '<div class="gd-centro"><svg class="gd-anello" viewBox="0 0 300 300" aria-hidden="true"><circle class="b" cx="150" cy="150" r="' + String(RAGGIO) + '"/>' +
    '<circle class="f" data-z="gd-arco" cx="150" cy="150" r="' + String(RAGGIO) + '" stroke-dasharray="' + GIRO.toFixed(1) + '" stroke-dashoffset="' +
    (GIRO * (1 - Math.max(0, resta) / (t.tot * 1000))).toFixed(1) + '"/></svg>' +
    '<p class="gd-eyebrow">' + (tenuta ? 'Tieni' : 'Recupera') + '</p><p class="gd-grande gd-conto tnum" data-z="gd-conto">' + mmss(resta) + '</p>' +
    (tenuta ? (m.p ? '<p class="gd-poi">' + esc(m.p.nome) + '</p>' : '') : m.poi ? '<p class="gd-poi">Poi <b>' + esc(m.poi) + '</b></p>' : m.p ? '' : '<p class="gd-poi">Poi hai <b>finito</b></p>') + '</div>' +
    '<div class="gd-piede">' + (tenuta ? '' : '<div class="gd-tempi"><button type="button" data-a="gd-meno">− 15″</button><button type="button" data-a="gd-piu">+ 15″</button></div>') +
    '<button type="button" class="gd-via" data-a="' + (tenuta ? 'gd-tieni' : 'gd-pronto') + '">' + (tenuta ? 'Ferma' : 'Sono pronto') + '</button></div>';
}

function schermoFine(m: ModelloGuida): string {
  return testa(m) + '<div class="gd-centro"><span class="gd-cavallo" aria-hidden="true">' + CAVALLO_SVG + '</span>' +
    '<p class="gd-eyebrow">' + (m.saltate ? String(m.saltate) + (m.saltate === 1 ? ' serie saltata' : ' serie saltate') : 'Tutte le serie fatte') + '</p>' +
    '<p class="gd-titolo">Seduta <b>completa</b>.</p>' +
    '<div class="gd-cifre"><div><b class="tnum">' + String(m.serie) + '</b><span>serie</span></div><div><b class="tnum">' + String(m.minuti) + '′</b><span>durata</span></div></div></div>' +
    '<div class="gd-piede"><button type="button" class="gd-via" data-a="gd-chiudi">Chiudi e salva</button></div>';
}

export function guidaHtml(m: ModelloGuida, adesso: EpochMs): string {
  const corpo = m.stato === 'fine' || !m.p && !m.timer ? schermoFine(m) : m.timer ? schermoAttesa(m, adesso) : m.p ? schermoSerie(m, m.p) : schermoFine(m);
  return '<div class="guida" data-stato="' + m.stato + '" role="dialog" aria-modal="true" aria-label="Seduta, una serie alla volta">' +
    '<div class="gd-aura" aria-hidden="true"></div>' + corpo + '</div>';
}

/** Ciò che, cambiando, chiede un disegno nuovo; il conto alla rovescia e l'arco si aggiornano senza ridisegnare (un
 *  bottone sostituito a metà tocco perderebbe il tocco). */
const chiave = (m: ModelloGuida): string => JSON.stringify([m.stato, m.p?.exId, m.p?.idx, m.p?.kg, m.p?.reps, m.timer?.tot, m.blocco?.corre,
  m.poi, m.prima, m.serie, m.saltate, m.percorso?.passi.map((x) => (x.fatta ? 1 : x.saltata ? 2 : 0)).join('')]);

/** true se «Inizia» deve aprire l'elenco di sempre invece della guida (scelta ricordata sul telefono). */
export function preferisceElenco(storage: Storage | null): boolean {
  return tenta('guida.pref', () => storage?.getItem(CHIAVI_LS.elenco) === '1') === true;
}

export interface Guida { apri(): void; chiudi(): void; aperta(): boolean; aggiorna(): void }

export function creaGuida(s: Servizi, d: { doc: Document; win: Window; blocco: (exId: string) => void }): Guida {
  const { doc, win } = d;
  let host: HTMLElement | null = null, ultima = '', tick: number | null = null;

  function disegna(): void {
    if (!host) return;
    const m = modelloGuida(s);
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
    const a = m.percorso && m.stato !== 'fine' ? 'arrivo previsto ' + fmtOra(m.percorso.arrivo) : '';
    if (arrivo && arrivo.textContent !== a) arrivo.textContent = a;
  }

  function clic(azione: string): void {
    const p = modelloGuida(s)?.p ?? null;
    switch (azione) {
      case 'gd-elenco': api.chiudi(); break;
      case 'gd-fatta': if (p) s.esegui('guida-fatta', () => spuntaSerie(s, p.exId, p.idx)); break;
      case 'gd-kg': if (p) s.cassetto.apri({ exId: p.exId, i: p.idx, campo: 'kg' }); break;
      case 'gd-rip': if (p) s.cassetto.apri({ exId: p.exId, i: p.idx, campo: 'reps' }); break;
      case 'gd-salta': if (p) s.esegui('guida-salta', () => azioni.salta(s, p.exId)); break;
      case 'gd-blocco': if (p) s.esegui('guida-blocco', () => { d.blocco(p.exId); }); break;
      case 'gd-tieni': if (p) s.esegui('guida-tieni', () => azioni.plank(s, p.exId)); break;
      case 'gd-meno': s.motore.aggiungi(-15); break;
      case 'gd-piu': s.motore.aggiungi(15); break;
      case 'gd-pronto': s.motore.ferma(); s.aptica.vibra('tap', 'tocco'); break;
      case 'gd-chiudi': s.esegui('guida-chiudi', async () => { await azioni.chiudiSeduta(s); if (!s.allenamento.sedutaInCorso()) api.chiudi(); }); break;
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
      doc.body.classList.remove('guida-aperta');
      s.router.invalida('ui');
    },
    aperta: () => host !== null,
    aggiorna: disegna,
  };
  return api;
}
