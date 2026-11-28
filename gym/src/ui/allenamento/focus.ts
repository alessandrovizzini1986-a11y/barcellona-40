/* Modalità trainer a schermo pieno (INV-141…145, r.2628–2713; host #focusHost, §5.3): un esercizio alla volta, si
   cambia SOLO con le frecce, pagina dietro bloccata (body.locked). Stessa rigaSerie e stessa intestazione della lista
   (INV-144, default 2.0: «Kg a mano», secondi per il plank, bottone del plank anche qui). Aprire e sfogliare non
   scrive nulla. Gli eventi li delega la vista (un ascoltatore per host e per tipo: `click`, e `change` per l'interruttore
   «Eseguito col personal trainer», un <input type="checkbox" switch> dentro la label, decisione 2 di P14). */
import type { Servizi } from '../../types.ts';
import { esercizioFinito } from '../../dominio/giorno.ts';
import { suggerimento, targetTxt } from '../../dominio/target.ts';
import { $, esc } from '../dom.ts';
import { colorEx } from '../colori.ts';
import { figuraSVG } from '../componenti/figure.ts';
import { ambienteDi, rigaAttrezzo, rigaPlank, type Ambiente } from './card.ts';
import { corrente, modelloCard, rampeManuali, type ModelloCard } from './modello.ts';
import { rampaHtml } from './rampa.ts';
import { intestazioneColonne, rigaSerie } from './riga-serie.ts';
import { corpoRT } from './rt.ts';

export interface ModelloFocus {
  readonly idx: number; readonly n: number; readonly card: ModelloCard;
  readonly punti: readonly { readonly on: boolean; readonly ok: boolean }[];
  /** «{delta} rispetto alla settimana scorsa» se il target sale (INV-143). */
  readonly delta: string | null;
}

export function modelloFocus(s: Pick<Servizi, 'dominio' | 'archivio' | 'ui' | 'contesto' | 'adesso' | 'modo'>): ModelloFocus | null {
  const c = corrente(s), g = c.giorno;
  if (!g || !g.esercizi.length) return null;
  const idx = Math.min(g.esercizi.length - 1, Math.max(0, s.ui.focus.idx));
  const ex = g.esercizi[idx];
  if (!ex) return null;
  const r = rampeManuali(s.ui).get(ex.id);
  // la riga «next» è la prima non fatta dell'esercizio mostrato, attivo o no (r.2667)
  const card = modelloCard(s, c, g, ex, { attivo: ex.id, aperto: true, ...(r !== undefined ? { rampa: r } : {}) });
  const sg = suggerimento(s.dominio, c.ctx, ex);
  return {
    idx, n: g.esercizi.length, card,
    punti: g.esercizi.map((x, k) => ({ on: k === idx, ok: esercizioFinito(x, c.sessione) })),
    delta: sg.su ? sg.delta : null,
  };
}

