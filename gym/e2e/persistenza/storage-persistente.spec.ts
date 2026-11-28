/* Richiesta di storage persistente nel browser vero (P02, bp-1 §11.5, INV-009) con navigator.storage finto. Installata
   (display-mode standalone simulato) e persisted() falso → persist() all'avvio; installata e già persistente → nessun
   persist(); non installata → nulla all'avvio, persist() alla prima chiusura di seduta (gesto dell'utente). La sola
   richiesta non fa commit: meta.rev su disco non cambia. storico.enc.json sempre intercettato (C-11). Dati solo
   sintetici. Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { Meta } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';

const ORA = '2026-11-20T18:00:00';
const REV = 7;

interface Chiamate { persisted: number; persist: number }

/** persisted() e persist() finti sull'oggetto navigator.storage (gli altri metodi restano veri); con `installata`
 *  matchMedia('(display-mode: standalone)') combacia, come nella web app aperta dalla Home. */
async function storageFinto(page: Page, o: { installata: boolean; giaPersistente: boolean }): Promise<void> {
  await page.addInitScript((opz) => {
    const reg: Chiamate = { persisted: 0, persist: 0 };
    (window as unknown as { __ihStorage: Chiamate }).__ihStorage = reg;
    Object.defineProperty(navigator.storage, 'persisted', {
      configurable: true, value: () => { reg.persisted++; return Promise.resolve(opz.giaPersistente); },
    });
    Object.defineProperty(navigator.storage, 'persist', {
      configurable: true, value: () => { reg.persist++; return Promise.resolve(false); },
    });
    if (opz.installata) {
      const vera = window.matchMedia.bind(window);
      window.matchMedia = (q: string): MediaQueryList => (/display-mode:\s*standalone/.test(q)
        ? {
          matches: true, media: q, onchange: null, addListener: () => undefined, removeListener: () => undefined,
          addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
        } as MediaQueryList
        : vera(q));
    }
  }, o);
}

const chiamate = (page: Page): Promise<Chiamate> =>
  page.evaluate(() => ({ ...(window as unknown as { __ihStorage: Chiamate }).__ihStorage }));
const avviata = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
};

/** Una seduta chiusa (niente proposta di ripristino dal sito) e meta alla rev REV. */
async function seminaDati(page: Page): Promise<void> {
  const chiusa = seduta({ id: '2026-11-12-aaaaaaa', data: '2026-11-12', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } });
  await seminaIDB(page, stato([chiusa]), { rev: REV });
}

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, { status: 404 });              // C-11: mai il file su disco, anche per il 404
  await page.clock.install({ time: new Date(ORA) });
  // utente che ha già visto il tutorial: senza gym_tut_v1 il dialog di primo avvio (900 ms, INV-228) coprirebbe i tasti
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tutorial);
  page.on('dialog', (d) => { void d.accept(); });
});

test('installata, persisted() falso: persist() all\'avvio; meta.rev su disco non cambia', async ({ page }) => {
  await storageFinto(page, { installata: true, giaPersistente: false });
  await seminaDati(page);
  await page.goto('./');
  await avviata(page);
  await expect.poll(() => chiamate(page)).toEqual({ persisted: 1, persist: 1 });
  expect(((await leggiIDB(page)).meta as Meta).rev).toBe(REV);
});

test('installata e già persistente: nessun persist()', async ({ page }) => {
  await storageFinto(page, { installata: true, giaPersistente: true });
  await seminaDati(page);
  await page.goto('./');
  await avviata(page);
  await expect.poll(() => chiamate(page)).toEqual({ persisted: 1, persist: 0 });
  expect(((await leggiIDB(page)).meta as Meta).rev).toBe(REV);
});

test('non installata: nulla all\'avvio, persist() alla prima chiusura di seduta', async ({ page }) => {
  await storageFinto(page, { installata: false, giaPersistente: false });
  await seminaDati(page);
  await page.goto('./');
  await avviata(page);
  expect(await chiamate(page)).toEqual({ persisted: 0, persist: 0 });
  expect(((await leggiIDB(page)).meta as Meta).rev).toBe(REV);

  await page.locator('button.ck[data-a=ck]').first().click();
  expect(await chiamate(page)).toEqual({ persisted: 0, persist: 0 });   // la spunta non è una chiusura
  await page.locator('#btnCloseSession').click();
  await expect.poll(() => chiamate(page)).toEqual({ persisted: 0, persist: 1 });
});
