/* Vista «Allenamento» (contratto §3.10, §4.3, §5.3–5.4; inventario §8, §10–§12; bp-3 §5–§6) in #view-workout.
   - disegna() è in sola lettura (C-30, INV-015): costruisce il modello e assegna innerHTML; mai modifica,
     assicuraSessione, motore.avvia, voce.impostaLivello né localStorage. Lo scheletro (note, chiusura) si scrive una
     volta: i ridisegni rifanno i blocchi, così le note non perdono il fuoco (INV-107).
   - aggiorna(motivo): per le digitazioni e i piccoli interruttori riscrive solo testi, zone [data-z] e KPI senza
     innerHTML della lista (il cassetto resta sul suo bottone, §4.3); se la struttura è cambiata → false (ridisegno).
   - Un solo delega per host e per tipo d'evento (#view-workout e #focusHost); ogni azione che scrive passa da s.esegui
     (C-03). Gli interruttori del personal trainer passano da `change` (decisione 2 di P14).
   - Presentazione «Tactical Dark Forge» (SPEC §4.1, §4.4): arco e percentuale dell'hero animati, medaglia NEW PR che
     non rifà l'ingresso a ogni cifra. Solo aspetto: nessuna scrittura, testi e attributi letti dai test invariati. */
import type { EpochMs, MotivoRidisegno, Rir, Servizi, Vista } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { secondiRT, testoMSS } from '../../dominio/rt.ts';
import { $, $$, delega, esc, riduciMovimento } from '../dom.ts';
import { fmtOra } from '../formato.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { apriComeSiFa } from '../componenti/come-si-fa.ts';
import { scorriSottoTestata } from '../scorri.ts';
import { sfidaOggi } from '../feste.ts';
import { azioni, spuntaSerie } from './azioni.ts';
import { ambienteDi, cardEsercizio, listaHtml, type Ambiente } from './card.ts';
import { creaControlloBlocco, type ControlloBlocco } from './blocco.ts';
import { apriFocus, chiudiFocus, disegnaFocus, focusHtml, focusVai, modelloFocus } from './focus.ts';
import { creaGuida, preferisceElenco, type Guida } from './guida.ts';
import { heroHtml } from './hero.ts';
import { corrente, costruisciModelloAllenamento, firmaStruttura, rampeManuali, type ModelloAllenamento, type ModelloChip } from './modello.ts';
import { pannelloSchermo, pannelloVoce } from './pannello-voce.ts';
import { modelloOggi, oggiHtml } from './oggi.ts';
import { creaPercorso } from './percorso-vista.ts';
import { prossimoHtml } from './prossimo.ts';
import { riscaldamentoHtml, stretchingHtml } from './riscaldamento.ts';

const MIRATI: ReadonlySet<MotivoRidisegno> = new Set<MotivoRidisegno>(['serie-valore', 'serie-passo', 'rir', 'warm', 'nota-seduta', 'pt', 'rt']);

function scheletro(): string {
  return '<p class="testata-seduta" hidden></p>' +
    '<div id="oggi"></div><div id="feste"></div><div id="prossimo"></div><div id="guidaRiga"></div><div id="percorso"></div><div class="hero" id="hero"></div><div id="warmup"></div>' +
    '<div class="chips" id="dayChips" role="group" aria-label="Giorni della scheda"></div>' +
    '<div id="workoutList"></div><div id="stretch"></div>' +
    '<div class="card notebox noprint"><div class="eyebrow">Note della seduta</div>' +
    '<textarea id="noteSeduta" data-a="nota" aria-label="Note della seduta" placeholder="Come è andata? Dolori, sensazioni, macchine occupate…"></textarea></div>' +
    '<div class="row noprint chiusura"><button class="btn grow" id="btnCloseSession" data-a="chiudi-seduta">✅ Chiudi e salva sessione</button>' +
    '<button class="btn icon" id="btnCancelSession" data-a="annulla-seduta" title="Annulla la sessione in corso" aria-label="Annulla sessione">🗑</button></div>';
}

