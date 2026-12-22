/* Cassetto del tastierino (contratto §3.11, §5.3; bp-3 §7; INV-079, 086, 087, 239): host #cassetto, non modale
   (role=dialog, aria-modal=false), al posto degli <input type=number> e degli stepper 36×27 della 1.0.
   - Aprire non scrive. Ogni tasto che cambia il valore scrive subito (scrittura continua, INV-086, r.2361–2373):
     s().esegui('cassetto.valore', () => s().serie.imposta(b, v)); stesso valore già nella seduta → nessuna scrittura.
   - Il cassetto non riceve 'cambiato' (§4.4): la cella si rilegge dal modello prima di ogni scrittura, alla conferma e
     a ogni tic, perché una serie può diventare fatta mentre è aperto (✓ della riga, plank che si segna da solo).
   - «Conferma»: s().esegui('cassetto.conferma', () => s().serie.spunta(exId, i)), dopo aver chiuso il cassetto (la
     Focus Bar mostra subito il recupero); il wake lock resta nel gesto perché esegui non attende (C-03).
   - Niente perdite (bp-3 §7.6): Conferma, e apri() a cassetto già aperto, riscrivono prima i campi toccati; se la
     seduta non ha ancora il valore digitato (ErroreOccupato anche al secondo tentativo) il cassetto resta com'è.
   - Serie MAX senza ripetizioni (INV-089): effetti di esitoMaxSenzaReps, il cassetto resta sul campo reps.
   - Mai in vista trainer, in sola lettura o su una cella che le azioni non danno (seduta chiusa): apri() non fa nulla.
   - Si chiude con ✕, Esc, Conferma; P08/P12 lo chiudono al cambio di tab o giorno, aprendo il focus, su 'ricaricato'. */
import type { ApiCassetto, BersaglioCassetto, Campo, EsercizioPiatto, InfoCella, Servizi } from '../../types.ts';
import { ultimaSerie } from '../../dominio/record.ts';
import { esitoMaxSenzaReps } from '../../dominio/spunta.ts';
import { esc } from '../dom.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';
import { apriFoglioDischi } from './dischi.ts';
import { EVENTO_CASSETTO } from './focus-bar.ts';
import { testoMss } from './focus-bar-stato.ts';
import {
  capaceDischi, daNumero, eCifra, etichettaConferma, premi, regolaCampo, tastiRapidi, tastoDaTastiera, testoAria, valore,
  type StatoDisplay, type Tasto,
} from './tastierino-logica.ts';

interface Aperto {
  b: BersaglioCassetto;
  /** il bottone-valore da cui si è aperto: lì torna il fuoco alla chiusura senza conferma (bp-3 §7.8) */
  partenza: BersaglioCassetto;
  /** riletta dal modello (rileggi): mai decidere su quella dell'apertura */
  cella: InfoCella;
  campi: readonly Campo[];
  display: Record<Campo, StatoDisplay>;
  /** campi cambiati dall'utente: alla conferma il loro valore deve essere nella seduta (bp-3 §7.7, passo 1) */
  toccati: Record<Campo, boolean>;
  /** la stessa serie l'ultima volta: quarto tasto rapido «Ultima: X» (bp-3 §7.3) */
  ultima: Record<Campo, number | null>;
  messaggio: string;
}

/** Il campo RT fatte (i = −1), gli esercizi a tempo e quelli a corpo libero hanno solo il campo reps (bp-3 §7.9). */
export function campiDi(ex: EsercizioPiatto, i: number): Campo[] {
  return i < 0 || ex.tipo !== 'carico' || ex.corpo ? ['reps'] : ['kg', 'reps'];
}

/** INV-077 (r.2304): stesse etichette delle colonne della 1.0; RT: «RT fatte». */
export function etichettaCampo(ex: EsercizioPiatto, campo: Campo, rt: boolean): string {
  if (campo === 'reps') return rt ? 'RT fatte' : ex.tipo === 'tempo' ? 'Secondi' : 'Ripetizioni';
  if (ex.assist) return 'Assist. kg';
  if (ex.doppio) return 'Kg per ' + ex.doppio;
  if (ex.uni) return 'Kg per ' + ex.uni;
  return ex.perMano ? 'Kg a mano' : 'Carico kg';
}