/** r.2676–2702 con la riga nuova. Le zone [data-z] le riscrive l'aggiornamento mirato della vista. */
export function focusHtml(m: ModelloFocus, a: Ambiente): string {
  const c = m.card, e = c.ex;
  const att = rigaAttrezzo(c);
  const pill = (t: string): string => '<span class="pill">' + esc(t) + '</span>';
  const meta = pill(c.gruppo) + (e.ss ? pill('⇄ superset · ' + String(e.giri) + ' giri') : '') + pill(targetTxt(e)) +
    pill(e.ssPos === 1 ? '→ ' + e.recTxt : 'rec ' + (e.recTxt || String(e.rec) + 's')) +
    (m.delta ? pill(m.delta + ' rispetto alla settimana scorsa') : '') +
    (c.ultima?.record ? pill('record ' + c.ultima.record + ' kg') : '');
  const come = e.fig ? '<div class="fx-how"><b>Come si fa</b>' + figuraSVG(e.id, a.fig) + '<ol>' + e.come.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></div>'
    : e.desc ? '<div class="fx-how"><b>Come si fa</b>' + esc(e.desc) + '</div>' : '';
  const serie = c.rt ? '<div class="fx-sets rtbox">' + corpoRT(e.id, c.rt) + '</div>'
    : '<div class="fx-sets"><div data-z="rampa">' + rampaHtml(c.rampa) + '</div>' + intestazioneColonne(e) +
      c.righe.map((r) => rigaSerie({ ...r, prefissoId: 'fx-' })).join('') +
      '<div data-z="plank">' + rigaPlank(c, a) + '</div></div>';
  const ultimo = m.idx >= m.n - 1;
  return '<div class="focus" data-ex="' + esc(e.id) + '" style="--exc:' + colorEx(e.id) + '">' +
    '<div class="fx-top"><span class="cnt tnum">' + String(m.idx + 1) + '/' + String(m.n) + '</span>' +
    '<span class="fx-dots" data-z="fx-dots">' + m.punti.map((p) => '<i class="' + (p.on ? 'on ' : '') + (p.ok ? 'ok' : '') + '"></i>').join('') + '</span>' +
    '<button class="fx-x" data-a="fx-chiudi" aria-label="Esci dalla modalità trainer">✕</button></div>' +
    '<div class="fx-body">' +
    '<h2 class="fx-name">' + esc(e.nome) + '</h2>' +
    '<div class="fx-meta" data-z="fx-meta">' + meta + '</div>' +
    (att ? '<p class="muted fx-att">' + esc(att) + '</p>' : '') +
    (e.modo ? '<div class="modo">⏱ ' + esc(e.modo) + '</div>' : '') +
    (e.regola ? '<div class="regola fx-regola"><b>📈 Regola del trainer</b> · ' + esc(e.regola) + '<span data-z="prog">' + c.progHtml + '</span></div>' : '') +
    come + (e.note ? '<p class="muted fx-att">' + esc(e.note) + '</p>' : '') + serie +
    '<div data-z="ptex"><label class="fx-pt' + (c.pt ? ' on' : '') + '">🧑‍🏫 <span>Eseguito col personal trainer</span>' +
    '<input type="checkbox" switch data-a="ptex"' + (c.pt ? ' checked' : '') + '><span class="sw" aria-hidden="true"></span></label></div>' +
    '<div data-z="fx-done">' + (c.finito ? '<div class="fx-done">✔ Esercizio completato' + (ultimo ? '' : ' — vai al prossimo') + '</div>' : '') + '</div>' +
    '</div>' +
    '<div class="fx-nav">' +
    '<button data-a="fx-prec"' + (m.idx === 0 ? ' disabled' : '') + '>‹ Precedente</button>' +
    '<button class="avanti" data-a="fx-succ"' + (ultimo ? ' disabled' : '') + '>Successivo ›</button>' +
    '</div></div>';
}

const host = (): HTMLElement | null => (typeof document === 'undefined' ? null : $('#focusHost'));

/** INV-141: indice dell'esercizio (0 se non trovato), pagina dietro bloccata, vibrazione tap. Chiude il cassetto. */
export function apriFocus(s: Servizi, idx: number): void {
  const h = host(), g = corrente(s).giorno;
  if (!h || !g || !g.esercizi.length) return;
  s.cassetto.chiudi();
  s.ui.focus.aperto = true;
  s.ui.focus.idx = idx >= 0 && idx < g.esercizi.length ? idx : 0;
  h.ownerDocument.body.classList.add('locked', 'focus-aperto');
  s.aptica.vibra('tap', 'tocco');
  disegnaFocus(s);
}

/** r.2640–2644: toglie il blocco e svuota l'host. */
export function chiudiFocus(s: Servizi): void {
  s.ui.focus.aperto = false;
  const h = host();
  if (!h) return;
  h.ownerDocument.body.classList.remove('locked', 'focus-aperto');
  h.innerHTML = '';
}

/** Disegna da zero; sullo stesso esercizio lo scorrimento interno resta dov'era (dopo una spunta non si torna su). */
export function disegnaFocus(s: Servizi): void {
  if (!s.ui.focus.aperto) return;
  const h = host();
  if (!h) return;
  const m = modelloFocus(s);
  if (!m) {
    chiudiFocus(s);
    return;
  }
  const prima = $<HTMLElement>('.focus', h);
  const stesso = prima?.dataset['ex'] === m.card.ex.id;
  const top = stesso ? $<HTMLElement>('.fx-body', h)?.scrollTop ?? 0 : 0;
  h.innerHTML = focusHtml(m, ambienteDi(s));
  const corpo = $<HTMLElement>('.fx-body', h);
  if (corpo) corpo.scrollTop = top;
}

/** INV-142: frecce, disabilitate agli estremi, vibrazione tap; il nuovo esercizio parte dall'alto. */
export function focusVai(s: Servizi, delta: number): void {
  const g = corrente(s).giorno;
  if (!g) return;
  const n = Math.min(g.esercizi.length - 1, Math.max(0, s.ui.focus.idx + delta));
  if (n === s.ui.focus.idx) return;
  s.ui.focus.idx = n;
  s.aptica.vibra('tap', 'tocco');
  disegnaFocus(s);
}