/** INV-066: id grande e nome piccolo; «on» sul corrente, «sugg» sul consigliato (il CSS aggiunge CONSIGLIATO). */
export function chipHtml(chip: readonly ModelloChip[]): string {
  return chip.map((c) => '<button data-a="giorno" data-g="' + esc(c.id) + '" class="' + (c.on ? 'on ' : '') + (c.sugg ? 'sugg' : '') +
    '" aria-pressed="' + String(c.on) + '">' + esc(c.id) + '<small>' + esc(c.nome) + '</small></button>').join('');
}

/** Gli elementi da `nodo` in su fino a `radice` esclusa, dal più esterno; [] se `nodo` manca. */
function catena(nodo: Element | null, radice: Node): Element[] {
  const c: Element[] = [];
  for (let x = nodo; x && x !== radice; x = x.parentElement) c.unshift(x);
  return c;
}

/** Scrive `h` in `el` come innerHTML, ma la <label class="fx-pt">, se c'è prima e dopo allo stesso posto con lo stesso
 *  data-a, resta lo stesso nodo, e con lei i suoi antenati dentro `el`: a ogni livello si copiano gli attributi nuovi e
 *  i fratelli si riscrivono attorno; dell'input cambia solo checked. Così lo .sw è quello di prima e il pallino scorre
 *  con la sua transizione (SPEC §7), e il fuoco della tastiera resta sull'input (decisione 2). */
function scriviTenendoInterruttore(el: Element, h: string): void {
  const t = el.ownerDocument.createElement('template');
  t.innerHTML = h;
  const vecchia = $('label.fx-pt', el), nuova = $('label.fx-pt', t.content);
  const vi = vecchia ? $<HTMLInputElement>('input[data-a]', vecchia) : null;
  const ni = nuova ? $<HTMLInputElement>('input[data-a]', nuova) : null;
  const cv = catena(vecchia, el), cn = catena(nuova, t.content);
  if (!vi || !ni || vi.dataset['a'] !== ni.dataset['a'] || cv.length !== cn.length || cv.some((x, k) => x.tagName !== cn[k]?.tagName)) {
    el.innerHTML = h;
    return;
  }
  cv.forEach((v, k) => {
    const n = cn[k];
    if (!n) return;
    for (const a of [...v.attributes]) if (!n.hasAttribute(a.name)) v.removeAttribute(a.name);
    for (const a of [...n.attributes]) if (v.getAttribute(a.name) !== a.value) v.setAttribute(a.name, a.value);
    while (v.previousSibling) v.previousSibling.remove();
    while (v.nextSibling) v.nextSibling.remove();
    const nodi = [...(n.parentNode?.childNodes ?? [])], i = nodi.indexOf(n);
    v.before(...nodi.slice(0, i));
    v.after(...nodi.slice(i + 1));
  });
  vi.defaultChecked = ni.defaultChecked;
  vi.checked = ni.checked;
}

/** Riscrive in `vecchio` ciò che è cambiato in `nuovo` senza sostituire i bottoni-valore (il cassetto li tiene). */
function rattoppa(vecchio: Element, nuovo: Element): void {
  for (const z of $$('[data-z]', nuovo)) {
    const v = $(`[data-z="${z.dataset['z'] ?? ''}"]`, vecchio);
    if (v && v.innerHTML !== z.innerHTML) scriviTenendoInterruttore(v, z.innerHTML);
  }
  const vecchie = new Map($$('.serie[data-i]', vecchio).map((r) => [r.dataset['i'], r]));
  for (const n of $$('.serie[data-i]', nuovo)) {
    const v = vecchie.get(n.dataset['i']);
    if (!v) continue;
    v.className = n.className;
    for (const sel of ['[data-f="kg"]', '[data-f="reps"]', '.ck']) {
      const a = $(sel, v), b = $(sel, n);
      if (!a || !b) continue;
      a.className = b.className;
      for (const at of ['aria-label', 'aria-pressed']) {
        const val = b.getAttribute(at);
        if (val !== null) a.setAttribute(at, val);
      }
      if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML;
    }
    // SPEC Forge §4.4: la medaglia «NEW PR» che resta uguale non rifà l'ingresso a ogni cifra (data-visto, solo visivo)
    const prPrima = $('[data-testid="live-pr"]', v)?.textContent ?? null;
    $('.sotto', v)?.remove();
    const s = $('.sotto', n);
    if (s) {
      const copia = s.cloneNode(true) as Element;
      const pr = $('[data-testid="live-pr"]', copia);
      if (pr && pr.textContent === prPrima) pr.setAttribute('data-visto', '');
      v.appendChild(copia);
    }
  }
  const ra = $('[data-a="rtnum"]', vecchio), rb = $('[data-a="rtnum"]', nuovo);
  if (ra && rb) {
    ra.className = rb.className;
    ra.setAttribute('aria-label', rb.getAttribute('aria-label') ?? '');
    ra.innerHTML = rb.innerHTML;
  }
}