/** Riga della testata, testo nuovo con la virgola: «target 22,5+22,5 × 6», «target A 35 × max», «target 35"». */
export function testoTarget(ex: EsercizioPiatto, i: number): string {
  const t = ex.target[i];
  if (!t) return '';
  if ('rt' in t) return 'target ' + String(t.rt) + ' RT';
  const rip = t.max ? 'max' : t.rip === null ? '' : String(t.rip) + (t.ripMax ? '–' + String(t.ripMax) : '');
  if (ex.tipo === 'tempo') return rip ? 'target ' + rip + '"' : '';
  const kg = ex.corpo || t.kg === null || (t.kg === 0 && !ex.assist) ? ''
    : ex.assist ? 'A ' + fmtNum(Math.abs(t.kg)) : ex.doppio && t.kg > 0 ? fmtNum(t.kg) + '+' + fmtNum(t.kg) : fmtNum(t.kg);
  const corpo = kg && rip ? kg + ' × ' + rip : kg || (rip ? rip + ' rip' : '');
  return corpo ? 'target ' + corpo : '';
}

/** Il valore che la seduta ha davvero (null se la riga mostra il proposto: target o ultima volta, INV-078). */
function scrittoIn(c: InfoCella, campo: Campo): number | null {
  return c[campo].origine === 'scritto' ? c[campo].valore : null;
}

/** Display iniziale: per gli assistiti «Assistito» se il valore è negativo o nullo (bp-3 §7.5). */
function displayDi(ex: EsercizioPiatto, campo: Campo, v: number | null): StatoDisplay {
  const d = daNumero(v);
  if (campo === 'kg' && ex.assist && (v === null || v <= 0)) d.negativo = true;
  return d;
}

/** Passo di ↑/↓ e unità dei tasti rapidi. */
function passoCampo(ex: EsercizioPiatto, campo: Campo, rt: boolean): number {
  if (campo === 'kg') return ex.passo || 2.5;
  return rt || ex.tipo === 'tempo' ? 5 : 1;
}

/** WCAG 2.5.3 (axe label-content-name-mismatch): ogni aria-label contiene le parole del testo visibile, nello stesso
 *  ordine, e ci aggiunge solo l'unità («Ultima: 6» → «Ultima: 6 ripetizioni»). */
function etichettaRapido(t: Tasto, ex: EsercizioPiatto, campo: Campo, rt: boolean, negativo: boolean): { testo: string; aria: string; attr: string } {
  if (t.tipo === 'dischi') return { testo: '🧮 Dischi', aria: 'Dischi sul bilanciere', attr: 'data-tasto="dischi"' };
  const unita = (v: number, assistenza: boolean): string => campo === 'kg' ? (ex.assist ? (assistenza ? ' chili di assistenza' : ' chili di zavorra') : ' chili')
    : rt ? ' RT' : ex.tipo === 'tempo' ? ' secondi' : Math.abs(v) === 1 ? ' ripetizione' : ' ripetizioni';
  if (t.tipo === 'ultima') {
    const testoUltima = 'Ultima: ' + (campo === 'kg' && ex.assist && t.v < 0 ? 'A ' : '') + fmtNum(Math.abs(t.v));
    return { testo: testoUltima, aria: testoUltima + unita(t.v, t.v < 0), attr: 'data-tasto="ultima" data-v="' + String(t.v) + '"' };
  }
  const d = t.tipo === 'passo' ? t.d : 0;
  const n = fmtNum(Math.abs(d));
  const assist = campo === 'kg' && ex.assist;
  return { testo: (d < 0 ? '−' : '+') + n + (assist ? ' assist.' : ''),
    aria: (d < 0 ? 'Meno ' : 'Più ') + n + (assist ? ' assist.,' : '') + unita(d, negativo), attr: 'data-tasto="passo" data-d="' + String(d) + '"' };
}

