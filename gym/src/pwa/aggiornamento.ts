/* Macchina a stati dell'aggiornamento (contratto §3.7, bp-2 §6.2, INV-246): una versione nuova in attesa mostra il
   banner; «Aggiorna» → flush → SKIP_WAITING → ricarica una volta sola al controllerchange. Nessun reload automatico:
   se la firma della shell coincide con quella della pagina, la versione si attiva in silenzio. */
import { annota } from '../errori/diagnostica.ts';
import type { EpochMs } from '../types.ts';
import type { InfoVersione, MessaggioAlSW } from './messaggi.ts';

export type FaseAggiornamento = 'nessuno' | 'pronto' | 'rimandato' | 'applicando' | 'bloccato';
export interface GestoreAggiornamento {
  osserva(reg: ServiceWorkerRegistration): void; fase(): FaseAggiornamento;
  applica(): Promise<void>; rimanda(): void; suCambio(cb: (f: FaseAggiornamento) => void): () => void;
}

/** sessionStorage: istante dell'ultimo reload chiesto da «Aggiorna» (guardia anti-loop). */
export const CHIAVE_RICARICA = 'ih_ricarica_ts';
export const GUARDIA_RICARICA_MS = 15_000;
export const ATTESA_CONTROLLER_MS = 8000;
export const ATTESA_RISPOSTA_SW_MS = 2000;

/** Confronto d'insiemi. */
export function stessaFirma(a: readonly string[], b: readonly string[]): boolean {
  const A = new Set(a), B = new Set(b);
  return A.size === B.size && [...A].every((x) => B.has(x));
}

/** Domanda al SW con un MessageChannel; rifiuta dopo timeoutMs. */
export function chiediAlSW<T>(w: ServiceWorker, m: MessaggioAlSW, timeoutMs: number = ATTESA_RISPOSTA_SW_MS): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const canale = new MessageChannel();
    const h = setTimeout(() => {
      canale.port1.close();
      ko(new Error('Il service worker non risponde'));
    }, timeoutMs);
    canale.port1.onmessage = (e: MessageEvent) => {
      clearTimeout(h);
      canale.port1.close();
      ok(e.data as T);
    };
    w.postMessage(m, [canale.port2]);
  });
}

export function creaGestoreAggiornamento(d: {
  firmaPagina: readonly string[]; flush: () => Promise<void>; occupato: () => boolean; ricarica: () => void;
  memoriaSessione: Pick<Storage, 'getItem' | 'setItem'>; ora: () => EpochMs;
}): GestoreAggiornamento {
  let fase: FaseAggiornamento = 'nessuno';
  let reg: ServiceWorkerRegistration | null = null;
  let richiesto = false;
  let ricaricato = false;
  const ascolti = new Set<(f: FaseAggiornamento) => void>();
  let precedente = NaN;
  try {
    precedente = Number(d.memoriaSessione.getItem(CHIAVE_RICARICA));
  } catch (e) {
    annota('debug', 'aggiornamento', e);
  }
  /** Ricaricata da meno di 15 s per un aggiornamento: in questa pagina nessun altro reload automatico. */
  const appenaRicaricata = Number.isFinite(precedente) && precedente > 0 && d.ora() - precedente < GUARDIA_RICARICA_MS;

  const imposta = (f: FaseAggiornamento): void => {
    if (f === fase) return;
    fase = f;
    for (const cb of ascolti) cb(f);
  };
  const ricaricaUnaVolta = (): void => {
    if (ricaricato) return;
    ricaricato = true;
    if (appenaRicaricata) imposta('bloccato');
    else d.ricarica();
  };
  const contenitore = (): ServiceWorkerContainer | null =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null;

  async function valuta(w: ServiceWorker): Promise<void> {
    if (fase === 'rimandato' || fase === 'applicando' || fase === 'bloccato') return;
    let info: InfoVersione | null = null;
    try {
      info = await chiediAlSW<InfoVersione>(w, { tipo: 'versione' });
    } catch (e) {
      annota('info', 'aggiornamento', e);
    }
    if (info !== null && Array.isArray(info.firmaShell) && stessaFirma(info.firmaShell, d.firmaPagina)) {
      w.postMessage({ tipo: 'SKIP_WAITING' } satisfies MessaggioAlSW);     // la pagina esegue già quel codice
      return;
    }
    imposta('pronto');
  }

  return {
    osserva(r: ServiceWorkerRegistration): void {
      reg = r;
      const c = contenitore();
      if (!c) return;
      c.addEventListener('controllerchange', () => {
        if (richiesto) ricaricaUnaVolta();         // controllerchange non chiesto (claim, attivazione silenziosa): niente
      });
      if (r.waiting && c.controller) void valuta(r.waiting);
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && c.controller) void valuta(w);    // al primo install nessun banner
        });
      });
    },
    fase: () => fase,
    async applica(): Promise<void> {
      if (fase !== 'pronto') return;
      const w = reg?.waiting ?? null;
      if (!w) {
        imposta('nessuno');
        return;
      }
      imposta('applicando');
      try {
        await d.flush();
      } catch (e) {
        annota('avviso', 'aggiornamento', e);
      }
      try {
        d.memoriaSessione.setItem(CHIAVE_RICARICA, String(d.ora()));
      } catch (e) {
        annota('debug', 'aggiornamento', e);
      }
      const prima = contenitore()?.controller ?? null;
      richiesto = true;
      w.postMessage({ tipo: 'SKIP_WAITING' } satisfies MessaggioAlSW);
      setTimeout(() => {
        // Dopo 8 s la pagina è ancora qui: il controllerchange non è arrivato, oppure il reload chiesto non l'ha
        // scaricata (reload offline bloccato in standalone iOS, bp-2 §2.3). Il flag «una volta» non conta qui.
        if (ricaricato || (contenitore()?.controller ?? null) !== prima) {
          ricaricato = true;
          if (!appenaRicaricata) d.ricarica();     // secondo tentativo, se il primo non ha scaricato la pagina
        }
        imposta('bloccato');                       // se la pagina resta: «Chiudi e riapri IronHorse per finire l'aggiornamento»
      }, ATTESA_CONTROLLER_MS);
    },
    rimanda(): void {
      if (fase === 'pronto') imposta('rimandato');   // fino al prossimo avvio
    },
    suCambio(cb: (f: FaseAggiornamento) => void): () => void {
      ascolti.add(cb);
      return () => { ascolti.delete(cb); };
    },
  };
}
