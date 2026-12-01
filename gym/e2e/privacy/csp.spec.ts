/* E-PQ-11 (bp-5 §8.7, §9.8; D-35): percorso completo (seduta, storico, report, pubblica, export) con la CSP della build:
   zero eventi securitypolicyviolation e nessuna richiesta verso un'origine diversa da quella dell'app.
   serviArchivio sempre attivo (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

test('E-PQ-11: nessuna violazione della CSP, nessuna richiesta fuori origine', async ({ page, context, baseURL }) => {
  const origine = new URL(baseURL ?? 'http://localhost:4174/').origin;
  const fuori: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== origine) fuori.push(r.url());
  });
  page.on('dialog', (d) => { void d.accept(); });
  await serviArchivio(context, { status: 404 });
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date('2026-11-16T18:00:00') });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => { w.__csp.push(e.violatedDirective + ' ' + e.blockedURI); });
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaIDB(page, stato([
    seduta({ id: '2026-11-03-c1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } }),
  ]), undefined, { chiaveTrainer: CHIAVE_PROVA });
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').count()).toBe(1);

  // seduta: una spunta
  await page.locator('article.ex[data-ex] .serie[data-i="0"] [data-a="ck"]').first().click();
  // storico, report
  await page.locator('nav.tabs button[data-v=history]').click();
  await page.locator('nav.tabs button[data-v=report]').click();
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  // pubblica (download dal foglio) ed export in chiaro
  const pubblicato = page.waitForEvent('download');
  await page.locator('#btnPubblica').click();
  const consegna = page.locator('#sheetHost [data-a="consegna"]');
  await expect(page.locator('#sheetHost .sheet')).toContainText('cifrato per il link di Stefano');
  if (await consegna.isVisible()) await consegna.click();
  await pubblicato;
  await page.locator('#sheetHost [data-close]').first().click();
  const backup = page.waitForEvent('download');
  await page.locator('#btnExport').click();
  await page.locator('#sheetHost [data-a="backup-chiaro"]').click();
  await backup;

  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(fuori).toEqual([]);
});