function htmlDisplay(a: Aperto, campo: Campo): string {
  const ex = a.cella.ex, st = a.display[campo], v = valore(st), rt = a.b.i < 0;
  const r = regolaCampo(campo, ex);
  const pref = campo === 'kg' && ex.assist && v !== null ? (st.negativo ? 'A ' : '+ ') : '';
  const vuoto = st.testo === '';
  const segnaposto = campo === 'reps' && a.cella.max ? (a.cella.ultimaReps !== null ? 'max (' + String(a.cella.ultimaReps) + ')' : 'max') : '';
  const attivo = a.b.campo === campo;
  const aria = (campo === 'kg' ? 'Carico' : rt ? 'RT fatte' : ex.tipo === 'tempo' ? 'Secondi' : 'Ripetizioni') +
    (rt ? '' : a.cella.lato ? ' lato ' + a.cella.lato : ' serie ' + String(a.b.i + 1));
  return '<div class="cs-display tnum' + (attivo ? ' attivo' : '') + (attivo && st.fresco && !vuoto ? ' fresco' : '') + (vuoto ? ' vuoto' : '') +
    '" role="spinbutton" tabindex="' + (attivo ? '0' : '-1') + '" data-a="campo" data-campo="' + campo +
    '" data-testid="cassetto-display-' + campo + '" aria-label="' + esc(aria) + '" aria-valuemin="0" aria-valuemax="' + String(r.max) + '"' +
    (v === null ? '' : ' aria-valuenow="' + String(Math.abs(v)) + '"') + ' aria-valuetext="' + esc(testoAria(st, ex, campo)) + '">' +
    (pref ? '<i class="cs-pref">' + pref + '</i>' : '') + (vuoto ? '<span class="cs-segnaposto">' + esc(segnaposto) + '</span>' : esc(st.testo)) +
    '</div>';
}