/** Ciò che è già sullo schermo prima di un ridisegno completo (innerHTML della lista o della modalità trainer): le card
 *  aperte e il testo di ogni medaglia NEW PR, per esercizio e serie. */
interface Visti { aperte: Set<string>; pr: Map<string, string> }

function chiavePr(m: Element): string {
  return (m.closest<HTMLElement>('[data-ex]')?.dataset['ex'] ?? '') + '|' + (m.closest<HTMLElement>('.serie[data-i]')?.dataset['i'] ?? '');
}

function visti(radice: Element): Visti {
  return {
    aperte: new Set($$('article.ex:not(.chiuso)', radice).map((a) => a.dataset['ex'] ?? '')),
    pr: new Map($$('[data-testid="live-pr"]', radice).map((m) => [chiavePr(m), m.textContent ?? ''])),
  };
}

/** SPEC Forge §4.4 e §5 anche nei ridisegni completi (aprire o chiudere un'altra card, la voce, la rampa): ciò che c'era
 *  già non rifà l'ingresso. La card aperta anche prima non rifà «apri» e la medaglia con lo stesso testo sulla stessa
 *  serie non rifà pr-entra (data-visto, attributo solo visivo, come in rattoppa). */
function segnaVisti(radice: Element, v: Visti): void {
  for (const a of $$('article.ex:not(.chiuso)', radice)) if (v.aperte.has(a.dataset['ex'] ?? '')) a.setAttribute('data-visto', '');
  for (const m of $$('[data-testid="live-pr"]', radice)) if (v.pr.get(chiavePr(m)) === m.textContent) m.setAttribute('data-visto', '');
}

/** SPEC Forge §4.1, §5: arco e conteggio dell'hero in 900 ms con easeOutCubic (la stessa curva per tutti e due). */
const DURATA_ANELLO = 900;
const ESCE = 'cubic-bezier(.33,1,.68,1)';
const cubica = (t: number): number => 1 - (1 - t) ** 3;

function daHtml(doc: Document, h: string): Element | null {
  const t = doc.createElement('template');
  t.innerHTML = h;
  return t.content.firstElementChild;
}

/** `guida`: l'istanza di «una serie alla volta», per chi la chiude da fuori (app/servizi.ts la passa al tasto Indietro
 *  dell'app Android); null in vista trainer. */
