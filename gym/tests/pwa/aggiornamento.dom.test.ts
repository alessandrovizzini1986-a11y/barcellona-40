// Aggiornamento del SW e banner (bp-2 §6.2–6.3, T-SW-13, T-SW-15; INV-246, C-23).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTESA_CONTROLLER_MS, ATTESA_RISPOSTA_SW_MS, CHIAVE_RICARICA, chiediAlSW, creaGestoreAggiornamento, stessaFirma,
} from '../../src/pwa/aggiornamento.ts';
import type { GestoreAggiornamento } from '../../src/pwa/aggiornamento.ts';
import { TESTI_AGGIORNAMENTO, creaBannerAggiornamento } from '../../src/pwa/banner-aggiornamento.ts';
import type { InfoVersione, MessaggioAlSW } from '../../src/pwa/messaggi.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

const FIRMA = ['assets/index-A.js', 'assets/index-A.css'];

class SwFinto extends EventTarget {
  state: ServiceWorkerState = 'installed';
  ricevuti: MessaggioAlSW[] = [];
  /** null = il SW non risponde alla domanda di versione */
  readonly firma: readonly string[] | null;
  constructor(firma: readonly string[] | null) {
    super();
    this.firma = firma;
  }
  postMessage(m: MessaggioAlSW, porte?: MessagePort[]): void {
    this.ricevuti.push(m);
    if (m.tipo === 'versione' && this.firma !== null) {
      const info: InfoVersione = { tipo: 'versione', versione: 'abc123def456', firmaShell: this.firma, file: 12 };
      porte?.[0]?.postMessage(info);
    }
  }
  diventa(s: ServiceWorkerState): void {
    this.state = s;
    this.dispatchEvent(new Event('statechange'));
  }
}
class RegFinta extends EventTarget {
  waiting: SwFinto | null = null;
  installing: SwFinto | null = null;
  trova(w: SwFinto): void {
    this.installing = w;
    this.dispatchEvent(new Event('updatefound'));
  }
}
class ContenitoreFinto extends EventTarget {
  controller: object | null = { vecchio: true };
  cambia(): void {
    this.controller = { nuovo: true };
    this.dispatchEvent(new Event('controllerchange'));
  }
}

let cont: ContenitoreFinto;
beforeEach(() => {
  cont = new ContenitoreFinto();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: cont });
});
afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  vi.useRealTimers();
});

const attendi = async (cond: () => boolean): Promise<void> => {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((ok) => { setTimeout(ok, 5); });
};

function gestore(o: { occupato?: boolean; memoria?: Record<string, string>; ora?: number } = {}) {
  const ricariche: number[] = [];
  const flush = vi.fn(() => Promise.resolve());
  const memoria = creaStorageFinto(o.memoria ?? {});
  const g = creaGestoreAggiornamento({
    firmaPagina: FIRMA, flush, occupato: () => o.occupato ?? false, ricarica: () => { ricariche.push(1); },
    memoriaSessione: memoria, ora: () => o.ora ?? 1_000_000,
  });
  return { g, ricariche, flush, memoria };
}