/** Tutto il contenuto del cassetto (puro rispetto allo stato `a`). */
function htmlCassetto(a: Aperto, timer: string): string {
  const ex = a.cella.ex, rt = a.b.i < 0, campo = a.b.campo;
  const kgAttivo = campo === 'kg', r = regolaCampo(campo, ex);
  const titolo = ex.nome + (rt ? ' · RT' : a.cella.lato ? ' · ' + a.cella.lato : ' · serie ' + String(a.b.i + 1) + '/' + String(ex.serie));
  const target = rt ? '' : testoTarget(ex, a.b.i);
  const rapidi = tastiRapidi(ex, rt ? 'rt' : campo, rt ? null : a.ultima[campo]);
  const assist = kgAttivo && ex.assist;
  const neg = a.display.kg.negativo;
  const campi = a.campi.map((c) =>
    '<div class="cs-campo' + (c === campo ? ' attivo' : '') + '"><span class="cs-etichetta">' + esc(etichettaCampo(ex, c, rt)) + '</span>' +
    (c === 'kg' && ex.assist
      ? '<div class="cs-seg" role="radiogroup" aria-label="Tipo di carico">' +
        '<button role="radio" aria-checked="' + String(neg) + '" class="' + (neg ? 'on' : '') + '" data-a="assistito">' + esc(testo('cassetto.assistito')) + '</button>' +
        '<button role="radio" aria-checked="' + String(!neg) + '" class="' + (neg ? '' : 'on') + '" data-a="zavorra">' + esc(testo('cassetto.zavorra')) + '</button></div>'
      : '') +
    htmlDisplay(a, c) + '</div>').join('');
  const cifra = (c: string): string => '<button class="cs-tasto" data-tasto="' + c + '">' + c + '</button>';
  const sinistro = assist
    ? '<button class="cs-tasto cs-fn" data-tasto="segno" aria-label="Assist.: assistito o zavorra">± Assist.</button>'
    : '<button class="cs-tasto cs-fn" data-tasto="ripristina" aria-label="Torna al valore proposto">↺</button>';
  const altro = a.campi.find((c) => c !== campo);
  return '<div class="cs-maniglia" aria-hidden="true"></div>' +
    '<div class="cs-testa"><div class="cs-tit"><b id="cassetto-titolo">' + esc(titolo) + '</b>' +
      (target ? '<span class="cs-target">' + esc(target) + '</span>' : '') + '</div>' +
      '<span class="cs-timer tnum" data-testid="cassetto-timer"' + (timer ? '' : ' hidden') + '>' + esc(timer) + '</span>' +
      '<button class="cs-x" data-a="chiudi-cassetto" aria-label="Chiudi il tastierino">✕</button></div>' +
    '<p class="cs-msg" data-testid="cassetto-messaggio" role="status"' + (a.messaggio ? '' : ' hidden') + '>' + esc(a.messaggio) + '</p>' +
    // CTA in alto, subito sotto il messaggio (SPEC Forge §4.6): sticky in testa al cassetto, sopra campi e tasti
    '<button class="cs-conferma" data-a="conferma">' + esc(etichettaConferma(rt ? { rt: true } : a.cella)) + '</button>' +
    '<div class="cs-campi' + (a.campi.length === 1 ? ' uno' : '') + '">' + campi + '</div>' +
    '<div class="cs-rapidi">' + rapidi.map((t) => {
      const e = etichettaRapido(t, ex, campo, rt, neg);
      return '<button class="cs-rapido tnum" ' + e.attr + ' aria-label="' + esc(e.aria) + '">' + esc(e.testo) + '</button>';
    }).join('') + '</div>' +
    '<div class="cs-tasti">' +
      cifra('7') + cifra('8') + cifra('9') +
      '<button class="cs-tasto cs-fn" data-tasto="cancella" aria-label="Cancella una cifra">⌫</button>' +
      cifra('4') + cifra('5') + cifra('6') +
      '<button class="cs-tasto cs-fn" data-tasto="azzera" aria-label="Svuota">C</button>' +
      cifra('1') + cifra('2') + cifra('3') +
      '<button class="cs-tasto cs-fn" data-tasto="virgola" aria-label="Virgola"' + (r.decimali ? '' : ' disabled') + '>,<sup>.</sup></button>' +
      sinistro +
      '<button class="cs-tasto' + (altro ? '' : ' largo') + '" data-tasto="0">0</button>' +
      // WCAG 2.5.3: il nome comincia col testo visibile «Avanti → Rip» (la freccia non si legge)
      (altro ? '<button class="cs-tasto cs-avanti" data-tasto="avanti" aria-label="' +
        (altro === 'kg' ? 'Avanti Kg: passa al carico' : 'Avanti Rip: passa alle ripetizioni') + '">Avanti → ' + (altro === 'kg' ? 'Kg' : 'Rip') + '</button>' : '') +
    '</div>';
}

/** Tasto da un bottone [data-tasto] (§5.3). */
function tastoDi(el: HTMLElement): Tasto | null {
  const t = el.dataset['tasto'] ?? '';
  if (eCifra(t)) return { tipo: 'cifra', c: t };
  switch (t) {
    case 'virgola': return { tipo: 'decimale' };
    case 'cancella': case 'azzera': case 'segno': case 'ripristina': case 'avanti': case 'dischi': return { tipo: t };
    case 'passo': {
      const d = Number(el.dataset['d']);
      return Number.isFinite(d) ? { tipo: 'passo', d } : null;
    }
    case 'ultima': {
      const v = Number(el.dataset['v']);
      return Number.isFinite(v) ? { tipo: 'ultima', v } : null;
    }
    default: return null;
  }
}

/** Le righe della serie in lista e in modalità trainer (P08): `[data-ex] .serie[data-i]`. */
function righe(doc: Document, b: BersaglioCassetto): HTMLElement[] {
  return Array.from(doc.querySelectorAll<HTMLElement>('[data-ex]')).filter((el) => el.dataset['ex'] === b.exId)
    .flatMap((el) => Array.from(el.querySelectorAll<HTMLElement>('.serie')).filter((r) => r.dataset['i'] === String(b.i)));
}

