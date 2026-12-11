/* E2E degli addobbi delle feste (richiesta del 05/12, ui/feste.ts, stile/feste.css): dal 1/12 al 6/1 luci, neve e
   cappello nella testata, saluto delle feste e «Sfida delle feste» in Allenamento e nel riepilogo dello Storico, anche
   per Stefano; dal 7/1 tutto sparisce da solo. Orologio con lo scarto di Roma, dati sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { apri } from '../strumenti/sala.ts';

/** Tre sedute chiuse della Scheda 3 nelle feste (dal 1/12) e una di novembre, che non conta. */
function sedute(): object[] {
  return ['2026-11-26', '2026-12-01', '2026-12-03', '2026-12-04'].map((data, i) => seduta({
    id: data + '-f' + String(i), data, settimana: 1 + Math.floor(i / 2), giorno: i % 2 ? 'B' : 'A', scheda: 3,
    esercizi: { 'side-plank': [S(0, 20), S(0, 20)] },
  }));
}
const sfida = (page: Page) => page.locator('[data-testid="sfida-feste"]');

test.describe('addobbi delle feste', () => {
  test('5 dicembre: testata addobbata, saluto 🎄, albero 3 di 9 in Allenamento e nello Storico', async ({ page }) => {
    await apri(page, '2026-12-05T18:00:00+01:00', statoV3(sedute()));
    await expect(page.locator('body')).toHaveClass(/\bfeste\b/);
    await expect(page.locator('#hiText')).toHaveText('Buonasera 🎄');
    await expect(sfida(page)).toBeVisible();
    await expect(sfida(page).locator('.fs-conto')).toHaveText('3 di 9 sedute');
    await expect(sfida(page).locator('.fs-p.on')).toHaveCount(3);
    await expect(sfida(page)).toContainText('Ancora 6 per accendere la stella');
    // sedute sintetiche col solo side plank: gli altri esercizi del giorno risultano saltati, le palline tremolano
    await expect(sfida(page).locator('.fs-p.on.trema')).toHaveCount(3);
    await expect(sfida(page).locator('.fs-trema')).toHaveText('⚡ 3 palline tremolano: sedute con esercizi saltati');
    const opacita = await sfida(page).locator('.fs-p.on.trema').first().evaluate((el) => getComputedStyle(el).animationName);
    expect(opacita).toBe('fs-fulmina');
    // le luci non prendono il tocco: «?» e «📍» restano premibili
    await page.locator('#btnHelp').click({ trial: true });
    await page.screenshot({ path: test.info().outputPath('feste-allenamento.png') });
    expect((await new AxeBuilder({ page }).include('header.top').include('#feste').analyze()).violations).toEqual([]);
    await page.locator('nav.tabs button[data-v="history"]').click();
    await expect(page.locator('#storicoHub [data-testid="sfida-feste"] .fs-conto')).toHaveText('3 di 9 sedute');
  });

  test('Natale e Befana hanno il loro saluto; il 7 gennaio gli addobbi spariscono', async ({ page }) => {
    await apri(page, '2026-12-25T10:00:00+01:00');
    await expect(page.locator('#hiText')).toHaveText('Buon Natale 🎅');
    await page.clock.setSystemTime(new Date('2027-01-06T10:00:00+01:00'));
    await page.reload();
    await expect(page.locator('#hiText')).toHaveText('Buona Befana 🧦');
    await expect(page.locator('body')).toHaveClass(/\bfeste\b/);
    await page.clock.setSystemTime(new Date('2027-01-07T10:00:00+01:00'));
    await page.reload();
    await expect(page.locator('#hiText')).toHaveText('Buongiorno ☀️');
    await expect(page.locator('body')).not.toHaveClass(/\bfeste\b/);
    await expect(sfida(page)).toHaveCount(0);
  });

  test('Stefano vede l\'albero in cima al riepilogo, col suo saluto di sempre', async ({ context, page }) => {
    await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-12-05T19:00:00.000Z',
      sessioni: sedute(), luoghi: [] }));
    await page.clock.install({ time: new Date('2026-12-05T18:00:00+01:00') });
    await page.addInitScript((k) => { for (const x of k) localStorage.setItem(x, '1'); }, [CHIAVI_LS.tourTrainer, CHIAVI_LS.novitaTrainer]);
    await page.goto('trainer.html#k=' + CHIAVE_PROVA);
    await page.waitForURL(/index\.html\?trainer/);
    await expect(page.locator('#storicoHub [data-testid="sfida-feste"] .fs-conto')).toHaveText('3 di 9 sedute');
    await expect(page.locator('#hiText')).toHaveText('Allenamenti di Ale');
    await expect(page.locator('body')).toHaveClass(/\bfeste\b/);
    await page.screenshot({ path: test.info().outputPath('feste-trainer.png') });
  });
});