describe('stessaFirma e chiediAlSW', () => {
  it('confronto d\'insiemi', () => {
    expect(stessaFirma(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(stessaFirma(['a', 'b', 'b'], ['b', 'a'])).toBe(true);
    expect(stessaFirma(['a'], ['a', 'b'])).toBe(false);
    expect(stessaFirma([], [])).toBe(true);
  });
  it('risposta via MessageChannel; senza risposta rifiuta dopo il timeout', async () => {
    const info = await chiediAlSW<InfoVersione>(new SwFinto(FIRMA) as unknown as ServiceWorker, { tipo: 'versione' });
    expect(info.versione).toBe('abc123def456');
    await expect(chiediAlSW(new SwFinto(null) as unknown as ServiceWorker, { tipo: 'versione' }, 20)).rejects.toThrow(/non risponde/);
  });
});

describe('T-SW-13 valutazione della versione in attesa', () => {
  it('stessa firma → SKIP_WAITING silenzioso, nessuna fase pronto, nessun reload', async () => {
    const { g, ricariche } = gestore();
    const reg = new RegFinta();
    const w = new SwFinto([...FIRMA].reverse());
    reg.waiting = w;
    g.osserva(reg as unknown as ServiceWorkerRegistration);
    await attendi(() => w.ricevuti.length >= 2);
    expect(w.ricevuti).toEqual([{ tipo: 'versione' }, { tipo: 'SKIP_WAITING' }]);
    expect(g.fase()).toBe('nessuno');
    cont.cambia();                                   // controllerchange non chiesto
    expect(ricariche).toEqual([]);
  });
  it('firma diversa → pronto', async () => {
    const { g } = gestore();
    const reg = new RegFinta();
    reg.waiting = new SwFinto(['assets/index-B.js']);
    g.osserva(reg as unknown as ServiceWorkerRegistration);
    await attendi(() => g.fase() === 'pronto');
    expect(g.fase()).toBe('pronto');
  });
  it('nessuna risposta in 2 s → pronto', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { g } = gestore();
    const reg = new RegFinta();
    reg.waiting = new SwFinto(null);
    g.osserva(reg as unknown as ServiceWorkerRegistration);
    await vi.advanceTimersByTimeAsync(ATTESA_RISPOSTA_SW_MS);
    expect(g.fase()).toBe('pronto');
  });
  it('updatefound → installed con un controller → valuta; al primo install (nessun controller) niente', async () => {
    const { g } = gestore();
    const reg = new RegFinta();
    g.osserva(reg as unknown as ServiceWorkerRegistration);
    const w = new SwFinto(['assets/index-B.js']);
    w.state = 'installing';
    reg.trova(w);
    w.diventa('installed');
    await attendi(() => g.fase() === 'pronto');
    expect(g.fase()).toBe('pronto');

    cont.controller = null;
    const p = gestore();
    const r2 = new RegFinta();
    p.g.osserva(r2 as unknown as ServiceWorkerRegistration);
    const w2 = new SwFinto(['x']);
    r2.trova(w2);
    w2.diventa('installed');
    await new Promise((ok) => { setTimeout(ok, 20); });
    expect(w2.ricevuti).toEqual([]);
    expect(p.g.fase()).toBe('nessuno');
  });
});

async function pronto(g: GestoreAggiornamento, reg: RegFinta): Promise<SwFinto> {
  const w = new SwFinto(['assets/index-B.js']);
  reg.waiting = w;
  g.osserva(reg as unknown as ServiceWorkerRegistration);
  await attendi(() => g.fase() === 'pronto');
  return w;
}

describe('applica, rimanda, guardia (T-SW-15)', () => {
  it('applica: flush, ih_ricarica_ts, SKIP_WAITING, reload una volta sola al controllerchange', async () => {
    const { g, ricariche, flush, memoria } = gestore();
    const reg = new RegFinta();
    const w = await pronto(g, reg);
    const fasi: string[] = [];
    g.suCambio((f) => { fasi.push(f); });
    await g.applica();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(memoria.getItem(CHIAVE_RICARICA)).toBe('1000000');
    expect(w.ricevuti.at(-1)).toEqual({ tipo: 'SKIP_WAITING' });
    expect(fasi).toEqual(['applicando']);
    cont.cambia();
    cont.cambia();
    expect(ricariche).toEqual([1]);
  });
  it('watchdog di 8 s: controller cambiato ma pagina ancora qui → reload; controller fermo → bloccato', async () => {
    const a = gestore();
    const r = new RegFinta();
    await pronto(a.g, r);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await a.g.applica();
    cont.controller = { nuovo: true };               // cambiato senza evento
    await vi.advanceTimersByTimeAsync(ATTESA_CONTROLLER_MS);
    expect(a.ricariche).toEqual([1]);
    vi.useRealTimers();

    cont = new ContenitoreFinto();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: cont });
    const b = gestore();
    const r2 = new RegFinta();
    await pronto(b.g, r2);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await b.g.applica();
    await vi.advanceTimersByTimeAsync(ATTESA_CONTROLLER_MS);
    expect(b.ricariche).toEqual([]);
    expect(b.g.fase()).toBe('bloccato');
  });
  it('watchdog: controllerchange arrivato ma pagina ancora qui dopo 8 s (reload bloccato) → secondo reload e bloccato', async () => {
    const { g, ricariche } = gestore();
    await pronto(g, new RegFinta());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await g.applica();
    cont.cambia();                                   // ricarica() chiamata, ma la pagina resta (iOS standalone offline)
    expect(ricariche).toEqual([1]);
    expect(g.fase()).toBe('applicando');
    await vi.advanceTimersByTimeAsync(ATTESA_CONTROLLER_MS);
    expect(ricariche).toEqual([1, 1]);
    expect(g.fase()).toBe('bloccato');               // «Chiudi e riapri…», mai più «Aggiorno…» per sempre
    cont.cambia();
    expect(ricariche).toEqual([1, 1]);
  });
  it('guardia: ricaricata da meno di 15 s → nessun reload automatico, fase bloccato', async () => {
    const { g, ricariche } = gestore({ memoria: { [CHIAVE_RICARICA]: String(1_000_000 - 5000) } });
    await pronto(g, new RegFinta());
    await g.applica();
    cont.cambia();
    expect(ricariche).toEqual([]);
    expect(g.fase()).toBe('bloccato');
  });
  it('rimanda → rimandato; applica da rimandato non fa nulla', async () => {
    const { g, flush } = gestore();
    await pronto(g, new RegFinta());
    g.rimanda();
    expect(g.fase()).toBe('rimandato');
    await g.applica();
    expect(flush).not.toHaveBeenCalled();
  });
});