export function creaCassetto(host: HTMLElement, s: () => Servizi): ApiCassetto & { distruggi(): void } {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  let a: Aperto | null = null;
  let orologio: number | null = null;

  const avvisa = (): void => { doc.dispatchEvent(new CustomEvent(EVENTO_CASSETTO)); };

  function testoTimer(sv: Servizi): string {
    const t = sv.motore.stato();
    if (!t) return '';
    const ms = t.fine - sv.adesso();
    return ms > 0 ? '⏱ ' + testoMss(ms) : 'VAI!';
  }

  /** Rilegge la cella dal modello; se non c'è più (seduta chiusa altrove, cambio di giorno) chiude e dà null. */
  function rileggi(): Aperto | null {
    if (!a) return null;
    const c = s().serie.cella(a.b);
    if (!c) {
      chiudi('val');
      return null;
    }
    a.cella = c;
    return a;
  }

  /** Ogni 500 ms: conto in testata ed etichetta della conferma (la serie può essere diventata fatta nel frattempo). */
  function tic(): void {
    const x = rileggi();
    if (!x) return;
    const el = host.querySelector<HTMLElement>('[data-testid="cassetto-timer"]');
    if (el) {
      const t = testoTimer(s());
      if (el.textContent !== t) el.textContent = t;
      el.hidden = t === '';
    }
    const conf = host.querySelector<HTMLElement>('[data-a="conferma"]');
    const et = etichettaConferma(x.b.i < 0 ? { rt: true } : x.cella);
    if (conf && conf.textContent !== et) conf.textContent = et;
  }

  /** Ridisegna e rimette il fuoco sul tasto equivalente (VoiceOver non salta a inizio pagina). */
  function disegna(): void {
    if (!a) return;
    const att = doc.activeElement;
    const chiave = att instanceof HTMLElement && host.contains(att)
      ? att.dataset['tasto'] !== undefined ? '[data-tasto="' + att.dataset['tasto'] + '"]' + (att.dataset['d'] ? '[data-d="' + att.dataset['d'] + '"]' : '')
        : att.dataset['a'] === 'campo' ? '.cs-display.attivo' : att.dataset['a'] ? '[data-a="' + att.dataset['a'] + '"]' : null
      : null;
    host.innerHTML = htmlCassetto(a, testoTimer(s()));
    if (chiave) host.querySelector<HTMLElement>(chiave)?.focus({ preventScroll: true });
    const h = Math.round(host.getBoundingClientRect().height);
    if (h > 0) doc.documentElement.style.setProperty('--cassetto-h', String(h) + 'px');
  }

  function evidenzia(b: BersaglioCassetto | null): void {
    for (const el of Array.from(doc.querySelectorAll('.serie.in-modifica'))) el.classList.remove('in-modifica');
    if (!b) return;
    for (const r of righe(doc, b)) {
      r.classList.add('in-modifica');
      if (typeof r.scrollIntoView === 'function' && r.offsetParent !== null) r.scrollIntoView({ block: 'nearest' });
    }
  }

  function annuncia(): void {
    const zona = doc.getElementById('annunci');
    const d = host.querySelector<HTMLElement>('.cs-display.attivo');
    if (zona && d) zona.textContent = (d.getAttribute('aria-label') ?? '') + ', ' + (d.getAttribute('aria-valuetext') ?? '');
  }

  /** Scrittura continua: solo se il valore è diverso da quello della seduta, riletto ogni volta (una scrittura fallita
   *  dentro esegui, per esempio ErroreOccupato, lascia il modello com'era e la prossima la ripete). */
  function scrivi(campo: Campo): void {
    const x = rileggi();
    if (!x) return;
    x.toccati[campo] = true;
    const v = valore(x.display[campo]);
    if (v === scrittoIn(x.cella, campo)) return;
    const b: BersaglioCassetto = { exId: x.b.exId, i: x.b.i, campo };
    const sv = s();
    sv.esegui('cassetto.valore', () => sv.serie.imposta(b, v));
  }

  function cambiaCampo(campo: Campo): void {
    if (!a || !a.campi.includes(campo) || a.b.campo === campo) return;
    a.b = { exId: a.b.exId, i: a.b.i, campo };
    a.display[campo] = { ...a.display[campo], fresco: true };
    s().ui.cassetto = a.b;
    disegna();
    host.querySelector<HTMLElement>('.cs-display.attivo')?.focus({ preventScroll: true });
    annuncia();
  }

  function ripristina(): void {
    const x = rileggi();
    if (!x) return;
    const campo = x.b.campo, b = x.b, sv = s();
    x.toccati[campo] = false;
    if (scrittoIn(x.cella, campo) !== null) sv.esegui('cassetto.valore', () => sv.serie.imposta(b, null));
    // la cella torna a mostrare il proposto (target o ultima volta, INV-078): lo si rilegge dalle azioni
    const y = rileggi();
    if (!y) return;
    y.display[campo] = displayDi(y.cella.ex, campo, y.cella[campo].valore);
    disegna();
  }

  /** bp-3 §7.7 passo 1 (e §7.6, niente perdite): riscrive i campi toccati, così una scrittura fallita dentro esegui
   *  (ErroreOccupato) si ripete, e dice se la seduta ha davvero i valori digitati. false → la seduta non li ha ancora
   *  (esegui ha già mostrato il toast): chi chiama lascia il cassetto com'è, con display e toccati, e non spunta. */
  function salvaToccati(): boolean {
    const prima = a;
    if (!prima) return true;
    for (const c of prima.campi) if (prima.toccati[c]) scrivi(c);
    const x = rileggi();
    return !x || x.campi.every((c) => !x.toccati[c] || scrittoIn(x.cella, c) === valore(x.display[c]));
  }

  function conferma(): void {
    if (!a) return;
    if (!salvaToccati()) {
      s().aptica.vibra('annulla', 'tocco');
      return;
    }
    // si decide sulla cella riletta: se nel frattempo la serie è diventata fatta (✓ della riga, plank segnato da solo,
    // INV-128) il tocco salva e chiude (passo 5) e non chiama di nuovo spunta, che è l'azione del ✓ (INV-099)
    const x = rileggi();
    if (!x) return;
    const sv = s(), b = x.b, cella = x.cella;
    if (b.i >= 0 && !cella.fatta && cella.max && x.campi.includes('reps') && valore(x.display.reps) === null) {
      // INV-089 (r.2436–2442): niente spunta; vibrazione, cassetto sul campo reps, toast warn verbatim
      for (const e of esitoMaxSenzaReps(sv.dominio, b.exId, b.i)) {
        if (e.tipo === 'vibra') sv.aptica.vibra(e.firma, 'tocco');
        else if (e.tipo === 'toast') {
          sv.toast(e.testo, e.stile ?? undefined);
          x.messaggio = e.testo;
        } else if (e.tipo === 'chiediReps') {
          x.b = { exId: b.exId, i: b.i, campo: 'reps' };
          sv.ui.cassetto = x.b;
        }
      }
      disegna();
      host.querySelector<HTMLElement>('.cs-display.attivo')?.focus({ preventScroll: true });
      return;
    }
    const spunta = b.i >= 0 && !cella.fatta;
    chiudi(spunta ? 'ck' : 'val');
    if (spunta) sv.esegui('cassetto.conferma', () => sv.serie.spunta(b.exId, b.i));
    else sv.aptica.vibra('tap', 'tocco');
  }

  /** Segmentato [ Assistito | Zavorra ] (bp-3 §7.5): il valore assoluto resta, cambia il segno salvato. */
  function segno(negativo: boolean): void {
    if (!a || !a.cella.ex.assist || !a.campi.includes('kg')) return;
    const sv = s();
    sv.schermo.tocco();
    sv.aptica.vibra('step', 'tocco');
    if (a.b.campo !== 'kg') {
      a.b = { exId: a.b.exId, i: a.b.i, campo: 'kg' };
      sv.ui.cassetto = a.b;
    }
    if (a.display.kg.negativo !== negativo) {
      a.display.kg = { ...a.display.kg, negativo };
      scrivi('kg');
    }
    disegna();
  }

  function premiTasto(t: Tasto): void {
    if (!a) return;
    const sv = s(), ex = a.cella.ex, campo = a.b.campo;
    sv.schermo.tocco();
    switch (t.tipo) {
      case 'chiudi':
        sv.aptica.vibra('tap', 'tocco');
        chiudi('val');
        return;
      case 'conferma':
        conferma();
        return;
      case 'avanti': {
        const altro = a.campi.find((c) => c !== campo);
        if (!altro) return;
        sv.aptica.vibra('tap', 'tocco');
        cambiaCampo(altro);
        return;
      }
      case 'ripristina':
        sv.aptica.vibra('step', 'tocco');
        ripristina();
        return;
      case 'dischi': {
        if (campo !== 'kg' || !capaceDischi(ex)) return;
        sv.aptica.vibra('tap', 'tocco');
        const b = a.b;
        apriFoglioDischi(sv, ex, valore(a.display.kg), (v) => {
          // il foglio non scrive: è il tastierino a salvare (bp-3 §10.5), solo se è ancora sulla stessa serie
          if (!a || a.b.exId !== b.exId || a.b.i !== b.i) return;
          a.display.kg = daNumero(v);
          if (a.b.campo !== 'kg') a.b = { exId: b.exId, i: b.i, campo: 'kg' };
          scrivi('kg');
          disegna();
          // il foglio si è chiuso: fuoco e annuncio sul valore appena messo (Safari non dà il fuoco ai bottoni toccati)
          host.querySelector<HTMLElement>('.cs-display.attivo')?.focus({ preventScroll: true });
          annuncia();
        });
        return;
      }
      default: {
        const prima = a.display[campo];
        const dopo = premi(prima, t, regolaCampo(campo, ex));
        if (dopo === prima) {
          sv.aptica.vibra('annulla', 'tocco');          // tasto rifiutato (oltre il massimo, virgola sui campi interi)
          return;
        }
        sv.aptica.vibra('step', 'tocco');               // r.1063
        a.display[campo] = dopo;
        a.messaggio = '';
        scrivi(campo);
        disegna();
      }
    }
  }

  /** Sotto un .sheet.alto (i dischi: fixed, inset 0, --z-foglio-alto sopra --z-cassetto) il dito non arriva al
   *  cassetto: un clic che arriva lo stesso viene da un fuoco uscito dal foglio modale (Invio o Spazio da tastiera,
   *  lettore di schermo) e non deve scrivere né spuntare la serie sotto il foglio (bp-3 §7.8, §10.5). */
  function suClick(e: MouseEvent): void {
    const t = e.target;
    if (!a || !(t instanceof Element) || doc.querySelector('.sheet.alto') !== null) return;
    const el = t.closest<HTMLElement>('[data-tasto],[data-a]');
    if (!el || !host.contains(el) || (el instanceof HTMLButtonElement && el.disabled)) return;
    if (el.dataset['tasto'] !== undefined) {
      const tasto = tastoDi(el);
      if (tasto) premiTasto(tasto);
      return;
    }
    const sv = s();
    switch (el.dataset['a']) {
      case 'chiudi-cassetto': premiTasto({ tipo: 'chiudi' }); break;
      case 'conferma': premiTasto({ tipo: 'conferma' }); break;
      case 'campo': {
        const c = el.dataset['campo'];
        if (c === 'kg' || c === 'reps') {
          if (c !== a.b.campo) sv.aptica.vibra('tap', 'tocco');
          cambiaCampo(c);
        }
        break;
      }
      case 'assistito': segno(true); break;
      case 'zavorra': segno(false); break;
    }
  }

  /** Tastiera fisica (bp-3 §7.8), solo a cassetto aperto e mai mentre si scrive in un campo di testo o c'è un foglio
   *  aperto (aria-modal, per esempio i dischi sopra il cassetto): anche col fuoco caduto su <body> nessun tasto scrive
   *  la seduta sotto il dialogo. */
  function suTastiera(e: KeyboardEvent): void {
    if (!a || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || doc.querySelector('.sheet') !== null) return;
    const t = e.target;
    if (t instanceof Element && t.closest('input, textarea, select, [contenteditable="true"], .sheet')) return;
    const campo = a.b.campo, ex = a.cella.ex, rt = a.b.i < 0;
    const tasto = tastoDaTastiera(e.key, passoCampo(ex, campo, rt), regolaCampo(campo, ex).max);
    if (!tasto) return;
    const suDisplay = t instanceof Element && t.closest('.cs-display') !== null;
    // Tab cambia campo solo dal display; Invio su un bottone resta il clic del bottone
    if (tasto.tipo === 'avanti' && (!suDisplay || a.campi.length < 2)) return;
    if (tasto.tipo === 'conferma' && t instanceof HTMLButtonElement) return;
    e.preventDefault();
    premiTasto(tasto);
  }

  /** 'ck': il ✓ della riga dopo una conferma; 'val': il bottone-valore `b.campo` (quello di partenza). */
  function fuocoSu(b: BersaglioCassetto, dove: 'ck' | 'val'): void {
    const r = righe(doc, b).find((x) => x.offsetParent !== null) ?? righe(doc, b)[0];
    const el = r?.querySelector<HTMLElement>(dove === 'ck' ? 'button.ck' : 'button.val[data-f="' + b.campo + '"]') ?? r?.querySelector<HTMLElement>('button.val');
    el?.focus({ preventScroll: true });
  }

  function chiudi(dove: 'ck' | 'val' = 'val'): void {
    if (!a) return;
    const b = dove === 'ck' ? a.b : a.partenza;
    a = null;
    if (orologio !== null) win?.clearInterval(orologio);
    orologio = null;
    doc.removeEventListener('keydown', suTastiera);
    evidenzia(null);
    host.classList.remove('aperto');
    host.hidden = true;
    host.innerHTML = '';
    doc.body.classList.remove('cassetto-aperto');
    s().ui.cassetto = null;
    fuocoSu(b, dove);
    avvisa();
  }

  function apri(b: BersaglioCassetto): void {
    const sv = s();
    if (sv.modo === 'trainer' || sv.archivio.modalita === 'sola-lettura') return;
    // già aperto (un altro bottone-valore, o lo stesso toccato di nuovo): il display si rifà dal modello, quindi prima
    // i campi toccati devono esserci; se la scrittura fallisce ancora il cassetto resta dov'è, col valore digitato
    if (a && !salvaToccati()) {
      sv.aptica.vibra('annulla', 'tocco');
      return;
    }
    const cella = sv.serie.cella(b);
    if (!cella) return;
    const ex = cella.ex;
    const campi = campiDi(ex, b.i);
    const campo: Campo = campi.includes(b.campo) ? b.campo : 'reps';
    const eraAperto = a !== null;
    a = {
      b: { exId: b.exId, i: b.i, campo }, partenza: { exId: b.exId, i: b.i, campo: b.campo }, cella, campi,
      display: { kg: displayDi(ex, 'kg', cella.kg.valore), reps: displayDi(ex, 'reps', cella.reps.valore) },
      toccati: { kg: false, reps: false },
      ultima: { kg: b.i >= 0 ? ultimaSerie(sv.dominio, b.exId, b.i)?.kg ?? null : null, reps: b.i >= 0 ? cella.ultimaReps : null },
      messaggio: '',
    };
    sv.ui.cassetto = a.b;
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'false');
    host.setAttribute('aria-labelledby', 'cassetto-titolo');
    host.hidden = false;
    host.classList.add('aperto');
    doc.body.classList.add('cassetto-aperto');
    disegna();
    evidenzia(a.b);
    if (!eraAperto) {
      doc.addEventListener('keydown', suTastiera);
      if (win) orologio = win.setInterval(tic, 500);
    }
    host.querySelector<HTMLElement>('.cs-display.attivo')?.focus({ preventScroll: true });
    annuncia();
    if (!eraAperto) avvisa();
  }

  host.addEventListener('click', suClick);
  host.hidden = true;

  return {
    apri,
    chiudi: () => { chiudi('val'); },
    aperto: () => (a ? a.b : null),
    distruggi(): void {
      chiudi('val');
      host.removeEventListener('click', suClick);
    },
  };
}
