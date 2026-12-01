/* Regressioni della stabilizzazione (P13; contratto §9.4 punto 5, D-43): difetti nati dall'incontro di due pacchetti,
   trovati negli E2E e corretti dai proprietari. Ogni test fallisce sul codice di prima della correzione (giro 1:
   d726521). serviArchivio sempre attivo (C-11); orologio prima di goto; dati solo sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apri, tab } from './aiuti.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-16T18:00:00+01:00';

test.describe('giro 1', () => {
  test('D8 (P10 × P07): in vista trainer «⏱ …» della scheda compilata (.sch .scg.modo) regge il contrasto sulla pillola di .modo', async ({ page, context }) => {
    // il markup <div class="scg modo"> (P10, r.2929 della 1.0) prende la pillola tinta di .modo (componenti.css, P07) e il
    // colore di .sch .scg (storico.css, P10): con --testo-3 su quella pillola axe dava color-contrast (serious)
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-15T19:00:00.000Z', luoghi: [],
      sessioni: [seduta({ id: '2026-11-12-a', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'A',
        esercizi: { 'distensioni-manubri': [S(12, 8), S(12, 8)], 'push-up-sbarra': [S(null, 10)] } })] }));
    await page.clock.install({ time: new Date(ORA) });
    await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tourTrainer);   // niente velo del tour sopra
    await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.novitaTrainer);
    await page.goto('trainer.html#k=' + CHIAVE_PROVA);
    await page.waitForURL(/index\.html\?trainer/);
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    // dal 01/12 le tendine partono chiuse anche in vista trainer: si apre la pagina «Sedute» e si aprono tutte, così i
    // corpi (§4.6, al toggle) ci sono tutti
    await apriPaginaStorico(page, 'sedute');
    const tendine = page.locator('#sessList details.sess');
    for (const d of await tendine.all()) await d.locator('summary').click();
    await expect(page.locator('#sessList details.sess:not([data-disegnata])')).toHaveCount(0);
    await expect(page.locator('#sessList details.sess[data-attesa]')).toHaveCount(0);   // corpi disegnati (§4.6)
    const modo = page.locator('#sessList .sch .scg.modo');
    await expect(modo.first()).toBeVisible();
    const n = await modo.count();
    const r = await new AxeBuilder({ page }).include('#sessList .sch .scg.modo').withRules(['color-contrast']).analyze();
    expect(r.violations.flatMap((v) => v.nodes.map((x) => x.target.join(' ') + ' · ' + String(x.failureSummary)))).toEqual([]);
    // ogni «⏱» misurato davvero (né «incomplete» né saltato): senza, il test passerebbe a vuoto
    expect(r.passes.find((p) => p.id === 'color-contrast')?.nodes.length).toBe(n);
  });

  test('INV-202 (P06 × P10): il campo file si azzera subito, anche quando lo Storico non si ridisegna (file rifiutato)', async ({ page }) => {
    // prima il campo tornava vuoto solo col ridisegno dello Storico (P10) dopo un import riuscito, in un frame successivo:
    // con un file rifiutato non si ridisegna nulla e il campo restava «C:\fakepath\…» (r.1830: e.target.value='')
    await apri(page, { ora: ORA, idb: { stato: stato([]) } });
    await tab(page, 'history');
    await page.locator('#fileImport').setInputFiles({ name: 'non-valido.json', mimeType: 'application/json', buffer: Buffer.from('non è un backup') });
    await expect(page.locator('#sheetHost .sheet')).toContainText('File non valido: serve un backup di questa app');
    expect(await page.locator('#fileImport').inputValue()).toBe('');
  });

  test('D-a (P12 × P01): «Copia dettagli» scrive il nome dell\'app una volta sola', async ({ page }) => {
    // testoDiagnostica (errori/diagnostica.ts, P01) mette già «IronHorse » davanti alla versione che main.ts le passa
    // (P12): con VERSIONE_APP = 'IronHorse 2.0' la riga usciva «IronHorse IronHorse 2.0»
    await apri(page, { ora: ORA, idb: { stato: stato([]) } });
    await tab(page, 'history');
    await apriPaginaStorico(page, 'dati');
    await page.locator('#btnDiagnostica').click();
    await page.locator('#sheetHost [data-a="diag-copia"]').click();
    await expect.poll(async () => (await registroPiattaforma(page)).appunti).not.toBeNull();
    const righe = ((await registroPiattaforma(page)).appunti ?? '').split('\n');
    expect(righe.filter((r) => r.includes('IronHorse IronHorse'))).toEqual([]);
    expect(righe.find((r) => r.startsWith('IronHorse'))).toBe('IronHorse 2.0');   // SW bloccato: niente «· <versione SW>»
  });
});