describe('banner d\'aggiornamento', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    host.id = 'banner-aggiornamento';
    document.body.appendChild(host);
  });
  afterEach(() => { host.remove(); });

  it('nascosto finché non c\'è una versione pronta; role=status; Aggiorna e Dopo', async () => {
    const { g } = gestore();
    const b = creaBannerAggiornamento(host, g, () => false);
    expect(host.hidden).toBe(true);
    expect(host.getAttribute('role')).toBe('status');
    await pronto(g, new RegFinta());
    expect(host.hidden).toBe(false);
    expect(host.textContent).toContain(TESTI_AGGIORNAMENTO.pronto);
    expect(host.querySelector('[data-a="aggiorna"]')?.textContent).toBe('Aggiorna');
    host.querySelector<HTMLElement>('[data-a="aggiorna-dopo"]')?.click();
    expect(g.fase()).toBe('rimandato');
    expect(host.hidden).toBe(true);
    b.aggiorna();
    expect(host.hidden).toBe(true);
  });
  it('T-SW-15: occupato → nascosto; diventa libero → visibile al prossimo aggiorna()', async () => {
    const { g } = gestore();
    let occupato = true;
    const b = creaBannerAggiornamento(host, g, () => occupato);
    await pronto(g, new RegFinta());
    expect(host.hidden).toBe(true);
    occupato = false;
    b.aggiorna();
    expect(host.hidden).toBe(false);
  });
  it('Aggiorna → «Aggiorno…» disabilitato; bloccato → «Chiudi e riapri…»', async () => {
    const { g } = gestore({ memoria: { [CHIAVE_RICARICA]: String(1_000_000 - 1000) } });
    creaBannerAggiornamento(host, g, () => false);
    await pronto(g, new RegFinta());
    host.querySelector<HTMLElement>('[data-a="aggiorna"]')?.click();
    await attendi(() => g.fase() === 'applicando');
    const btn = host.querySelector<HTMLButtonElement>('[data-a="aggiorna"]');
    expect(btn?.textContent).toBe(TESTI_AGGIORNAMENTO.applicando);
    expect(btn?.disabled).toBe(true);
    cont.cambia();
    expect(host.textContent).toBe(TESTI_AGGIORNAMENTO.bloccato);
  });
});
