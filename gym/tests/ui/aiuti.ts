// Aiuti dei test della UI di base: Servizi finti con le sole parti che usano intestazione e luogo, archivio che registra
// le chiamate a modifica, finestra finta con requestAnimationFrame comandabile. Dati solo sintetici.
import { vi } from 'vitest';
import type { Aptica, Archivio, Dominio, MotivoModifica, Servizi, Stato, StileToast } from '../../src/types.ts';
import { stato as statoV4 } from '../fabbrica/sintetico.ts';
import { creaStatoUi } from '../../src/ui/stato-ui.ts';

export interface Finti {
  s: Servizi;
  stato: Stato;
  modifiche: MotivoModifica[];
  toast: { testo: string; stile: StileToast | undefined }[];
  vibra: ReturnType<typeof vi.fn<Aptica['vibra']>>;
  rileva: ReturnType<typeof vi.fn<(interattivo: boolean) => void>>;
  chiedi: ReturnType<typeof vi.fn<(testo: string, predefinito: string) => string | null>>;
  errori: unknown[];
}

export function serviziFinti(o: {
  stato?: Stato; adesso?: number; modo?: 'proprietario' | 'trainer';
  inCorso?: { id: string; inizio: number } | null; risposta?: string | null; modificaLancia?: Error | undefined;
} = {}): Finti {
  const st = o.stato ?? statoV4([]);
  const modifiche: MotivoModifica[] = [];
  const toast: Finti['toast'] = [];
  const errori: unknown[] = [];
  const vibra = vi.fn<Aptica['vibra']>(() => true);
  const rileva = vi.fn<(interattivo: boolean) => void>();
  const chiedi = vi.fn<(testo: string, predefinito: string) => string | null>(() => o.risposta ?? null);
  const modo = o.modo ?? 'proprietario';
  const archivio = {
    get stato() { return st; },
    modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void> {
      if (o.modificaLancia !== undefined) throw o.modificaLancia;
      modifiche.push(motivo);
      fn(st);
      return Promise.resolve();
    },
  } as unknown as Archivio;
  const dominio = { sessioni: () => st.sessioni } as unknown as Dominio;
  const allenamento = modo === 'trainer'
    ? { sedutaInCorso: () => { throw new Error('servizio nullo chiamato in vista trainer'); } }
    : { sedutaInCorso: () => o.inCorso ?? null };
  const s = {
    modo,
    archivio,
    dominio,
    ui: creaStatoUi(modo, modo === 'trainer' ? 'storico' : 'allenamento'),
    aptica: { tipo: 'vibrate', vibra },
    luogo: { rileva },
    allenamento,
    adesso: () => o.adesso ?? new Date('2026-11-20T18:00:00').getTime(),
    toast: (testo: string, stile?: StileToast) => { toast.push({ testo, stile }); },
    chiedi,
    esegui: (_nome: string, fn: () => void | Promise<void>) => {
      try {
        const r = fn();
        if (r) r.catch((e: unknown) => { errori.push(e); });
      } catch (e) {
        errori.push(e);
      }
    },
  } as unknown as Servizi;
  return { s, stato: st, modifiche, toast, vibra, rileva, chiedi, errori };
}

/** Finestra con requestAnimationFrame in coda (frame() li esegue), ascoltatori, matchMedia e scrollTo finti. */
export function finestraFinta(o: { ridotto?: boolean } = {}): {
  win: Window; frame(): void; inCoda(): number; emetti(tipo: string): void; scrollTo: ReturnType<typeof vi.fn>;
} {
  const coda: FrameRequestCallback[] = [];
  const ascolta = new Map<string, (() => void)[]>();
  const scrollTo = vi.fn();
  const win = {
    requestAnimationFrame: (cb: FrameRequestCallback) => { coda.push(cb); return coda.length; },
    addEventListener: (tipo: string, f: () => void) => { ascolta.set(tipo, [...(ascolta.get(tipo) ?? []), f]); },
    matchMedia: (q: string) => ({ matches: !!o.ridotto && q.includes('reduced-motion') }),
    scrollTo,
  } as unknown as Window;
  return {
    win,
    frame: () => { for (const f of coda.splice(0)) f(0); },
    inCoda: () => coda.length,
    emetti: (tipo) => { for (const f of ascolta.get(tipo) ?? []) f(); },
    scrollTo,
  };
}
