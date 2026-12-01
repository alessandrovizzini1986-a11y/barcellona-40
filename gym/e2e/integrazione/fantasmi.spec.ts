/* E-PQ-05 (P12; contratto §4.3 «il disegno è in sola lettura»; INV-015, C-30, C-35, D-50; bp-1 §6.3, bp-5 §1.5.2):
   con dati seminati, pref.geo = true e un GPS finto vicino a una palestra salvata, si toccano tutte le tab e tutti i
   giorni, si apre e si chiude la modalità trainer e il cassetto senza tasti, si cambia il livello della voce, si apre
   l'anteprima del trainer, si ricarica: meta.rev invariato, stesse sedute, gym_v1 identico byte per byte. Il riferimento
   è il SEME, non lo stato dopo l'avvio: anche l'avvio e il GPS silenzioso non devono scrivere (C-35), quindi dopo il
   boot meta.rev vale ancora 1 (metaDiProva) e lo stato in IndexedDB è la fixture, luoghi e luogoId compresi.
   serviArchivio sempre attivo (C-11); dati solo sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA } from '../aiuti/busta-node.ts';
import { leggiIDB, metaDiProva } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { apri, card, giorno, tab } from './aiuti.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-16T18:30:00+01:00';
const PALESTRA = { id: 'l1', nome: 'Palestra Prova 1', lat: 45.0703, lng: 7.6869 };

const dati = (): object => stato([
  seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
  seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
  seduta({ id: '2026-11-16-c', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'A', chiusa: false,
    inizio: new Date(ORA).getTime() - 15 * 60_000, esercizi: { 'hack-squat': [S(20, 6), S(null, null, false), S(null, null, false)] } }),
], { luoghi: [PALESTRA], pref: { geo: true } });

async function impronta(page: Page): Promise<{ rev: unknown; mirror: string | null; stato: unknown }> {
  const { meta, stato: st } = await leggiIDB(page);
  return {
    rev: (meta as { rev?: unknown } | null)?.rev,
    // seminato in IndexedDB: il mirror non c'è e nessuna scrittura deve crearlo
    mirror: await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.dati),
    stato: st,
  };
}

test('E-PQ-05: navigare, guardare e aprire senza toccare tasti non scrive nulla', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: PALESTRA.lat, longitude: PALESTRA.lng });
  await apri(page, { ora: ORA, idb: { stato: dati(), segreti: { chiaveTrainer: CHIAVE_PROVA } } });
  // GPS silenzioso (INV-215): riconosce la palestra; poi i timer dell'avvio (toast, tutorial) hanno tempo di scattare
  await expect(page.locator('#placeName')).toHaveText(PALESTRA.nome);
  await page.clock.runFor(1500);
  // il confronto è col seme: l'avvio e il GPS silenzioso non hanno scritto nulla (C-35, §4.2 punto 11)
  const prima = await impronta(page);
  // lo stato è la fixture intera: stesse sedute, nessun luogoId nella seduta in corso, luoghi e pref.geo come seminati
  expect(prima.rev).toBe(metaDiProva(0).rev);
  expect(prima.stato).toEqual(dati());

  // tutte le tab, tutti i giorni
  for (const v of ['plan', 'history', 'report', 'workout'] as const) await tab(page, v);
  for (const g of ['B', 'A']) await giorno(page, g);

  // modalità trainer aperta e chiusa (INV-141)
  await card(page, 'hack-squat').locator('[data-a="focus"]').click();
  await expect(page.locator('#focusHost .focus')).toBeVisible();
  await page.locator('#focusHost [data-a="fx-succ"]').click();
  await page.locator('#focusHost [data-a="fx-prec"]').click();
  await page.locator('#focusHost [data-a="fx-chiudi"]').click();
  await expect(page.locator('#focusHost .focus')).toHaveCount(0);

  // cassetto aperto e chiuso senza tasti (bp-3 §7.6)
  await card(page, 'hack-squat').locator('.serie[data-i="1"] [data-a="num"][data-f="kg"]').click();
  await expect(page.locator('#cassetto.aperto')).toBeVisible();
  await page.locator('#cassetto [data-a="chiudi-cassetto"]').click();
  await expect(page.locator('#cassetto.aperto')).toHaveCount(0);

  // livello della voce (r.2749, N-03): da «Bassa» (il predefinito, INV-135) a «Media»; scrive gym_voce e basta.
  // speechSynthesis c'è (piattaformaFinta lo rende muto): il pannello deve esserci, niente salti in silenzio
  await expect(page.locator('#hero [data-a="voce"][data-v="bassa"]')).toHaveAttribute('aria-pressed', 'true');
  const media = page.locator('#hero [data-a="voce"][data-v="media"]');
  await media.click();
  await expect(media).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.voce)).toContain('media');

  // anteprima del trainer: si apre in un'altra scheda, in sola lettura
  await tab(page, 'history');
  await apriPaginaStorico(page, 'dati');
  const [anteprima] = await Promise.all([context.waitForEvent('page'), page.locator('#btnAnteprima').click()]);
  await anteprima.waitForURL(/index\.html\?trainer/);
  await anteprima.waitForFunction(() => document.documentElement.dataset.ihAvvio !== undefined);
  await anteprima.close();

  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(1500);
  const dopo = await impronta(page);
  expect(dopo.rev).toBe(prima.rev);
  expect(dopo.stato).toEqual(dati());
  expect(dopo.mirror).toBe(prima.mirror);
});
