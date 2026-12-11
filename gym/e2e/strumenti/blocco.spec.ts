/* E2E del cronometro EMOM/AMRAP (Scheda 3, ui/allenamento/blocco.ts, dominio/blocco.ts): EMOM con le serie segnate a ogni
   minuto finito, ripresa dopo «Riduci» e dopo un ricaricamento, voce e vibrazione al cambio di minuto, niente recupero;
   superset alternato; AMRAP con «+1 round», −1 e salvataggio a fine tempo nella serie a max; pannello accessibile.
   Orologio finto con lo scarto di Roma (Scheda 3: dal 23/11/2026, giorno A martedì 01/12 = settimana 2). */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import type { Stato } from '../../src/types.ts';
import { leggiIDB } from '../aiuti/dati.ts';
import { apri, apriCard, card, serieIDB, tocchiAlmeno44 } from './sala.ts';

const ORA_S3 = '2026-12-01T18:00:00+01:00';
const pannello = (page: Page) => page.locator('.sheet.blocco');
const fatte = (page: Page, exId: string) => card(page, exId).locator('.serie.fatta');

test.describe('cronometro EMOM/AMRAP (Scheda 3)', () => {
  test('EMOM 10′ × 5: una serie a minuto finito, «Riduci» e ricarica non perdono il conto, niente recupero, fine col toast', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="A"]').click();
    await apriCard(page, 'push-up-sbarra-emom');
    const avvia = card(page, 'push-up-sbarra-emom').locator('[data-a="blocco"]');
    await expect(avvia).toHaveText('⏱ Avvia EMOM 10′');
    await avvia.click();
    await expect(pannello(page).locator('.blk-et')).toHaveText(/minuto 1 di 10/i);
    await expect(pannello(page).locator('.blk-tempo')).toHaveText('1:00');
    await expect(pannello(page).locator('.blk-ora')).toContainText('5 rip');
    await page.clock.runFor(61_000);
    await expect(pannello(page).locator('.blk-et')).toHaveText(/minuto 2 di 10/i);
    await expect(fatte(page, 'push-up-sbarra-emom')).toHaveCount(1);
    await expect(page.locator('#focus-bar .fb--recupero')).toHaveCount(0);           // il ritmo lo dà il cronometro
    const v = (await registroPiattaforma(page)).vibrazioni.length;
    expect(v).toBeGreaterThanOrEqual(2);                                              // avvio + minuto 2
    await pannello(page).locator('[data-a="bl-riduci"]').click();
    await expect(pannello(page)).toHaveCount(0);
    await expect(card(page, 'push-up-sbarra-emom').locator('[data-a="blocco"]')).toHaveText('⏱ Riapri il cronometro');
    // ridotto: la pillola sopra la nav tiene il conto e riapre il pannello (audit del 01/12)
    const pillola = page.locator('.blk-pillola');
    await expect(pillola).toBeVisible();
    await expect(pillola).toContainText(/EMOM · minuto 2\/10/);
    await pillola.click();
    await expect(pannello(page)).toBeVisible();
    await expect(pillola).toBeHidden();
    await pannello(page).locator('[data-a="bl-riduci"]').click();
    await page.clock.runFor(120_000);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await expect(pannello(page).locator('.blk-et')).toHaveText(/minuto 4 di 10/i);    // ripreso dall'orologio, pannello riaperto
    await pannello(page).locator('[data-a="bl-riduci"]').click();
    await apriCard(page, 'push-up-sbarra-emom');
    await expect(fatte(page, 'push-up-sbarra-emom')).toHaveCount(3);
    // fino alla fine a passi di un secondo: il toast di fine dura pochi secondi
    await page.clock.runFor(5 * 60_000);
    let toast = '';
    for (let k = 0; k < 200 && !toast.includes('EMOM finito'); k++) {
      await page.clock.runFor(1000);
      toast = await page.locator('#toasts').innerText();
    }
    expect(toast).toContain('EMOM finito: 10 serie segnate');
    await expect(pannello(page)).toHaveCount(0);
    // finito l'EMOM l'app passa all'esercizio dopo e chiude questa card (11/12: gli esercizi prima, mai iniziati, sono
    // superati): la si riapre per contare le serie
    await expect(card(page, 'rematore-bilanciere')).toHaveClass(/\bactive\b/);
    await apriCard(page, 'push-up-sbarra-emom');
    await expect(fatte(page, 'push-up-sbarra-emom')).toHaveCount(10);
    expect(await serieIDB(page, 'push-up-sbarra-emom', 9)).toEqual({ kg: null, reps: 5, fatta: true });
    expect(await page.evaluate(() => localStorage.getItem('gym_blocco_v1'))).toBeNull();
  });

  test('EMOM alternato: minuti dispari alzate laterali, pari curl hammer; «Termina» tiene le serie dei minuti finiti', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="B"]').click();
    await apriCard(page, 'alzate-laterali-emom');
    await card(page, 'alzate-laterali-emom').locator('[data-a="blocco"]').click();
    await expect(pannello(page).locator('.blk-ora')).toContainText('Alzate laterali');
    await expect(pannello(page).locator('.blk-poi')).toContainText('Curl hammer');
    await page.clock.runFor(61_000);
    await expect(pannello(page).locator('.blk-ora')).toContainText('Curl hammer');
    await page.clock.runFor(60_000);
    page.once('dialog', (d) => { void d.accept(); });
    await pannello(page).locator('[data-a="bl-termina"]').click();
    await expect(pannello(page)).toHaveCount(0);
    await apriCard(page, 'curl-hammer');
    await expect(fatte(page, 'alzate-laterali-emom')).toHaveCount(1);
    await expect(fatte(page, 'curl-hammer')).toHaveCount(1);
    expect(await serieIDB(page, 'alzate-laterali-emom', 0)).toEqual({ kg: 6, reps: 6, fatta: true });
  });

  test('AMRAP 12′: +1 round e −1, avvisi, a fine tempo le ripetizioni vanno nella serie a max; pannello accessibile', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="A"]').click();
    await apriCard(page, 'chin-up-fronte-amrap');
    const avvia = card(page, 'chin-up-fronte-amrap').locator('[data-a="blocco"]');
    await expect(avvia).toHaveText('⏱ Avvia AMRAP 12′');
    await avvia.click();
    await expect(pannello(page).locator('.blk-tempo')).toHaveText('12:00');
    for (let k = 0; k < 7; k++) await pannello(page).locator('[data-a="bl-round"]').click();
    await pannello(page).locator('[data-a="bl-meno"]').click();
    await expect(pannello(page).locator('.blk-conto b')).toHaveText('6');
    const r = await new AxeBuilder({ page }).include('.sheet.blocco').analyze();
    expect(r.violations.filter((x) => x.impact === 'critical' || x.impact === 'serious').map((x) => x.id + ': ' + x.nodes.map((n) => n.target.join(' ')).join(', '))).toEqual([]);
    // il pannello si ridisegna a ogni secondo: si rilegge ogni bottone per indice invece di tenere nodi che si staccano
    const bottoni = pannello(page).locator('button');
    for (let i = 0, n = await bottoni.count(); i < n; i++) {
      await expect.poll(async () => (await bottoni.nth(i).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await page.clock.runFor(11 * 60_000 + 50_000);
    let toast = '';
    for (let k = 0; k < 60 && !toast.includes('AMRAP finito'); k++) {
      await page.clock.runFor(1000);
      toast = await page.locator('#toasts').innerText();
    }
    expect(toast).toContain('AMRAP finito: 6 ripetizioni segnate');
    await expect(pannello(page)).toHaveCount(0);
    expect(await serieIDB(page, 'chin-up-fronte-amrap', 0)).toEqual({ kg: null, reps: 6, fatta: true });   // corpo: kg vuoto, come la spunta
  });
});

