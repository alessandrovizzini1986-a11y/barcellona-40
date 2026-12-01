/* Spotlight Tour: il motore (D-T1, D-T7…D-T10; SPEC-TOUR §2, §5 con le correzioni della CRITICA). Un'istanza per pagina,
   creata all'avvio sull'host #tutHost; i percorsi sono dati (percorsi.ts), la geometria è pura (geometria.ts).
   - Ogni passo: tab giusta (router.mostra senza opzioni + assicuraDisegnata), due frame, attesa del bersaglio (al massimo
     ATTESA_BERSAGLIO_FRAME frame: si contano i frame, mai Date.now, che nei test può essere fermo), scorrimento calcolato a
     mano in due passate, più una di correzione se serve (mai scrollIntoView: .serie ha uno scroll-margin di 524 px), poi
     misura, buco, anello e card; dopo CONTROLLO_TARDIVO_MS si ricontrolla la posizione e, se serve, si corregge (e
     si ricontrolla, fino a CONTROLLI_TARDIVI volte).
     Le due passate servono perché la testata si compatta oltre i 60 px e lo scroll anchoring sposta tutto; il piano
     evita la fascia in cui la testata oscilla, che dipende da com'è la testata adesso (body.scrolled): 61–130 se è
     aperta, 1–60 se è compatta (CRITICA G1, fuoriDallaFascia).
   - La radice .tut è lo scudo: prende ogni tocco, anche nel buco, così sotto il tour non parte nessuna azione (D-T8).
     Il tour NON SCRIVE MAI dati: chiude il cassetto se è aperto (chiudi() non scrive) e non apre fogli, dischi né timer.
     Le uniche scritture sono le chiavi del percorso, a '1', alla chiusura con Salta, Esc o l'ultimo bottone (D-T2, D-T3);
     un errore chiude senza chiavi (il tour ripartirà) e lascia una voce in diagnostica (che nel proprietario, da
     'info' in su, finisce nel kv «diagnostica» di IndexedDB: CRITICA B2).
   - Fra un passo e l'altro ogni attesa controlla `giro`: due tocchi veloci avanzano di un passo, mai due disegni
     sovrapposti; Avanti e Indietro valgono solo a card pronta, Esc sempre.
   - Ridisegno a ogni scorrimento (un frame), riallineamento a ogni ridimensionamento o rotazione; stili scritti solo se
     cambiano. Tour chiuso = #tutHost vuoto e nessun ascoltatore, salvo il click delegato registrato una volta qui. */
import { EVENTO_RIEPILOGO } from '../../ui/storico/riepilogo.ts';
import type { IdVista, Servizi } from '../../types.ts';
import { chiuseConSerie } from '../../dominio/metriche.ts';
import { annota, tenta } from '../../errori/diagnostica.ts';
import { riduciMovimento } from '../../ui/dom.ts';
import { testo } from '../../ui/testi.ts';
import { GEOMETRIA, buco, pianoScorrimento, posizionaCard, raggioDi, tracciaVelo, unisci, type Rett, type Zone } from './geometria.ts';
import type { Passo, Percorso } from './percorsi.ts';

export type OrigineTour = 'auto' | 'aiuto';
export interface Tour {
  /** Apre il percorso al passo 1. Ignorata se il tour è già aperto; con 'auto' ignorata anche se in questo caricamento
   *  della pagina il tour è già stato aperto una volta (anche se poi chiuso). */
  apri(p: Percorso, origine: OrigineTour): void;
  /** Come [data-a=tut-avanti]: passo dopo, o chiusura 'fine' all'ultimo. Ignorata se la card non è pronta. */
  avanti(): void;
  /** Come [data-a=tut-indietro]. Ignorata al passo 1 o se la card non è pronta. */
  indietro(): void;
  /** 'salta' = Salta o Esc; 'fine' = ultimo bottone. Scrive le chiavi del percorso. Idempotente. */
  chiudi(motivo: 'salta' | 'fine'): void;
  /** Rimisura e ridisegna buco, anello e card al prossimo frame, senza scorrere (no-op se la card non è pronta). */
  ridisegna(): void;
  /** Rifà il passo corrente da capo (testo, bersaglio, scorrimento): dopo che i dati sotto sono cambiati (CRITICA M6). */
  rinfresca(): void;
  aperto(): boolean;
  /** Indice 0-based del passo, -1 se chiuso. */
  passo(): number;
}
export interface OpzioniTour { readonly storage: Pick<Storage, 'setItem'> | null }

