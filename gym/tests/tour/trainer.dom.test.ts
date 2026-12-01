// Spotlight Tour del trainer agganciato a avviaTrainer (D-T3, D-T4, D-T5, D-T6; SPEC-TOUR §1.5, §4.2; CRITICA M6): parte
// da solo 900 ms dopo il primo caricamento, anche in errore; 6 passi su Storico e Report coi testi «senza dati» quando
// l'archivio è vuoto; «Chiudi Tour» e Esc scrivono SOLO tour_trainer_v2_done e tour_trainer_novita_hub_done = '1'
// (le uniche scritture locali della vista trainer, D-T3); chi il tour l'aveva già visto riceve una volta il solo passo
// della novità «Settimana per esercizio»; IndexedDB mai aperto; con la chiave non riparte; il «?» lo riapre; un hashchange a tour aperto rifà il
// passo coi dati nuovi. Guscio vero di gym/index.html in happy-dom (ogni rettangolo 0×0: card al centro, senza buco),
// fetch finto con una busta cifrata dal modulo vero, solo dati sintetici.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { azzeraDiagnostica } from '../../src/errori/diagnostica.ts';
import { avviaTrainer } from '../../src/app/trainer.ts';
import { PERCORSO_NOVITA_TRAINER, PERCORSO_TRAINER } from '../../src/app/tour/percorsi.ts';
import { CHIAVE, archivioV4, busta, fetchFinto, json } from '../privacy/condivisione/aiuti.ts';
import { montaGuscio } from '../integrazione/aiuti.ts';

