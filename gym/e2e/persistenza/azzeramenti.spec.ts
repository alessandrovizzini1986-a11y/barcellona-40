/* Azzeramenti nel browser vero, parte dati (P02, bp-1 §14.3, INV-207, INV-209, INV-210): dopo il backup scaricato,
   «Azzera lo storico» lascia sessioni [] con luoghi, preferenze e resoconti; «Azzera tutto» (due conferme) lascia lo
   stato vuoto valido, gym_v1 ancora leggibile dalla 1.0 (con la scheda) e nessun TypeError. Entrambi scrivono
   gym_noauto = '1'. Lo slot «pre» ripristinabile è di P06 (e2e/privacy/azzeramento.spec.ts, C-43). storico.enc.json
   sempre intercettato (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { Meta, Stato } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00';

const iniziale = (): Stato => stato([
  seduta({ id: '2026-11-03-aaaaaaa', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
  seduta({ id: '2026-11-05-bbbbbbb', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
], { luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }], pref: { geo: false }, resoconti: { '2': 'Resoconto di prova' } });

const leggiChiave = (page: Page, k: string): Promise<string | null> => page.evaluate((c) => localStorage.getItem(c), k);

/** Avvio con i dati seminati, vista Storico; conferme accettate e contate, errori della pagina raccolti. */
async function apriStorico(page: Page): Promise<{ conferme: string[]; errori: Error[] }> {
  const conferme: string[] = [];
  const errori: Error[] = [];
  page.on('dialog', (d) => { conferme.push(d.message()); void d.accept(); });
  page.on('pageerror', (e) => { errori.push(e); });
  await piattaformaFinta(page);                                // niente share: il backup si scarica
  // utente che ha già visto il tour: senza le sue chiavi il tour di primo avvio (900 ms, D-T4) coprirebbe i tasti
  await page.addInitScript((ks) => { for (const k of ks) localStorage.setItem(k, '1'); }, CHIAVI_TOUR);
  await seminaIDB(page, iniziale());
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  return { conferme, errori };
}

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, { status: 404 });              // C-11: mai il file su disco, anche per il 404
  await page.clock.install({ time: new Date(ORA) });
});

test('INV-207: azzera lo storico dopo il backup; luoghi, preferenze e resoconti restano; gym_noauto = 1', async ({ page }) => {
  const { conferme, errori } = await apriStorico(page);
  const scaricato = page.waitForEvent('download');
  await page.locator('#btnWipeSess').click();
  await scaricato;
  await expect.poll(async () => ((await leggiIDB(page)).stato as Stato).sessioni).toEqual([]);
  const { stato: dopo, meta } = await leggiIDB(page) as { stato: Stato; meta: Meta };
  const prima = iniziale();
  expect(dopo.luoghi).toEqual(prima.luoghi);
  expect(dopo.pref).toEqual(prima.pref);
  expect(dopo.resoconti).toEqual(prima.resoconti);
  expect(meta.noAutoRipristino).toBe(true);
  expect(await leggiChiave(page, CHIAVI_LS.noAuto)).toBe('1');
  expect(conferme).toHaveLength(1);
  expect(errori).toEqual([]);
});

test('INV-209, INV-210: azzera tutto con due conferme; stato vuoto valido, gym_v1 con la scheda, nessun TypeError', async ({ page }) => {
  const { conferme, errori } = await apriStorico(page);
  const scaricato = page.waitForEvent('download');
  await page.locator('#btnWipeAll').click();
  await scaricato;
  await expect.poll(async () => ((await leggiIDB(page)).stato as Stato).sessioni).toEqual([]);
  const { stato: dopo, meta } = await leggiIDB(page) as { stato: Stato; meta: Meta };
  expect(dopo).toEqual({ v: 4, sessioni: [], luoghi: [], pref: { geo: null }, note: {}, resoconti: {}, quarantena: [] });
  expect(meta.noAutoRipristino).toBe(true);
  expect(await leggiChiave(page, CHIAVI_LS.noAuto)).toBe('1');
  const mirror = JSON.parse((await leggiChiave(page, CHIAVI_LS.dati)) ?? '{}') as Record<string, unknown>;
  expect(mirror).toMatchObject({ v: 3, sessioni: [], scheda: { giorni: [] } });   // la 1.0 non va nella migrazione legacy
  expect(conferme).toHaveLength(2);
  await expect(page.locator('#toasts')).toContainText('Tutto azzerato');
  expect(errori).toEqual([]);
});
