/* Router con viste pigre (bp-3 §4.3, contratto §3.9, §4.6; INV-220, INV-226).
   - `gen` cresce a ogni invalida(): una vista con genDisegnata < gen è «sporca».
   - Al boot si disegna SOLO la vista iniziale; le altre al primo mostra().
   - invalida(): se la vista visibile è aggiornata e il suo aggiorna(motivo) restituisce true, niente ridisegno;
     altrimenti UN solo ridisegno per frame (requestAnimationFrame), solo della vista visibile.
   - beforeprint → assicuraDisegnata('report'): una stampa dal menu del browser non trova il report vuoto.
   Il router non tocca StatoUi: chi lo crea aggiorna ui.tab in primaDiMostrare (P12). */
import type { Aptica, IdVista, MotivoRidisegno, Router, Vista } from '../types.ts';
import { annota, tentaAsync } from '../errori/diagnostica.ts';
import { riduciMovimento } from './dom.ts';

/** data-v dei bottoni della tab bar, quelli della 1.0 (r.1022–1025, D-36). */
export const DATA_V: Readonly<Record<IdVista, 'workout' | 'plan' | 'history' | 'report'>> = {
  allenamento: 'workout', scheda: 'plan', storico: 'history', report: 'report',
};

function idDaDataV(v: string | undefined): IdVista | null {
  for (const id of Object.keys(DATA_V) as IdVista[]) if (DATA_V[id] === v) return id;
  return null;
}

export function creaRouter(d: { nav: HTMLElement; doc: Document; win: Window; aptica: Aptica;
  primaDiMostrare?: (da: IdVista, a: IdVista) => void }): Router {
  const viste = new Map<IdVista, Vista>();
  let visibile: IdVista = 'allenamento';
  let gen = 0;
  let pianificato = false;
  let avviato = false;

  const disegna = (v: Vista): void => {
    try {
      v.disegna();
    } finally {
      v.genDisegnata = gen;           // anche se lancia: si ritenta alla prossima invalida, senza cicli
    }
  };

  const applicaClassi = (): void => {
    const dv = DATA_V[visibile];
    for (const b of Array.from(d.nav.querySelectorAll<HTMLElement>('button[data-v]'))) {
      b.classList.toggle('on', b.dataset['v'] === dv);
    }
    for (const v of viste.values()) v.host.classList.toggle('on', v.id === visibile);
  };

  const frame = (): void => {
    pianificato = false;
    const v = viste.get(visibile);
    if (v && v.genDisegnata < gen) disegna(v);
  };

  const pianifica = (): void => {
    if (pianificato) return;
    pianificato = true;
    d.win.requestAnimationFrame(frame);
  };

  /** scrollY lasciato in ogni vista, per tornarci cambiando tab. */
  const posizioni = new Map<string, number>();
  const router: Router = {
    get gen() { return gen; },

    avvia(elenco, iniziale) {
      viste.clear();
      for (const v of elenco) viste.set(v.id, v);
      visibile = viste.has(iniziale) ? iniziale : (elenco[0]?.id ?? iniziale);
      if (!avviato) {
        avviato = true;
        d.nav.addEventListener('click', (e) => {
          const t = e.target;
          const b = t instanceof Element ? t.closest<HTMLElement>('button[data-v]') : null;
          const id = idDaDataV(b?.dataset['v']);
          if (!id || !viste.has(id)) return;
          d.aptica.vibra('tap', 'tocco');
          // la tab già aperta porta in cima; un'altra tab torna dov'era rimasta (audit del 01/12: si perdeva il punto)
          const stessa = id === visibile;
          posizioni.set(visibile, d.win.scrollY);
          if (stessa) router.mostra(id, { transizione: true, scrollTop: true });
          else router.mostra(id, { transizione: true, scrollY: posizioni.get(id) ?? 0 });
        });
        d.win.addEventListener('beforeprint', () => {
          if (viste.has('report')) router.assicuraDisegnata('report');
        });
      }
      applicaClassi();
      const v = viste.get(visibile);
      if (v) disegna(v);
    },

    mostra(id, opz = {}) {
      if (!viste.has(id)) return;
      const da = visibile;
      if (da !== id) d.primaDiMostrare?.(da, id);
      const cambia = (): void => {
        visibile = id;
        applicaClassi();
        const v = viste.get(id);
        if (v && v.genDisegnata < gen) disegna(v);
        if (opz.scrollTop) d.win.scrollTo({ top: 0, behavior: 'instant' });
        else if (opz.scrollY !== undefined) d.win.scrollTo({ top: opz.scrollY, behavior: 'instant' });
      };
      // View Transition dove c'è e senza «riduci movimento» (r.3468), altrimenti cambio secco
      if (opz.transizione && typeof d.doc.startViewTransition === 'function' && !riduciMovimento(d.win)) {
        const vt = d.doc.startViewTransition(cambia);
        void tentaAsync('router', vt.ready);
        void tentaAsync('router', vt.finished);
        void tentaAsync('vista:' + id, vt.updateCallbackDone, 'errore');
      } else {
        cambia();
      }
    },

    invalida(motivo: MotivoRidisegno) {
      gen++;
      const v = viste.get(visibile);
      if (!v) return;
      // aggiornamento mirato solo se la vista era aggiornata e nessun ridisegno è già in coda
      if (!pianificato && v.genDisegnata === gen - 1 && v.aggiorna) {
        let gestito = false;
        try {
          gestito = v.aggiorna(motivo);
        } catch (e) {
          annota('errore', 'vista:' + v.id, e);
        }
        if (gestito) {
          v.genDisegnata = gen;
          return;
        }
      }
      pianifica();
    },

    assicuraDisegnata(id) {
      const v = viste.get(id);
      if (v && v.genDisegnata < gen) disegna(v);
    },

    visibile() {
      return visibile;
    },
  };
  return router;
}