const P = PERCORSO_TRAINER.passi;
const idbOpen = vi.fn();
const q = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel);
const testoDi = (sel: string): string => q(sel)?.textContent ?? '';
const tocca = (sel: string): void => { q(sel)?.click(); };
const pronto = async (n: number, di = P.length): Promise<void> => {
  await vi.waitFor(() => {
    expect(q('#tutHost .tut.pronto')).not.toBeNull();
    expect(testoDi('#tutHost .tut-n')).toBe(String(n) + ' / ' + String(di));
  }, { timeout: 3000, interval: 20 });
};
const esc = (): void => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); };
const voci = (): [string, string | null][] => Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]);
/** Chiusura del tour intero: le due chiavi del trainer, in ordine alfabetico. */
const FINE: [string, string][] = [[CHIAVI_LS.novitaTrainer, '1'], [CHIAVI_LS.tourTrainer, '1']];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T18:00:00+01:00') });
  azzeraDiagnostica();
  localStorage.clear();
  montaGuscio();
  history.replaceState(null, '', '/barcellona-40/gym/index.html?trainer');
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: { open: idbOpen, deleteDatabase: idbOpen } });
  idbOpen.mockClear();
});
afterEach(() => {
  esc();                                                   // nessun tour aperto passa al test dopo
  expect(idbOpen).not.toHaveBeenCalled();                  // INV-192: mai IndexedDB in vista trainer
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('vista trainer senza chiave (errore): D-T4, D-T3', () => {
  it('parte da solo dopo 900 ms; 6 passi con le viste giuste e i testi «senza dati»; «Chiudi Tour» scrive solo le chiavi del trainer', async () => {
    const f = fetchFinto(json({}));
    vi.stubGlobal('fetch', f.f);
    await avviaTrainer('report');
    expect(q('[data-testid="errore-trainer"]')).toBeNull();          // siamo sul Report: lo Storico non è disegnato
    expect(q('#tutHost .tut')).toBeNull();
    await new Promise((ok) => { setTimeout(ok, 700); });
    expect(q('#tutHost .tut')).toBeNull();                             // non prima dei 900 ms
    await pronto(1);
    expect(q('#tutHost .tut')?.dataset['percorso']).toBe('trainer');
    expect(q('#view-history')?.classList.contains('on')).toBe(true);   // il passo 1 disegna lo Storico da sé
    expect(q('[data-testid="errore-trainer"]')).not.toBeNull();
    const viste: string[] = [];
    for (let i = 0; i < P.length; i++) {
      await pronto(i + 1);
      expect(testoDi('.tut-titolo')).toBe(P[i]!.titolo);
      expect(testoDi('.tut-testo')).toBe(P[i]!.testoSenzaDati ?? P[i]!.testo);
      viste.push(['view-history', 'view-report'].filter((id) => q('#' + id)?.classList.contains('on')).join(','));
      expect(voci()).toEqual([]);                                     // nulla prima della chiusura
      expect(testoDi('[data-a="tut-avanti"]')).toBe(i === P.length - 1 ? 'Chiudi Tour' : 'Avanti');
      tocca('#tutHost [data-a="tut-avanti"]');
    }
    expect(viste).toEqual(['view-history', 'view-history', 'view-history', 'view-history', 'view-history', 'view-report']);
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(voci()).toEqual(FINE);
    expect(q('#view-report')?.classList.contains('on')).toBe(true);    // si torna alla vista di partenza
    expect(f.richieste).toEqual([]);                                   // senza chiave nessuna rete
    expect(q('#toasts')?.childElementCount ?? 0).toBe(0);              // niente toast di fine per il trainer
  });

  it('tour già visto ma novità no: partono da sole le due novità, «Chiudi» scrive la sua chiave, poi più niente', async () => {
    localStorage.setItem(CHIAVI_LS.tourTrainer, '1');
    await avviaTrainer('storico');
    await pronto(1, 2);
    expect(q('#tutHost .tut')?.dataset['percorso']).toBe('novita-trainer');
    expect(testoDi('.tut-titolo')).toBe(PERCORSO_NOVITA_TRAINER.passi[0]!.titolo);
    tocca('#tutHost [data-a="tut-avanti"]');
    await pronto(2, 2);
    expect(testoDi('.tut-titolo')).toBe(PERCORSO_NOVITA_TRAINER.passi[1]!.titolo);
    expect(testoDi('[data-a="tut-avanti"]')).toBe('Chiudi');
    tocca('#tutHost [data-a="tut-avanti"]');
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(voci()).toEqual(FINE);
  });

  it('con le due chiavi non parte da solo; il «?» apre il tour intero, Esc lo chiude e il fuoco torna al «?»', async () => {
    localStorage.setItem(CHIAVI_LS.tourTrainer, '1');
    localStorage.setItem(CHIAVI_LS.novitaTrainer, '1');
    await avviaTrainer('storico');
    await new Promise((ok) => { setTimeout(ok, 1500); });
    expect(q('#tutHost .tut')).toBeNull();
    const aiuto = q('#btnHelp');
    expect(aiuto?.getAttribute('aria-label')).toBe('Tour guidato');   // D-T5b
    expect(aiuto?.dataset['a']).toBe('aiuto');
    aiuto?.click();
    await pronto(1);
    expect(testoDi('.tut-titolo')).toBe(P[0]!.titolo);
    esc();
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(document.activeElement).toBe(aiuto);
    expect(voci()).toEqual(FINE);
  });

  it('localStorage che lancia: il tour parte e si chiude lo stesso, senza eccezioni (non ricorda)', async () => {
    const rotto = { getItem: () => { throw new Error('bloccato'); }, setItem: () => { throw new Error('bloccato'); }, length: 0 };
    vi.stubGlobal('localStorage', rotto);
    await avviaTrainer('storico');
    await pronto(1);
    tocca('#tutHost [data-a="tut-salta"]');
    expect(q('#tutHost')?.childElementCount).toBe(0);
  });
});

describe('vista trainer con lo storico pubblicato', () => {
  it('testi con dati; un hashchange da chiave errata a chiave giusta a tour aperto rifà il passo coi dati (CRITICA M6)', async () => {
    const b = await busta(archivioV4());
    const f = fetchFinto(() => json(b));
    vi.stubGlobal('fetch', f.f);
    location.hash = '#k=ChiaveSbagliata2026abc';
    await avviaTrainer('storico');
    await pronto(1);
    tocca('#tutHost [data-a="tut-avanti"]');
    await pronto(2);
    tocca('#tutHost [data-a="tut-avanti"]');
    await pronto(3);
    expect(testoDi('.tut-testo')).toBe(P[2]!.testoSenzaDati);
    location.hash = '#k=' + CHIAVE;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => { expect(testoDi('#tutHost .tut-testo')).toBe(P[2]!.testo); }, { timeout: 5000, interval: 20 });
    await pronto(3);
    expect(q('#glance .ghero')).not.toBeNull();
    expect(voci()).toEqual([]);
    tocca('#tutHost [data-a="tut-salta"]');
    expect(voci()).toEqual(FINE);
  });
});