export function creaVistaAllenamento(s: Servizi, host: HTMLElement): Vista & { readonly guida: Guida | null } {
  const doc = host.ownerDocument, win = doc.defaultView;
  /** Cronometro EMOM/AMRAP (Scheda 3): solo per il proprietario, nel foglio di #sheetHost. */
  const blocco: ControlloBlocco | null = s.modo === 'proprietario' && win
    ? creaControlloBlocco(s, { win, doc, host: doc.getElementById('sheetHost') ?? doc.body, storage: tenta('blocco', () => win.localStorage) ?? null })
    : null;
  /** «Una serie alla volta» (IronHorse 3): solo per il proprietario. */
  const guida: Guida | null = s.modo === 'proprietario' && win
    ? creaGuida(s, { doc, win, blocco: (exId) => { blocco?.avvia(exId); } }) : null;
  const conGuida = (): boolean => guida !== null && !preferisceElenco(tenta('guida', () => win?.localStorage) ?? null);
  /** Per chi usa la guida l'ora d'arrivo è una sola, la sua: «Oggi» e il percorso scrivono quella che si legge aprendola. */
  const arrivo = (): EpochMs | null => (conGuida() ? guida?.arrivo() ?? null : null);
  const percorso = creaPercorso(s, host, arrivo);
  let firma = '';
  let scorriAlPrimo = false;
  let tick: number | null = null;

  const pannelli = (): string => {
    const livello = s.voce.livello();
    // app Android: a telefono bloccato avvisa il guscio, con la notifica se il permesso c'è, altrimenti solo a voce
    // (se la voce c'è: senza motore di sintesi sul telefono non si promette nemmeno quella)
    const voce = s.voce.disponibile();
    const nativo = !s.timerNativo ? null : s.notifiche?.attive() !== false ? 'notifica' : livello === 'off' ? 'niente' : voce ? 'voce' : 'muto';
    return pannelloVoce(voce, livello, s.voce.senzaItaliano?.() === true) + pannelloSchermo(s.schermo.modalita(), nativo);
  };

  /* Anello dell'hero (SPEC Forge §4.1). L'hero si riscrive con innerHTML a ogni tasto, quindi una transizione CSS non
     partirebbe mai: l'arco lo anima la WAAPI (stroke-dashoffset, eccezione dichiarata di §5) e la percentuale la conta
     uno span aria-hidden sovrapposto al <b data-testid=hero-pct>, che tiene SEMPRE il testo finale (lo leggono i test e
     i lettori di schermo) e intanto sta a opacità 0. `visto` è ciò che si vede ora: null fino al primo anello, che
     quindi parte da 0 (una volta sola); a metà conteggio è il punto raggiunto, così un nuovo disegno riparte da lì. */
  let visto: { off: number; pct: number } | null = null;
  let conta: { raf: number; span: HTMLElement; b: HTMLElement } | null = null;

  function fermaConteggio(): void {
    if (!conta) return;
    win?.cancelAnimationFrame(conta.raf);
    conta.span.remove();
    conta.b.style.opacity = '';
    conta = null;
  }

  function scriviHero(hero: HTMLElement, h: string): void {
    fermaConteggio();
    scriviTenendoInterruttore(hero, h);
    const fg = $<SVGCircleElement>('.ring .fg', hero), b = $('[data-testid="hero-pct"]', hero);
    if (!fg || !b) return;
    const a = { off: Number(fg.getAttribute('stroke-dashoffset')), pct: parseInt(b.textContent ?? '', 10) };
    const da = visto ?? { off: Number(fg.getAttribute('stroke-dasharray')), pct: 0 };
    visto = a;
    if (!win || (da.off === a.off && da.pct === a.pct) || riduciMovimento(win) || typeof fg.animate !== 'function') return;
    fg.animate([{ strokeDashoffset: String(da.off) }, { strokeDashoffset: String(a.off) }], { duration: DURATA_ANELLO, easing: ESCE });
    const span = doc.createElement('span');
    span.className = 'conta';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = String(da.pct) + '%';
    b.after(span);
    b.style.opacity = '0';
    const t0 = win.performance.now();
    const passo = (): void => {
      const e = cubica(Math.min(1, Math.max(0, (win.performance.now() - t0) / DURATA_ANELLO)));
      visto = { off: da.off + (a.off - da.off) * e, pct: Math.round(da.pct + (a.pct - da.pct) * e) };
      span.textContent = String(visto.pct) + '%';
      if (e < 1 && conta) conta.raf = win.requestAnimationFrame(passo);
      else fermaConteggio();
    };
    conta = { raf: win.requestAnimationFrame(passo), span, b };
  }

  /** INV-130: il cronometro RT avanza ogni secondo mentre corre (r.2620–2626), senza ridisegnare. */
  function cronometro(m: ModelloAllenamento): void {
    const corre = m.card.some((c) => c.rt?.corre);
    if (!win) return;
    if (corre && tick === null) {
      tick = win.setInterval(() => {
        const ses = corrente(s).sessione;
        for (const el of $$('[data-crono]', doc)) {
          const d = ses?.rt?.[el.dataset['crono'] ?? ''];
          if (d?.start) el.textContent = testoMSS(secondiRT(d, s.adesso()));
        }
      }, 1000);
    } else if (!corre && tick !== null) {
      win.clearInterval(tick);
      tick = null;
    }
  }

  function scorri(el: Element | null | undefined): void {
    if (!el) return;
    if (win) scorriSottoTestata(el, win);               // sotto la testata sticky, anche quando si compatta
  }

  /** Dopo ogni disegno: scelte manuali azzerate al cambio d'esercizio, scorrimento al successivo (INV-074/075). */
  function dopo(m: ModelloAllenamento): void {
    const lista = $('#workoutList', host);
    if (m.cambioAttivo) {
      s.ui.aperti.clear();
      s.ui.chiusi.clear();
      rampeManuali(s.ui).clear();
      if (m.attivo && s.ui.attivoPrima !== null && !s.ui.focus.aperto && s.router.visibile() === 'allenamento' && lista) {
        const el = $$('article.ex', lista).find((x) => x.dataset['ex'] === m.attivo);
        const tgt = el?.closest('.ssgroup') ?? el;
        win?.setTimeout(() => { scorri(tgt); }, 380);
      }
    }
    s.ui.attivoPrima = m.attivo;
    if (scorriAlPrimo) {
      scorriAlPrimo = false;
      scorri(lista ? $('.ex', lista) : null);
    }
    firma = firmaStruttura(m);
    cronometro(m);
  }

  function disegna(): void {
    const m = costruisciModelloAllenamento(s);
    const amb = ambienteDi(s);
    if (!$('#workoutList', host)) host.innerHTML = scheletro();
    const testata = $('.testata-seduta', host);
    if (testata) {
      testata.textContent = m.testata ?? '';
      testata.hidden = m.testata === null;
    }
    const hero = $('#hero', host);
    if (hero) {
      scriviHero(hero, heroHtml(m.hero, pannelli()));
      hero.hidden = m.hero === null;
    }
    const blocchi: [string, string][] = [
      ['#feste', sfidaOggi(s.dominio, s.adesso())], ['#prossimo', prossimoHtml(m.prossimo)], ['#warmup', riscaldamentoHtml(m.warm)], ['#dayChips', chipHtml(m.chip)],
      ['#workoutList', listaHtml(m.card, amb)], ['#stretch', stretchingHtml(m.stretch)],
    ];
    const lista = $('#workoutList', host);
    const prima = lista ? visti(lista) : null;
    for (const [sel, h] of blocchi) {
      const el = $(sel, host);
      if (el) el.innerHTML = h;
    }
    if (lista && prima) segnaVisti(lista, prima);
    const riga = $('#guidaRiga', host);
    if (riga) riga.innerHTML = guida && m.sessione?.inizio && m.attivo !== null
      ? '<button type="button" class="btn pri gd-riprendi" data-a="guida">▶ Continua, una serie alla volta</button>' : '';
    // «Oggi» (IronHorse 3): per chi usa la guida, al posto della card «Prossimo allenamento»
    const oggi = $('#oggi', host);
    const mo = conGuida() ? modelloOggi(s.dominio, s.contesto(), m, arrivo()) : null;
    if (oggi) oggi.innerHTML = oggiHtml(mo);
    host.classList.toggle('con-oggi', mo !== null);
    percorso.disegna(m);
    const note = $<HTMLTextAreaElement>('#noteSeduta', host);
    if (note && doc.activeElement !== note) note.value = m.note;
    dopo(m);
    ridisegnaFocus(amb);
  }

  /** Ridisegno completo della modalità trainer. Sullo stesso esercizio si riscrive tenendo l'interruttore «Eseguito col
   *  personal trainer» (come nell'hero) e lo scorrimento interno; altrimenti (altro esercizio, nulla da mostrare) disegnaFocus. */
  function ridisegnaFocus(amb: Ambiente): void {
    const fh = s.ui.focus.aperto ? $('#focusHost', doc) : null;
    const fm = fh ? modelloFocus(s) : null;
    const corpo = fh ? $<HTMLElement>('.fx-body', fh) : null;
    if (!fh || !fm || !corpo || $<HTMLElement>('.focus', fh)?.dataset['ex'] !== fm.card.ex.id) {
      disegnaFocus(s);
      return;
    }
    const top = corpo.scrollTop;
    const prima = visti(fh);
    scriviTenendoInterruttore(fh, focusHtml(fm, amb));
    segnaVisti(fh, prima);
    const c = $<HTMLElement>('.fx-body', fh);
    if (c) c.scrollTop = top;
  }

  function aggiorna(motivo: MotivoRidisegno): boolean {
    if (!MIRATI.has(motivo) || !$('#workoutList', host)) return false;
    const m = costruisciModelloAllenamento(s);
    if (firmaStruttura(m) !== firma) return false;
    if (motivo === 'nota-seduta') return true;
    const amb = ambienteDi(s);
    const hero = $('#hero', host);
    if (hero) scriviHero(hero, heroHtml(m.hero, pannelli()));
    percorso.disegna(m);
    const warm = $('#warmup', host), stretch = $('#stretch', host);
    if (warm) warm.innerHTML = riscaldamentoHtml(m.warm);
    if (stretch) stretch.innerHTML = stretchingHtml(m.stretch);
    const lista = $('#workoutList', host);
    if (lista) {
      const card = new Map($$('article.ex', lista).map((el) => [el.dataset['ex'], el]));
      for (const c of m.card) {
        const v = card.get(c.ex.id), n = daHtml(doc, cardEsercizio(c, amb));
        if (v && n) rattoppa(v, n);
      }
    }
    const fh = s.ui.focus.aperto ? $('#focusHost', doc) : null;
    const fm = fh ? modelloFocus(s) : null;
    const fv = fh ? $('.focus', fh) : null;
    if (fm && fv) {
      if (fv.dataset['ex'] !== fm.card.ex.id) disegnaFocus(s);
      else {
        const n = daHtml(doc, focusHtml(fm, amb));
        if (n) rattoppa(fv, n);
      }
    }
    cronometro(m);
    return true;
  }

  /** Gestore unico dei clic (lista e modalità trainer). */
  function clic(azione: string, el: HTMLElement): void {
    const exId = el.dataset['ex'] ?? el.closest<HTMLElement>('[data-ex]')?.dataset['ex'] ?? '';
    const riga = el.closest<HTMLElement>('.serie[data-i]');
    const i = riga ? Number(riga.dataset['i']) : -1;
    switch (azione) {
      case 'giorno': s.esegui('giorno', () => { azioni.cambiaGiorno(s, el.dataset['g'] ?? ''); }); break;
      case 'inizia':
        scorriAlPrimo = !conGuida();
        s.esegui('inizia', () => { const p = azioni.inizia(s, false); if (conGuida()) guida?.apri(); return p; });
        break;
      case 'guida': guida?.apri(); break;
      case 'inizia-focus': s.esegui('inizia', () => azioni.inizia(s, true)); break;
      case 'testa': {
        // INV-074: il tocco sull'intestazione (non sui bottoni) apre o chiude; niente scritture
        const card = el.closest('.ex');
        if (!card || !exId) return;
        if (card.classList.contains('chiuso')) {
          s.ui.aperti.add(exId);
          s.ui.chiusi.delete(exId);
        } else {
          s.ui.aperti.delete(exId);
          s.ui.chiusi.add(exId);
        }
        s.aptica.vibra('tap', 'tocco');
        s.router.invalida('ui');
        break;
      }
      case 'percorso-vai': {
        s.ui.aperti.add(exId);
        s.ui.chiusi.delete(exId);
        s.aptica.vibra('tap', 'tocco');
        disegna();
        scorri($$('#workoutList article.ex', host).find((x) => x.dataset['ex'] === exId));
        break;
      }
      case 'num':
        if (exId && i >= 0) s.cassetto.apri({ exId, i, campo: el.dataset['f'] === 'kg' ? 'kg' : 'reps' });
        break;
      case 'rtnum': if (exId) s.cassetto.apri({ exId, i: -1, campo: 'reps' }); break;
      case 'ck': {
        if (!exId || i < 0) return;
        // INV-099: il ✓ di una serie già fatta la toglie
        const fatta = !!corrente(s).sessione?.esercizi[exId]?.[i]?.fatta;
        if (fatta) s.esegui('togli-spunta', () => azioni.togliSpunta(s, exId, i));
        else s.esegui('spunta', () => spuntaSerie(s, exId, i));
        break;
      }
      case 'rir': {
        const v = Number(el.dataset['v']);
        if (v === 0 || v === 1 || v === 2 || v === 3) s.esegui('rir', () => azioni.rir(s, exId, v satisfies Rir));
        break;
      }
      case 'warm': s.esegui('warm', () => azioni.warm(s, Number(el.dataset['i']))); break;
      case 'warmgo': s.esegui('warmgo', () => azioni.warmGo(s, Number(el.dataset['i']))); break;
      case 'warmapri': s.esegui('warmapri', () => azioni.warmApri(s)); break;
      case 'stretch': s.esegui('stretch', () => azioni.stretch(s)); break;
      case 'stretchgo': s.esegui('stretchgo', () => azioni.stretchGo(s)); break;
      case 'plank': s.esegui('plank', () => azioni.plank(s, exId)); break;
      case 'blocco': s.esegui('blocco', () => { blocco?.avvia(exId); }); break;
      case 'rtplay': s.esegui('rtplay', () => azioni.rtParti(s, exId)); break;
      case 'rtpausa': s.esegui('rtpausa', () => azioni.rtPausa(s, exId)); break;
      case 'rtchiudi': s.esegui('rtchiudi', () => azioni.rtChiudi(s, exId)); break;
      case 'rampa-apri':
        rampeManuali(s.ui).set(exId, el.getAttribute('aria-expanded') !== 'true');
        s.aptica.vibra('tap', 'tocco');
        s.router.invalida('ui');
        break;
      case 'rampa-ck': s.esegui('rampa', () => azioni.rampaSpunta(s, exId, Number(el.dataset['k']))); break;
      case 'salta': s.esegui('salta', () => azioni.salta(s, exId)); break;
      case 'focus': {
        const g = corrente(s).giorno;
        apriFocus(s, g ? g.esercizi.findIndex((e) => e.id === exId) : 0);
        break;
      }
      case 'come': {
        const ex = corrente(s).giorno?.esercizi.find((e) => e.id === exId);
        if (ex) apriComeSiFa(s, ex);
        break;
      }
      case 'voce': {
        const v = el.dataset['v'];
        if (v === 'off' || v === 'bassa' || v === 'media') s.esegui('voce', () => { azioni.livelloVoce(s, v); });
        break;
      }
      case 'voceprova': s.esegui('voce', () => { azioni.provaVoce(s); }); break;
      case 'schermo': {
        const v = el.dataset['v'];
        if (v === 'seduta' || v === 'timer' || v === 'mai') s.esegui('schermo', () => { azioni.modalitaSchermo(s, v); });
        break;
      }
      case 'notifiche': s.notifiche?.chiedi(); break;
      case 'chiudi-seduta': s.esegui('chiudi-seduta', () => azioni.chiudiSeduta(s)); break;
      case 'annulla-seduta': s.esegui('annulla-seduta', () => azioni.annullaSeduta(s)); break;
      case 'fx-prec': focusVai(s, -1); break;
      case 'fx-succ': focusVai(s, 1); break;
      case 'fx-chiudi':
        chiudiFocus(s);
        s.router.invalida('ui');
        break;
    }
  }

  /** Interruttori del personal trainer (decisione 2 di P14): <input type="checkbox" switch> dentro una <label>. Si
   *  ascolta `change`, uno per ogni cambio di stato (tocco sull'input o sulla label, barra spaziatrice), non `click`:
   *  il tocco sulla label genera due click (label e input) e un click annullato non cambia l'interruttore. */
  function cambio(azione: string, el: HTMLElement): void {
    if (azione === 'pt') s.esegui('pt', () => azioni.pt(s));
    else if (azione === 'ptex') {
      const exId = el.closest<HTMLElement>('[data-ex]')?.dataset['ex'] ?? '';
      s.esegui('ptex', () => azioni.ptEx(s, exId));
    }
  }

  // l'ora di «Oggi» si sposta anche a schermo fermo, come quella del percorso: chi tocca «Inizia» la ritrova nella guida
  win?.setInterval(() => {
    const b = $('[data-z="oggi-ora"]', host), a = doc.visibilityState === 'visible' && b ? arrivo() : null;
    if (b && a !== null && b.textContent !== fmtOra(a)) b.textContent = fmtOra(a);
  }, COSTANTI.contestoMs);

  delega(host, 'click', clic);
  delega(host, 'change', cambio);
  delega(host, 'input', (azione, el) => {
    if (azione !== 'nota' || !(el instanceof HTMLTextAreaElement)) return;
    const t = el.value;
    s.esegui('nota', () => azioni.nota(s, t));
  });
  const fh = doc.getElementById('focusHost');
  if (fh) {
    delega(fh, 'click', clic);
    delega(fh, 'change', cambio);
  }

  return { id: 'allenamento', host, genDisegnata: -1, disegna, aggiorna, guida };
}
