/* E-PQ-08b (bp-5 §9.8, con bp-2 E-SW-04): vista trainer con il service worker attivo. Nessuna chiave di nessuna cache
   contiene il frammento con la chiave ('#' o 'k='); l'archivio sta in UNA voce senza query (C-44, D-48).
   Progetto «sw». serviArchivio sempre attivo: su Chromium context.route vede anche le richieste del SW (C-11). */
import { expect, test } from '@playwright/test';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { chiaviCache, databasi } from '../aiuti/dati.ts';
import { S, seduta } from '../aiuti/fixture.ts';

const archivio = (): object => ({
  formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z',
  sessioni: [seduta({ id: '2026-11-03-w1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } })],
  luoghi: [],
});

test('E-PQ-08b: nessuna voce di cache con la chiave; una sola voce per l\'archivio, senza ?t=', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer#k=/);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();                                                   // ora controllata: l'archivio passa dal SW
  await expect(page.locator('#sessList details.sess')).toHaveCount(1);
  const chiavi = await chiaviCache(page);
  expect(chiavi.length).toBeGreaterThan(0);
  for (const k of chiavi) {
    expect(k).not.toContain('#');
    expect(k).not.toContain('k=');
    expect(k).not.toContain(CHIAVE_PROVA);
  }
  const archivi = chiavi.filter((k) => k.includes('storico.enc.json'));
  expect(archivi).toHaveLength(1);
  expect(archivi[0]).toMatch(/\/storico\.enc\.json$/);
  expect(await databasi(page)).toEqual([]);
});
