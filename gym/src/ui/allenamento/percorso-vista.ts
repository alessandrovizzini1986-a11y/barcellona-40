/* «Il percorso di oggi», parte viva (percorso.ts ha modello e HTML): il cavallo che galoppa lungo il profilo quando
   cambia la prossima serie, il dito che scorre sulle serie, l'ora di arrivo che si aggiorna ogni 30 secondi. */
import type { EpochMs, Servizi } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { CAVALLO_DEFS, CAVALLO_SVG } from '../componenti/cavallo.ts';
import { $, riduciMovimento } from '../dom.ts';
import { costruisciModelloAllenamento, type ModelloAllenamento } from './modello.ts';
import { altezza, dettaglioHtml, modelloPercorso, percorsoHtml, puntoCavallo, type ModelloPercorso } from './percorso.ts';

/** `arrivo`: l'ora d'arrivo da scrivere al posto di quella del percorso (null = la sua): con «Oggi» sulla pagina è
 *  quella della guida, che conta anche il riscaldamento ancora da fare. */
export function creaPercorso(s: Servizi, host: HTMLElement, arrivo: () => EpochMs | null = () => null): { disegna(m: ModelloAllenamento): void } {
  const doc = host.ownerDocument, win = doc.defaultView;
  let m: ModelloPercorso | null = null;
  const modello = (mod: ModelloAllenamento): ModelloPercorso | null => {
    const p = modelloPercorso(s.dominio, mod, s.contesto().scheda.id, s.adesso());
    return p && { ...p, arrivo: arrivo() ?? p.arrivo };
  };
  /** Dove si vede il cavallo e per quale giorno: cambiando giorno non corre, ci si ritrova. */
  let visto: { x: number; y: number; giorno: string } | null = null;
  /** Punto di partenza della corsa non ancora vista: chi spunta le serie è più in basso, il percorso è fuori schermo. */
  let daCorrere: { x: number; y: number } | null = null;
  let html = '', nelloSchermo = !win?.IntersectionObserver;
  let ascolta: HTMLElement | null = null;

  function scegli(clientX: number): void {
    const zona = $('.pz-zona', ascolta ?? host), riga = $('.pz-riga', ascolta ?? host);
    if (!m || !zona || !riga) return;
    const r = zona.getBoundingClientRect(), x = ((clientX - r.left) / r.width) * 100;
    let k = 0;
    m.passi.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs((m?.passi[k]?.x ?? 0) - x)) k = i; });
    const p = m.passi[k], mira = $<HTMLElement>('.pz-mira', zona);
    if (!p || !mira || mira.dataset['k'] === String(k)) return;
    mira.dataset['k'] = String(k);
    mira.hidden = false;
    mira.style.left = String(p.x) + '%';
    mira.style.top = String(altezza(p.h)) + '%';
    riga.innerHTML = dettaglioHtml(m, k);
  }

  /** Il cavallo passa da dov'era a dove sta ora toccando le cime in mezzo. */
  function corri(da: { x: number; y: number }, a: { x: number; y: number }): void {
    const zona = $('.pz-zona', host), cav = $<HTMLElement>('.pz-cavallo', host);
    if (!m || !zona || !cav || !win || riduciMovimento(win) || typeof cav.animate !== 'function') return;
    const r = zona.getBoundingClientRect();
    if (!r.width) return;
    const avanti = a.x > da.x;
    const inMezzo = m.passi.filter((p) => p.x > Math.min(da.x, a.x) && p.x < Math.max(da.x, a.x)).map((p) => ({ x: p.x, y: altezza(p.h) }));
    const punti = [da, ...(avanti ? inMezzo : inMezzo.reverse()), a];
    cav.classList.add('corre');
    const an = cav.animate(punti.map((p) => ({
      transform: 'translate(' + String(((p.x - a.x) / 100) * r.width) + 'px,' + String(((p.y - a.y) / 100) * r.height) + 'px)',
    })), { duration: Math.min(1600, 600 + punti.length * 90), easing: 'ease-in-out' });
    an.onfinish = an.oncancel = () => { cav.classList.remove('corre'); };
  }

  function parti(): void {
    if (!daCorrere || !visto || !nelloSchermo) return;
    const da = daCorrere;
    daCorrere = null;
    corri(da, visto);
  }

  function disegna(mod: ModelloAllenamento): void {
    const el = $('#percorso', host);
    if (!el) return;
    m = modello(mod);
    const h = percorsoHtml(m);
    if (h === html && el.firstElementChild) return;       // un ridisegno uguale non ferma il cavallo a metà corsa
    html = h;
    el.innerHTML = h;
    if (!m) return;
    if (!doc.getElementById('cv-oro')) doc.body.insertAdjacentHTML('beforeend', CAVALLO_DEFS);
    const cav = $('.pz-cavallo', el);
    if (cav) cav.innerHTML = CAVALLO_SVG;
    if (ascolta !== el) {
      ascolta = el;
      const dito = (e: PointerEvent): void => {
        if (e.target instanceof Element && e.target.closest('.pz-zona') && (e.type === 'pointerdown' || e.buttons || e.pointerType === 'mouse')) scegli(e.clientX);
      };
      el.addEventListener('pointerdown', dito);
      el.addEventListener('pointermove', dito);
      if (win?.IntersectionObserver) {
        new win.IntersectionObserver((v) => { nelloSchermo = v.at(-1)?.isIntersecting === true; parti(); }, { threshold: 0.6 }).observe(el);
      }
    }
    const q = { ...puntoCavallo(m), giorno: mod.giorno?.id ?? '' }, prima = visto;
    visto = q;
    if (prima?.giorno !== q.giorno) daCorrere = null;
    else if (prima.x !== q.x) daCorrere ??= prima;
    parti();
  }

  // l'arrivo previsto si sposta anche a schermo fermo
  win?.setInterval(() => {
    const b = $('[data-testid="percorso-arrivo"]', host);
    if (!b || !m || m.qui < 0 || doc.visibilityState !== 'visible') return;
    const mod = modello(costruisciModelloAllenamento(s));
    if (!mod) return;
    const t = doc.createElement('template');
    t.innerHTML = percorsoHtml(mod);
    const nuovo = $('[data-testid="percorso-arrivo"]', t.content);
    if (nuovo && nuovo.textContent !== b.textContent) b.textContent = nuovo.textContent;
  }, COSTANTI.contestoMs);

  return { disegna };
}