/** ~500 ms a 60 Hz: dopo, il passo va al centro senza buco. */
export const ATTESA_BERSAGLIO_FRAME = 30;
/** ~1 s a 60 Hz: tetto di un'animazione di scorrimento. */
export const SCORRI_MAX_FRAME = 60;
/** Frame concessi allo scorrimento dolce per partire: finché non si è mosso, i frame fermi non contano (CPU contesa). */
const AVVIO_SCORRIMENTO_FRAME = 12;
/** Frame fermi di fila perché uno scorrimento sia finito: dolce (coi frame lenti scrollY resta indietro) e istantaneo. */
const FERMI_DOLCE = 4, FERMI_ISTANTANEO = 2;
/** Passate di porta(): la prima (dolce, se ammesso) e due di correzione istantanee; ci si ferma appena si è arrivati. */
const PASSATE = 3;
const USCITA_MS = 160;                 // = --dur-rapida: la card vecchia sfuma
const RIALLINEA_MS = 120;
const CONTROLLO_TARDIVO_MS = 300;      // corpi disegnati in idle, grafici: si ricontrolla la posizione
/** Controlli tardivi al massimo: si ripete solo se l'ultimo ha dovuto correggere (un'animazione di scorrimento ancora viva,
 *  coi frame lenti, che nemmeno lo scorrimento istantaneo ha fermato). */
const CONTROLLI_TARDIVI = 3;

const SCHELETRO = '<div class="tut" data-percorso="" data-passo="" data-lato="" data-bersaglio="" data-unione="">' +
  '<div class="tut-zona"></div><div class="tut-velo" aria-hidden="true"></div>' +
  '<div class="tut-anello" aria-hidden="true" hidden></div><div class="tut-posto">' +
  '<section class="tut-card" role="dialog" aria-modal="true" aria-labelledby="tut-titolo" aria-describedby="tut-testo" tabindex="-1">' +
  '<div class="tut-testa"><span class="tut-icona" aria-hidden="true"></span><span class="tut-n"></span>' +
  '<button type="button" class="tut-salta" data-a="tut-salta">Salta</button></div>' +
  '<h2 class="tut-titolo" id="tut-titolo"></h2><p class="tut-testo" id="tut-testo"></p>' +
  '<div class="tut-nav"><button type="button" class="tut-b" data-a="tut-indietro">Indietro</button>' +
  '<button type="button" class="tut-b pri" data-a="tut-avanti">Avanti</button></div>' +
  '<p class="tut-annuncio" aria-live="polite"></p></section></div></div>';

/** Tasti che farebbero scorrere la pagina sotto il velo. */
const TASTI_SCORRIMENTO = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

interface Nodi {
  radice: HTMLElement; zona: HTMLElement; velo: HTMLElement; anello: HTMLElement; posto: HTMLElement; card: HTMLElement;
  icona: HTMLElement; numero: HTMLElement; titolo: HTMLElement; testo: HTMLElement; annuncio: HTMLElement;
  salta: HTMLButtonElement; indietro: HTMLButtonElement; avanti: HTMLButtonElement;
}
interface Trovato { el: Element; sel: string; unione: string | null; t: Rett; mv: number; cima: boolean }

