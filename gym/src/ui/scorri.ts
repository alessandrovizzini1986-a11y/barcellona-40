/* Scorrimento sotto la testata sticky e bottone «↑» (richiesta del 01/12: «mi porta troppo in basso», «un pulsante
   rapido per tornare su»).
   - scorriSottoTestata: porta un elemento appena sotto la testata, che oltre COSTANTI.headerCompattoPx si compatta e
     cambia altezza mentre si scorre (per questo scrollIntoView e scroll-margin non bastano: il titolo finiva sotto).
     Prima passata verso la posizione stimata con la testata compatta, poi a scorrimento finito una correzione
     istantanea di pochi pixel misurando la testata vera. Con «riduci movimento» tutto istantaneo.
   - creaBottoneSu: un bottone fisso in basso a destra, sopra la nav e sopra la Focus Bar quando c'è, che compare dopo
     due schermate di scorrimento e riporta in cima. Vale in ogni vista, anche per il trainer. */
import { riduciMovimento } from './dom.ts';

/** Spazio fra il fondo della testata e il bersaglio. */
const MARGINE_PX = 12;
/** Altezza della testata compatta: stimata finché non la si misura davvero (poi resta l'ultima vista). */
let testataCompatta = 64;
const GESTI = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const;
/** Chiude l'atterraggio precedente: uno solo alla volta. */
let annulla: (() => void) | null = null;

function fondoTestata(doc: Document): number {
  const t = doc.getElementById('testata');
  if (!t) return 0;
  const b = t.getBoundingClientRect().bottom;
  if (doc.body.classList.contains('scrolled')) testataCompatta = b;
  return b;
}

/** Altezza delle barre che restano fisse subito sotto la testata («‹ Storico» delle pagine dello Storico): anche loro
 *  coprono ciò che ci passa sotto. */
function barreSotto(doc: Document): number {
  let h = 0;
  for (const el of doc.querySelectorAll('.fisso-sotto-testata')) {
    const r = el.getBoundingClientRect();
    if (r.height > 0) h += r.height;
  }
  return h;
}

/** Porta `el` sotto la testata (MARGINE_PX di aria). Restituisce subito; la correzione arriva a scorrimento finito. */
export function scorriSottoTestata(el: Element, win: Window): void {
  const doc = win.document;
  const liscio = !riduciMovimento(win);
  const y0 = el.getBoundingClientRect().top + win.scrollY;
  // oltre la soglia la testata sarà compatta: si mira già alla sua altezza da compatta
  const stima = Math.max(0, y0 - testataCompatta - barreSotto(doc) - MARGINE_PX);
  win.scrollTo({ top: stima, behavior: liscio ? 'smooth' : 'auto' });
  const correggi = (): void => {
    const d = el.getBoundingClientRect().top - fondoTestata(doc) - barreSotto(doc) - MARGINE_PX;
    if (Math.abs(d) > 2) win.scrollTo({ top: Math.max(0, win.scrollY + d), behavior: 'auto' });
  };
  if (!liscio) {
    win.requestAnimationFrame(() => { win.requestAnimationFrame(correggi); });
    return;
  }
  // 22/12: una sola correzione poteva arrivare a testata ancora in movimento (titolo coperto, circa 1 volta su 5). Si
  // corregge a ogni segnale che qualcosa si è fermato: fine dello scorrimento, fine del rimpicciolirsi della testata, e
  // due scadenze per i browser senza scrollend. Il primo tocco di chi usa la pagina chiude tutto: comanda il dito.
  const testata = doc.getElementById('testata');
  const smetti = (): void => {
    if (annulla === smetti) annulla = null;
    win.removeEventListener('scrollend', correggi);
    testata?.removeEventListener('transitionend', correggi);
    for (const g of GESTI) win.removeEventListener(g, smetti);
  };
  win.addEventListener('scrollend', correggi);
  testata?.addEventListener('transitionend', correggi);
  for (const g of GESTI) win.addEventListener(g, smetti, { passive: true });
  annulla?.();
  annulla = smetti;
  win.setTimeout(() => { if (annulla === smetti) correggi(); }, 900);
  win.setTimeout(() => { if (annulla === smetti) { correggi(); smetti(); } }, 2000);
}

/** Il bottone «↑» per tornare in cima: compare oltre `soglia` (predefinita due altezze di schermo). */
export function creaBottoneSu(doc: Document, win: Window, soglia = (): number => win.innerHeight * 1.5): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.id = 'btnSu';
  b.className = 'btn-su';
  b.hidden = true;
  b.textContent = '↑';
  b.setAttribute('aria-label', 'Torna su');
  b.title = 'Torna su';
  doc.body.appendChild(b);
  b.addEventListener('click', () => {
    win.scrollTo({ top: 0, behavior: riduciMovimento(win) ? 'auto' : 'smooth' });
  });
  let inCoda = false;
  const aggiorna = (): void => {
    inCoda = false;
    // fondo della testata come variabile CSS: lo usa «‹ Storico», fisso subito sotto di lei
    doc.documentElement.style.setProperty('--testata-fondo', String(Math.round(fondoTestata(doc))) + 'px');
    const mostra = win.scrollY > soglia() && !doc.body.classList.contains('cassetto-aperto') && !doc.querySelector('#sheetHost .sheet');
    if (b.hidden === mostra) b.hidden = !mostra;
    if (!mostra) return;
    // sopra la Focus Bar se c'è (o l'avviso che nell'app Android ne prende il posto), altrimenti sopra la nav
    const nav = doc.querySelector('nav.tabs');
    const sopra = [doc.getElementById('focus-bar'), doc.getElementById('avviso-app')]
      .find((el) => el && !el.hidden && el.getBoundingClientRect().height > 0) ?? nav;
    const cima = sopra ? sopra.getBoundingClientRect().top : win.innerHeight;
    b.style.bottom = String(Math.max(16, Math.round(win.innerHeight - cima + 12))) + 'px';
  };
  const pianifica = (): void => {
    if (inCoda) return;
    inCoda = true;
    win.requestAnimationFrame(aggiorna);
  };
  win.addEventListener('scroll', pianifica, { passive: true });
  win.addEventListener('resize', pianifica);
  pianifica();
  return b;
}
