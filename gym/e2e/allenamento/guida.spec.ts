/* E2E di «una serie alla volta» (IronHorse 3, 22/12): «Inizia» apre la guida; «Fatta» segna la serie e parte il recupero
   con l'anello; «Sono pronto» lo chiude; il numero apre il tastierino; «Salta» passa all'esercizio dopo; «Elenco» torna
   alla lista con «Continua»; a fine seduta «Chiudi e salva». Scheda 3, giorno A, dati sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { apri, card, serieIDB, tocchiAlmeno44 } from '../strumenti/sala.ts';

const ORA = '2026-12-28T18:00:00+01:00', LP = 'vertical-leg-press';

test.beforeEach(async ({ page }) => {
  await apri(page, ORA);
  await page.evaluate(() => { localStorage.removeItem('gym_elenco'); });       // la guida è la scelta di partenza
  await page.locator('#dayChips button[data-g="A"]').click();
});

test('Inizia → serie → recupero → serie dopo; il carico si corregge dal tastierino', async ({ page }) => {
  await page.locator('#oggi [data-a="inizia"]').click();
  const g = page.locator('#guidaHost .guida');
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-nome')).toHaveText('Vertical leg press');
  await expect(g.locator('.gd-quale')).toHaveText('serie 1 di 5');
  await expect(g.locator('.gd-alta span')).toHaveText(/arrivo previsto \d\d:\d\d/);
  await tocchiAlmeno44(g);
  const v = (await new AxeBuilder({ page }).include('#guidaHost').analyze()).violations;
  expect(v.map((x) => x.id + ' ' + x.nodes.map((n) => n.target.join(' ') + ' ' + (n.failureSummary ?? '').slice(0, 160)).join(' | '))).toEqual([]);
  const kg = (await g.locator('[data-a="gd-kg"]').innerText()).replace(/\D+$/, '');

  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  expect(await serieIDB(page, LP, 0)).toMatchObject({ kg: Number(kg), fatta: true });
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('2:00');
  await page.clock.runFor(31_000);
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('1:29');
  await g.locator('[data-a="gd-piu"]').click();
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('1:44');
  await expect(page.locator('#focus-bar')).toBeHidden();                         // l'anello basta: niente barra doppia
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-quale')).toHaveText('serie 2 di 5');
  await expect(g.locator('.gd-barra i.ok')).toHaveCount(1);

  // il recupero che finisce da solo riporta alla serie
  await g.locator('[data-a="gd-fatta"]').click();
  await page.clock.runFor(125_000);
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-quale')).toHaveText('serie 3 di 5');

  // tocco sul carico: il tastierino di sempre, sopra la guida
  await g.locator('[data-a="gd-kg"]').click();
  await page.clock.runFor(600);
  await page.keyboard.type('175');
  await page.keyboard.press('Escape');
  await page.clock.runFor(600);
  await expect(g.locator('[data-a="gd-kg"]')).toContainText('175');
});

test('Salta passa all\'esercizio dopo; Elenco torna alla lista con «Continua»; alla fine si chiude e si salva', async ({ page }) => {
  await page.locator('#oggi [data-a="inizia"]').click();
  const g = page.locator('#guidaHost .guida');
  await g.locator('[data-a="gd-salta"]').click();
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  await expect(g.locator('[data-a="gd-blocco"]')).toHaveText(/Avvia AMRAP \d+′/);     // il cronometro di sempre, da qui
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#guidaHost')).toHaveCount(0);
  await expect(card(page, LP)).toHaveClass(/saltato/);
  await page.locator('#oggi [data-a="guida"]').click();          // «Continua» sta in «Oggi»
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  // si saltano gli altri, tranne l'ultimo che si fa: poi la fine
  for (let i = 0; i < 4; i++) await g.locator('[data-a="gd-salta"]').click();
  await expect(g.locator('.gd-nome')).toContainText('Push down');
  await g.locator('[data-a="gd-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await expect(g.locator('.gd-titolo')).toHaveText('Seduta completa.');
});

test('chi preferisce l\'elenco: «Inizia» non apre la guida', async ({ page }) => {
  await page.evaluate(() => { localStorage.setItem('gym_elenco', '1'); });
  await page.locator('#dayChips button[data-g="A"]').click();
  await page.locator('#prossimo [data-a="inizia"]').click();
  await expect(page.locator('#prossimo .nxt')).toHaveCount(0);
  await expect(page.locator('#guidaHost')).toHaveCount(0);
});

test('«Oggi» al posto della card: frase, ora d\'arrivo, righe capite da sola; «Inizia» apre la guida', async ({ page }) => {
  const o = page.locator('[data-testid="oggi"]');
  await expect(o.locator('.og-titolo')).toHaveText(/Oggi (tocca al|fai il) giorno A\./);
  await expect(o.locator('.og-sotto')).toHaveText(/Settimana \d di 6 · \d+ serie · se parti ora finisci verso le \d\d:\d\d/);
  await expect(page.locator('#prossimo .nxt')).toBeHidden();
  expect((await new AxeBuilder({ page }).include('[data-testid="oggi"]').analyze()).violations).toEqual([]);
  await o.locator('[data-a="inizia"]').click();
  await expect(page.locator('#guidaHost .guida')).toHaveAttribute('data-stato', 'serie');
  await page.locator('[data-a="gd-elenco"]').click();
  await expect(o.locator('.og-titolo')).toHaveText('Stai facendo il giorno A.');
  await o.locator('[data-a="guida"]').click();
  await expect(page.locator('#guidaHost .guida')).toBeVisible();
});