test.describe('side plank a lati alternati (Scheda 3, richiesta del 04/12)', () => {
  test('6 righe 1 SX, 1 DX…; il countdown segna «sinistro 1» e il bottone passa a «destro 1»', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="B"]').click();
    await apriCard(page, 'side-plank');
    const c = card(page, 'side-plank');
    await expect(c.locator('.serie')).toHaveCount(6);
    await expect(c.locator('.serie .n')).toHaveText(['1SX', '1DX', '2SX', '2DX', '3SX', '3DX']);
    const avvia = c.locator('[data-a="plank"]');
    await expect(avvia).toHaveText('▶ Avvia sinistro 1 · 20"');
    await avvia.click();
    await page.clock.runFor(21_000);
    await expect(c.locator('.serie.fatta')).toHaveCount(1);
    await expect(c.locator('.serie').first()).toHaveClass(/fatta/);
    await expect(avvia).toHaveText('▶ Avvia destro 1 · 20"');
    await expect(page.locator('.toast').filter({ hasText: 'Plank 20" completato · ora destro 1' })).toHaveCount(1);
    await c.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('side-plank.png') });
    expect((await new AxeBuilder({ page }).include('#workoutList article.ex[data-ex="side-plank"]').analyze()).violations).toEqual([]);
  });
});

test.describe('esercizi saltati (richiesta dell\'11/12)', () => {
  test('«⏭ Salto questo esercizio»: card tratteggiata «⏭ Saltato», si passa al prossimo, salvato; «↩ Lo faccio comunque» lo rimette', async ({ page }) => {
    await apri(page, ORA_S3);
    await page.locator('#dayChips button[data-g="B"]').click();
    await apriCard(page, 'dip-elastico-amrap');
    const dip = card(page, 'dip-elastico-amrap');
    await dip.locator('[data-a="salta"]').click();
    await expect(page.locator('.toast').filter({ hasText: 'saltato: si passa al prossimo' })).toHaveCount(1);
    await expect(dip).toHaveClass(/\bsaltato\b/);
    await expect(dip.locator('.sum')).toHaveText('⏭ Saltato');
    // l'esercizio attivo è quello dopo (gli stacchi non sono iniziati: restano primi)
    await expect(card(page, 'stacchi-rumeni-bilanciere')).toHaveClass(/\bactive\b/);
    await expect.poll(async () => ((await leggiIDB(page)).stato as Stato | null)?.sessioni[0]?.saltati).toEqual({ 'dip-elastico-amrap': true });
    await apriCard(page, 'dip-elastico-amrap');
    await expect(dip.locator('[data-a="salta"]')).toHaveText('↩ Lo faccio comunque');
    expect((await new AxeBuilder({ page }).include('#workoutList article.ex[data-ex="dip-elastico-amrap"]').analyze()).violations).toEqual([]);
    await dip.locator('[data-a="salta"]').click();
    await expect(dip).not.toHaveClass(/\bsaltato\b/);
    await tocchiAlmeno44(dip);
  });
});
