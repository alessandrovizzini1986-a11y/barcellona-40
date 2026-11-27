/* Controllo del wake lock (contratto §3.7, bp-2 §7.2 con C-15). Su WebKit la prima richiesta deve stare dentro un gesto:
   imposta(true) va chiamato in modo sincrono nel gestore del tocco. NON ascolta visibilitychange né pageshow: al rientro
   lo richiama gestore.aggiorna() nell'ordine di §4.4. Unici ascoltatori propri: click (cattura, passivo) e keydown, per
   ritentare dentro un gesto; mai pointerdown, che col dito non porta attivazione (bp-2 §2.1). */
import { annota, tentaAsync } from '../errori/diagnostica.ts';
import type { StatoSchermo } from '../types.ts';

type Sentinella = EventTarget & { released: boolean; release(): Promise<void> };

export interface ControlloSchermo {
  imposta(serve: boolean): void; stato(): StatoSchermo; suCambio(cb: (s: StatoSchermo) => void): () => void; distruggi(): void;
}

export function creaControlloSchermo(d: {
  api: { request(t: 'screen'): Promise<Sentinella> } | null;
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}): ControlloSchermo {
  let serve = false;
  let sentinella: Sentinella | null = null;
  let inVolo = false;
  let serveTocco = false;
  let ultimo: StatoSchermo | null = null;
  const ascolti = new Set<(s: StatoSchermo) => void>();

  const stato = (): StatoSchermo => {
    if (!d.api) return 'non-supportato';
    if (sentinella) return 'attivo';
    if (inVolo) return 'richiesta';
    if (serve && serveTocco) return 'serve-tocco';
    return 'libero';
  };
  const avvisa = (): void => {
    const s = stato();
    if (s === ultimo) return;
    ultimo = s;
    for (const cb of ascolti) cb(s);
  };

  /** Sincrona fino alla chiamata di request(): eredita l'attivazione del tocco in corso. */
  function prova(): void {
    const api = d.api;
    if (!api || !serve || sentinella || inVolo || d.doc.visibilityState !== 'visible') return;
    let p: Promise<Sentinella>;
    try {
      p = api.request('screen');
    } catch (e) {
      annota('debug', 'schermo', e);
      serveTocco = true;
      avvisa();
      return;
    }
    inVolo = true;
    avvisa();
    p.then((s) => {
      inVolo = false;
      if (!serve) {                                // nel frattempo non serve più
        void tentaAsync('schermo', s.release());
        avvisa();
        return;
      }
      sentinella = s;
      serveTocco = false;
      s.addEventListener('release', () => {
        if (sentinella === s) {                    // rilascio del sistema (pagina nascosta, batteria)
          sentinella = null;
          avvisa();
        }
      }, { once: true });
      avvisa();
    }, (e: unknown) => {
      inVolo = false;
      serveTocco = true;                           // NotAllowedError: serve un tocco (WebKit) o il sistema rifiuta
      annota('debug', 'schermo', e);
      avvisa();
    });
  }

  function rilascia(): void {
    const s = sentinella;
    sentinella = null;
    serveTocco = false;
    if (s) void tentaAsync('schermo', s.release());
    avvisa();
  }

  const nelGesto = (): void => { if (serve && !sentinella && !inVolo) prova(); };
  d.doc.addEventListener('click', nelGesto, { capture: true, passive: true });
  d.doc.addEventListener('keydown', nelGesto);
  ultimo = stato();

  return {
    imposta(v: boolean): void {
      serve = v;
      if (v) prova();
      else rilascia();
      avvisa();
    },
    stato,
    suCambio(cb: (s: StatoSchermo) => void): () => void {
      ascolti.add(cb);
      return () => { ascolti.delete(cb); };
    },
    distruggi(): void {
      d.doc.removeEventListener('click', nelGesto, { capture: true });
      d.doc.removeEventListener('keydown', nelGesto);
      serve = false;
      rilascia();
      ascolti.clear();
    },
  };
}