/** Visibile = né dentro un [hidden] né a 0×0 (display:none, anche body.trainer .noshare). */
function visibile(el: Element | null): el is Element {
  if (!el || el.closest('[hidden]') !== null) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function rett(el: Element): Rett {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

function nodo<T extends HTMLElement>(radice: HTMLElement, sel: string): T {
  const el = radice.querySelector<T>(sel);
  if (!el) throw new Error('tour: manca ' + sel);
  return el;
}

export function creaTour(s: Servizi, host: HTMLElement, opz: OpzioniTour): Tour {
  const doc = host.ownerDocument;
  const win = doc.defaultView ?? window;
  let stato: 'chiuso' | 'preparazione' | 'pronto' = 'chiuso';
  let giro = 0;
  let indice = -1;
  let percorso: Percorso | null = null;
  let origine: OrigineTour = 'auto';
  let aperture = 0;
  let partenza: { vista: IdVista; y: number } = { vista: 'allenamento', y: 0 };
  let n: Nodi | null = null;
  let ultimo: Record<string, string> = {};
  const timeout = new Set<number>();
  const frameAttesi = new Set<number>();
  let ridisegnoInCoda = false;
  let timerRiallinea: number | null = null;

  // ---------------- attese tracciate (chiudi le cancella tutte) ----------------
  const attendi = (ms: number): Promise<void> => new Promise((ok) => {
    const id = win.setTimeout(() => { timeout.delete(id); ok(); }, ms);
    timeout.add(id);
  });
  const frame = (): Promise<void> => new Promise((ok) => {
    const id = win.requestAnimationFrame(() => { frameAttesi.delete(id); ok(); });
    frameAttesi.add(id);
  });
  const dueFrame = async (): Promise<void> => { await frame(); await frame(); };
  const cancellaPendenti = (): void => {
    for (const id of timeout) win.clearTimeout(id);
    for (const id of frameAttesi) win.cancelAnimationFrame(id);
    timeout.clear();
    frameAttesi.clear();
    if (timerRiallinea !== null) win.clearTimeout(timerRiallinea);
    timerRiallinea = null;
    ridisegnoInCoda = false;
  };

  /** Scrive una proprietà di stile solo se cambia (niente ricalcoli né tremolii); '' toglie la dichiarazione. */
  const scrivi = (nome: string, el: HTMLElement, prop: string, valore: string): void => {
    const k = nome + '.' + prop;
    if (ultimo[k] === valore) return;
    ultimo[k] = valore;
    if (valore === '') el.style.removeProperty(prop);
    else el.style.setProperty(prop, valore);
  };

  // ---------------- misure ----------------
  const risolvi = (p: Passo): Trovato | null => {
    for (const b of p.bersagli) {
      const el = doc.querySelector(b.sel);
      if (!visibile(el)) continue;
      let t = rett(el);
      let unione: string | null = null;
      const u = b.unione ? doc.querySelector(b.unione) : null;
      if (b.unione && visibile(u)) { t = unisci(t, rett(u)); unione = b.unione; }
      return { el, sel: b.sel, unione, t, mv: b.margineV ?? GEOMETRIA.margine, cima: b.cima === true };
    }
    return null;
  };

  const cerca = async (p: Passo, mio: number): Promise<Trovato | null> => {
    for (let f = 0; ; f++) {
      const r = risolvi(p);
      if (r || f >= ATTESA_BERSAGLIO_FRAME) return r;
      await frame();
      if (mio !== giro) return null;
    }
  };

  const inPosizioneFissa = (el: Element): boolean => {
    for (let x: Element | null = el; x; x = x.parentElement) if (win.getComputedStyle(x).position === 'fixed') return true;
    return false;
  };

  /** Le zone dello schermo. Gli elementi fissi sotto il velo contano come la testata (il banner d'aggiornamento, sotto di
   *  lei) o come la Focus Bar (l'avviso «Recupero finito», sopra di lei): il bersaglio non ci finisce sotto e il buco non
   *  li scopre. Col bersaglio nella Focus Bar non contano né lei né l'avviso, che le sta sopra. */
  const misuraZone = (nn: Nodi, bersaglio: Element | null): Zone => {
    const rr = nn.radice.getBoundingClientRect();
    const vw = rr.width > 0 ? rr.width : win.innerWidth, vh = rr.height > 0 ? rr.height : win.innerHeight;
    const zr = nn.zona.getBoundingClientRect();
    const alto = zr.height > 0 ? zr.top : 8, fondoSicuro = zr.height > 0 ? zr.bottom : vh - 8;
    const testataEl = doc.getElementById('testata'), bannerEl = doc.getElementById('banner-aggiornamento');
    const testata = Math.max(visibile(testataEl) ? testataEl.getBoundingClientRect().bottom : 0,
      visibile(bannerEl) ? bannerEl.getBoundingClientRect().bottom : 0);
    const navEl = doc.querySelector('nav.tabs');
    const nav = visibile(navEl) ? navEl.getBoundingClientRect().top : vh;
    const fbEl = doc.getElementById('focus-bar'), avvisoEl = doc.getElementById('avviso-perso');
    const nellaFb = bersaglio !== null && fbEl !== null && fbEl.contains(bersaglio);
    const sopra = (el: Element | null): number => (!nellaFb && visibile(el) ? el.getBoundingClientRect().top : Infinity);
    const fb = Math.min(sopra(fbEl), sopra(avvisoEl));
    return {
      vw, vh, alto, testata, basso: Math.min(fondoSicuro, nav - 8, fb - 8),
      cimaBuco: testata + 2, fondoBuco: Math.min(nav, fb) - 2,
    };
  };

  /** Il bersaglio, gonfiato del margine verticale, esce dalla parte di schermo che il buco può mostrare. */
  const tagliato = (r: Trovato, z: Zone): boolean => r.t.y - r.mv < z.cimaBuco - 0.5 || r.t.y + r.t.h + r.mv > z.fondoBuco + 0.5;

  const maxScroll = (): number => Math.max(0, doc.documentElement.scrollHeight - doc.documentElement.clientHeight);

  /** La card prende l'altezza massima della zona PRIMA di misurarla: così la misura vale anche dopo una rotazione. */
  const altezzaCard = (nn: Nodi, z: Zone): number => {
    scrivi('card', nn.card, 'max-height', String(Math.max(0, Math.round(z.basso - z.alto))) + 'px');
    return nn.card.offsetHeight;
  };

  /** Scorre e aspetta che lo scorrimento si fermi (frame fermi di fila dopo la partenza, o il bersaglio raggiunto, o il
   *  tetto). Uno scorrimento dolce non ancora finito si ferma qui con uno istantaneo dove si trova: la passata dopo non
   *  si sovrappone mai a un'animazione viva, che la porterebbe oltre (giro 2, difetto 1). false = annullato. */
  const scorriA = async (y: number, dolce: boolean, mio: number): Promise<boolean> => {
    const da = win.scrollY;
    win.scrollTo({ top: y, behavior: dolce ? 'smooth' : 'instant' });
    let prima = da, fermi = 0, partito = false;
    for (let f = 0; f < SCORRI_MAX_FRAME; f++) {
      await frame();
      if (mio !== giro) return false;
      const ora = win.scrollY;
      if (Math.abs(ora - y) < 1) return true;
      partito = partito || Math.abs(ora - da) >= 0.5;
      fermi = Math.abs(ora - prima) < 0.5 && (partito || f >= AVVIO_SCORRIMENTO_FRAME) ? fermi + 1 : 0;
      prima = ora;
      if (fermi >= (dolce ? FERMI_DOLCE : FERMI_ISTANTANEO)) break;
    }
    if (dolce) win.scrollTo({ top: win.scrollY, behavior: 'instant' });
    return true;
  };

  /** Le passate di scorrimento (SPEC §2.4): misure nuove dopo ognuna, finché il bersaglio è dove il piano lo vuole (±4 px).
   *  La terza c'è solo se la seconda non è arrivata (un'animazione che non si è fermata in tempo): il piano evita la
   *  fascia instabile della testata, quindi le correzioni convergono. false = annullato (giro cambiato). */
  const porta = async (p: Passo, r0: Trovato, dolce: boolean, mio: number): Promise<boolean> => {
    let r: Trovato | null = r0;
    for (let k = 0; k < PASSATE && r; k++) {
      if (!n) return false;
      const z = misuraZone(n, r.el);
      const compatta = doc.body.classList.contains('scrolled');
      const voluto = pianoScorrimento(r.t, z, altezzaCard(n, z), win.scrollY, maxScroll(), compatta, r.mv);
      if (Math.abs(voluto - win.scrollY) < 4) break;
      if (!(await scorriA(voluto, dolce && k === 0, mio))) return false;
      await dueFrame();
      if (mio !== giro) return false;
      r = risolvi(p);
    }
    return true;
  };

  // ---------------- disegno ----------------
  const disegna = (): void => {
    const p = percorso?.passi[indice];
    if (!n || !p) return;
    const r = risolvi(p);
    const z = misuraZone(n, r?.el ?? null);
    const c = altezzaCard(n, z);
    const pos = posizionaCard(r ? buco(r.t, z, r.mv) : null, z, c, r?.cima);
    scrivi('velo', n.velo, 'clip-path', tracciaVelo(pos.buco, z.vw, z.vh));
    if (pos.buco) {
      const b = pos.buco, raggio = raggioDi(b);
      n.anello.hidden = false;
      scrivi('anello', n.anello, 'width', String(b.w) + 'px');
      scrivi('anello', n.anello, 'height', String(b.h) + 'px');
      scrivi('anello', n.anello, 'transform', 'translate3d(' + String(b.x) + 'px,' + String(b.y) + 'px,0)');
      // CRITICA B4: sui buchi bassi gli angoli dell'anello seguono quelli del velo
      scrivi('anello', n.anello, 'border-radius', raggio < GEOMETRIA.raggio ? String(raggio) + 'px' : '');
    } else {
      n.anello.hidden = true;
    }
    scrivi('posto', n.posto, 'transform', 'translate3d(0,' + String(pos.y) + 'px,0)');
    n.radice.dataset['lato'] = pos.lato;
    n.radice.dataset['bersaglio'] = r?.sel ?? '';
    n.radice.dataset['unione'] = r?.unione ?? '';
  };

  const disegnaProtetto = (): void => {
    try {
      disegna();
    } catch (e) {
      annota('errore', 'tour', e);
      termina('errore');
    }
  };

  const pianificaDisegno = (): void => {
    if (stato !== 'pronto' || ridisegnoInCoda) return;
    ridisegnoInCoda = true;
    void frame().then(() => {
      ridisegnoInCoda = false;
      if (stato === 'pronto') disegnaProtetto();
    });
  };

  const scriviCard = (nn: Nodi, p: Percorso, i: number): void => {
    const passo = p.passi[i];
    if (!passo) return;
    const tot = p.passi.length;
    nn.icona.textContent = passo.icona;
    nn.numero.textContent = String(i + 1) + ' / ' + String(tot);
    nn.titolo.textContent = passo.titolo;
    nn.testo.textContent = passo.testoSenzaDati !== undefined && chiuseConSerie(s.dominio).length === 0 ? passo.testoSenzaDati : passo.testo;
    nn.indietro.disabled = i === 0;
    nn.avanti.textContent = i === tot - 1 ? p.ultimo : 'Avanti';
  };

  /** Annuncio del passo dentro il dialog (CRITICA M4: fuori, con aria-modal, VoiceOver lo ignorerebbe). */
  const annuncia = (nn: Nodi, p: Percorso, i: number): void => {
    nn.annuncio.textContent = '';
    const mio = giro;
    void frame().then(() => {
      if (mio === giro && n === nn) nn.annuncio.textContent = 'Passo ' + String(i + 1) + ' di ' + String(p.passi.length) + ': ' + (p.passi[i]?.titolo ?? '');
    });
  };

  // ---------------- un passo ----------------
  const prepara = async (i: number, primo: boolean): Promise<void> => {
    const mio = ++giro;
    const p = percorso, nn = n, passo = percorso?.passi[i];
    if (!p || !nn || !passo) return;
    stato = 'preparazione';
    nn.radice.classList.remove('pronto');
    scrivi('velo', nn.velo, 'clip-path', '');
    if (!primo && !riduciMovimento(win)) {
      await attendi(USCITA_MS);
      if (mio !== giro) return;
    }
    scriviCard(nn, p, i);
    if (s.router.visibile() !== passo.v) s.router.mostra(passo.v);
    s.router.assicuraDisegnata(passo.v);
    await dueFrame();
    if (mio !== giro) return;
    const r = await cerca(passo, mio);
    if (mio !== giro) return;
    if (r && !inPosizioneFissa(r.el) && !(await porta(passo, r, !riduciMovimento(win), mio))) return;
    disegna();
    stato = 'pronto';
    nn.radice.classList.add('pronto');
    nn.radice.dataset['passo'] = String(i + 1);
    nn.card.focus({ preventScroll: true });
    annuncia(nn, p, i);
    for (let k = 0; k < CONTROLLI_TARDIVI; k++) {
      await attendi(CONTROLLO_TARDIVO_MS);
      if (mio !== giro || stato !== 'pronto') return;
      const y = win.scrollY;
      await riallinea(true);
      if (Math.abs(win.scrollY - y) < 1) return;
    }
  };

  /** Un errore non lascia mai il velo sopra l'app: chiusura immediata, chiavi NON scritte. */
  const avvia = (i: number, primo: boolean): void => {
    void prepara(i, primo).catch((e: unknown) => { annota('errore', 'tour', e); termina('errore'); });
  };

  /** Dopo un ridimensionamento, e nel controllo tardivo di ogni passo (corpi in idle, grafici, uno scorrimento finito
   *  altrove): le stesse passate, istantanee, senza cambiare passo né far sparire la card. Se il bersaglio è già dove
   *  il piano lo vuole non scorre niente e ridisegna soltanto. `soloSeTagliato` (controllo tardivo): si scorre solo se il
   *  bersaglio è finito sotto la testata, sotto nav o Focus Bar o fuori dallo schermo; un bersaglio intero ma un po'
   *  spostato da un disegno tardivo resta dov'è, a pagina ferma, e si ridisegna soltanto (CRITICA G1). */
  const riallinea = async (soloSeTagliato = false): Promise<void> => {
    const mio = giro, passo = percorso?.passi[indice];
    if (!passo || !n) return;
    const r = risolvi(passo);
    if (r && !inPosizioneFissa(r.el) && (!soloSeTagliato || tagliato(r, misuraZone(n, r.el))) &&
      !(await porta(passo, r, false, mio))) return;
    if (mio === giro && stato === 'pronto') disegna();
  };

  // ---------------- ascoltatori (solo a tour aperto) ----------------
  const suScorrimento = (): void => { pianificaDisegno(); };
  const suRidimensiona = (): void => {
    if (timerRiallinea !== null) win.clearTimeout(timerRiallinea);
    timerRiallinea = win.setTimeout(() => {
      timerRiallinea = null;
      if (stato === 'pronto') void riallinea().catch((e: unknown) => { annota('errore', 'tour', e); termina('errore'); });
    }, RIALLINEA_MS);
  };
  const bottoniAttivi = (nn: Nodi): HTMLButtonElement[] => [nn.salta, nn.indietro, nn.avanti].filter((b) => !b.disabled);
  const suTasto = (e: KeyboardEvent): void => {
    const nn = n;
    if (stato === 'chiuso' || !nn) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      azione('tut-salta');
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      azione(e.key === 'ArrowRight' ? 'tut-avanti' : 'tut-indietro');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      if (stato !== 'pronto') return;
      const bottoni = bottoniAttivi(nn);
      const k = bottoni.indexOf(doc.activeElement as HTMLButtonElement);
      const dopo = k < 0 ? (e.shiftKey ? bottoni.length - 1 : 0) : (k + (e.shiftKey ? -1 : 1) + bottoni.length) % bottoni.length;
      bottoni[dopo]?.focus({ preventScroll: true });
    } else if (TASTI_SCORRIMENTO.has(e.key) || (e.key === ' ' && !(e.target instanceof HTMLButtonElement))) {
      e.preventDefault();
    }
  };
  const suFuoco = (e: FocusEvent): void => {
    if (stato === 'pronto' && n && !(e.target instanceof Node && n.card.contains(e.target))) n.card.focus({ preventScroll: true });
  };
  /** La rotella non fa scorrere la pagina sotto il velo; dentro la card solo se la card ha davvero da scorrere. */
  const suRotella = (e: WheelEvent): void => {
    const nn = n;
    if (!nn) return;
    const nellaCard = e.target instanceof Node && nn.card.contains(e.target);
    if (!nellaCard || nn.card.scrollHeight <= nn.card.clientHeight) e.preventDefault();
  };
  const ascolta = (nn: Nodi): void => {
    win.addEventListener('scroll', suScorrimento, { passive: true });
    win.addEventListener('resize', suRidimensiona);
    win.addEventListener('orientationchange', suRidimensiona);
    win.visualViewport?.addEventListener('scroll', suScorrimento);
    win.visualViewport?.addEventListener('resize', suRidimensiona);
    doc.addEventListener('keydown', suTasto, true);
    doc.addEventListener('focusin', suFuoco);
    nn.radice.addEventListener('wheel', suRotella, { passive: false });
  };
  const smetti = (): void => {
    win.removeEventListener('scroll', suScorrimento);
    win.removeEventListener('resize', suRidimensiona);
    win.removeEventListener('orientationchange', suRidimensiona);
    win.visualViewport?.removeEventListener('scroll', suScorrimento);
    win.visualViewport?.removeEventListener('resize', suRidimensiona);
    doc.removeEventListener('keydown', suTasto, true);
    doc.removeEventListener('focusin', suFuoco);
  };

  // ---------------- chiusura ----------------
  /** 'salta' e 'fine' scrivono le chiavi; 'errore' no. Salta, Esc ed errore tornano alla vista e allo scorrimento di
   *  partenza; l'ultimo bottone porta alla vistaFine del percorso (in cima), se c'è. */
  function termina(motivo: 'salta' | 'fine' | 'errore'): void {
    const p = percorso;
    if (stato === 'chiuso' || !p) return;
    giro++;
    stato = 'chiuso';
    indice = -1;
    cancellaPendenti();
    smetti();
    host.innerHTML = '';
    n = null;
    ultimo = {};
    if (motivo !== 'errore') for (const k of p.chiaviFine) tenta('tour', () => { opz.storage?.setItem(k, '1'); });
    tenta('tour', () => {
      const vista = motivo === 'fine' && p.vistaFine ? p.vistaFine : partenza.vista;
      if (s.router.visibile() !== vista) s.router.mostra(vista);
      s.router.assicuraDisegnata(vista);
      win.scrollTo({ top: motivo === 'fine' && p.vistaFine ? 0 : partenza.y, behavior: 'instant' });
    }, 'errore');
    if (motivo === 'fine' && p.toastFine) s.toast(testo('tutorial.fine'), 'good');
    if (origine === 'aiuto') doc.getElementById('btnHelp')?.focus({ preventScroll: true });
    else if (doc.activeElement instanceof HTMLElement) doc.activeElement.blur();
  }

  // ---------------- gesti ----------------
  function azione(a: string | undefined): void {
    const p = percorso;
    if (stato === 'chiuso' || !p) return;
    if (a === 'tut-salta') {
      s.aptica.vibra('step', 'tocco');
      termina('salta');
      return;
    }
    if (stato !== 'pronto') return;
    if (a === 'tut-indietro' && indice > 0) {
      s.aptica.vibra('step', 'tocco');
      indice--;
      avvia(indice, false);
    } else if (a === 'tut-avanti') {
      if (indice >= p.passi.length - 1) {
        s.aptica.vibra('obiettivo', 'tocco');
        termina('fine');
      } else {
        s.aptica.vibra('step', 'tocco');
        indice++;
        avvia(indice, false);
      }
    }
  }

  // un tocco sul velo o nel buco cade sulla radice e non fa niente: si gestiscono solo i bottoni della card
  host.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-a]') : null;
    if (!b || b.disabled || !host.contains(b)) return;
    azione(b.dataset['a']);
  });

  return {
    apri(p, o) {
      if (stato !== 'chiuso' || (o === 'auto' && aperture > 0) || p.passi.length === 0) return;
      aperture++;
      percorso = p;
      origine = o;
      indice = 0;
      partenza = { vista: s.router.visibile(), y: win.scrollY };
      if (s.cassetto.aperto() !== null) s.cassetto.chiudi();
      // i passi sullo Storico indicano le card del riepilogo: una pagina di dettaglio aperta si chiude
      doc.dispatchEvent(new CustomEvent(EVENTO_RIEPILOGO));
      host.innerHTML = SCHELETRO;
      const radice = nodo(host, '.tut');
      n = {
        radice, zona: nodo(radice, '.tut-zona'), velo: nodo(radice, '.tut-velo'), anello: nodo(radice, '.tut-anello'),
        posto: nodo(radice, '.tut-posto'), card: nodo(radice, '.tut-card'), icona: nodo(radice, '.tut-icona'),
        numero: nodo(radice, '.tut-n'), titolo: nodo(radice, '.tut-titolo'), testo: nodo(radice, '.tut-testo'),
        annuncio: nodo(radice, '.tut-annuncio'), salta: nodo(radice, '[data-a="tut-salta"]'),
        indietro: nodo(radice, '[data-a="tut-indietro"]'), avanti: nodo(radice, '[data-a="tut-avanti"]'),
      };
      ultimo = {};
      radice.dataset['percorso'] = p.id;
      ascolta(n);
      stato = 'preparazione';
      if (o === 'aiuto') s.aptica.vibra('step', 'tocco');
      avvia(0, true);
    },
    avanti() { azione('tut-avanti'); },
    indietro() { azione('tut-indietro'); },
    chiudi(motivo) { termina(motivo); },
    ridisegna() { pianificaDisegno(); },
    rinfresca() { if (stato !== 'chiuso') avvia(indice, true); },
    aperto: () => stato !== 'chiuso',
    passo: () => indice,
  };
}
