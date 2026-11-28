/* E-PQ-01 (bp-5 §9.8; INV-242…246, D-47): prima visita online con dati seminati e service worker attivo; offline
   l'app si apre su Allenamento e una spunta finisce in IndexedDB; la vista trainer offline DOPO un'apertura online
   decifra la copia del SW; senza apertura precedente dice «Sei offline e non ho una copia dello storico…».
   Progetto «sw». serviArchivio sempre attivo: su Chromium context.route vede anche le richieste del SW (C-11). */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';

const archivio = (): object => ({
  formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z',
  sessioni: [seduta({ id: '2026-11-03-o1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } })],
  luoghi: [],
});

async function controllata(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('E-PQ-01: offline l\'app si apre su Allenamento e una spunta va in IndexedDB', async ({ page, context }) => {
  await serviArchivio(context, { status: 404 });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaIDB(page, stato([seduta({ id: '2026-11-03-o0', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } })]));
  await controllata(page, './');
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(page.locator('#view-workout')).toHaveClass(/\bon\b/);
  await page.locator('article.ex[data-ex] .serie[data-i="0"] [data-a="ck"]').first().click();
  await expect.poll(async () => {
    const s = (await leggiIDB(page)).stato as { sessioni: { chiusa: boolean; esercizi: Record<string, { fatta: boolean }[]> }[] };
    return s.sessioni.some((x) => !x.chiusa && Object.values(x.esercizi).some((ss) => ss.some((y) => y.fatta)));
  }).toBe(true);
});

test('E-PQ-01: vista trainer offline dopo un\'apertura online → storico dalla copia del SW', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await controllata(page, 'trainer.html#k=' + CHIAVE_PROVA);
  await page.reload();                                                   // controllata: il SW salva la copia dell'archivio
  await expect(page.locator('#sessList details.sess')).toHaveCount(1);
  await serviArchivio(context, 'offline');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#sessList details.sess')).toHaveCount(1);
  await expect(page.locator('[data-testid="errore-trainer"]')).toHaveCount(0);
});

test('E-PQ-01: vista trainer offline senza apertura precedente → «Sei offline e non ho una copia dello storico…»', async ({ page, context }) => {
  await serviArchivio(context, 'offline');
  await controllata(page, './?trainer#k=' + CHIAVE_PROVA);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-testid="errore-trainer"]')).toContainText('Sei offline e non ho una copia dello storico: riprova con la rete.');
});
