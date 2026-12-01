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

function fondoTestata(doc: Document): number {
  const t = doc.getElementById('testata');
  if (!t) return 0;
  const b = t.getBoundingClientRect().bottom;
  if (doc.body.classList.contains('scrolled')) testataCompatta = b;
  return b;
}

/** Porta `el` sotto la testata (MARGINE_PX di aria). Restituisce subito; la correzione arriva a scorrimento finito. */
export function scorriSottoTestata(el: Element, win: Window): void {
  const doc = win.document;
  const liscio = !riduciMovimento(win);
  const y0 = el.getBoundingClientRect().top + win.scrollY;
  // oltre la soglia la testata sarà compatta: si mira già alla sua altezza da compatta
  const stima = Math.max(0, y0 - testataCompatta - MARGINE_PX);
  win.scrollTo({ top: stima, behavior: liscio ? 'smooth' : 'auto' });
  const correggi = (): void => {
    const d = el.getBoundingClientRect().top - fondoTestata(doc) - MARGINE_PX;
    if (Math.abs(d) > 2) win.scrollTo({ top: Math.max(0, win.scrollY + d), behavior: 'auto' });
  };
  if (!liscio) {
    win.requestAnimationFrame(() => { win.requestAnimationFrame(correggi); });
    return;
  }
  let fatto = false;
  const fine = (): void => {
    if (fatto) return;
    fatto = true;
    correggi();
    win.setTimeout(correggi, 150);                       // la testata compatta si ridisegna dopo lo scroll
  };
  win.addEventListener('scrollend', fine, { once: true });
  win.setTimeout(fine, 900);                             // senza scrollend (Safari vecchi) o scorrimento nullo
}

/** Porta `el` nella zona utile (fra la testata e la nav o la Focus Bar) scorrendo il minimo; se è più alto della zona
 *  ne mostra la cima. */
export function mostraInZona(el: Element, win: Window): void {
  const doc = win.document;
  const r = el.getBoundingClientRect();
  const alto = fondoTestata(doc) + MARGINE_PX;
  const fb = doc.getElementById('focus-bar'), nav = doc.querySelector('nav.tabs');
  const sotto = fb && !fb.hidden && fb.getBoundingClientRect().height > 0 ? fb : nav;
  const basso = (sotto ? sotto.getBoundingClientRect().top : win.innerHeight) - MARGINE_PX;
  let d = 0;
  if (r.bottom > basso) d = r.bottom - basso;
  if (r.top - d < alto) d = r.top - alto;
  if (Math.abs(d) > 2) win.scrollBy({ top: d, behavior: riduciMovimento(win) ? 'auto' : 'smooth' });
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
    // sopra la Focus Bar se c'è, altrimenti sopra la nav
    const fb = doc.getElementById('focus-bar'), nav = doc.querySelector('nav.tabs');
    const sopra = fb && !fb.hidden && fb.getBoundingClientRect().height > 0 ? fb : nav;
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
