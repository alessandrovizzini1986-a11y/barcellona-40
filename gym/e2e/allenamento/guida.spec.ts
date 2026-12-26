/* E2E di «una serie alla volta» (IronHorse 3, 22/12): «Inizia» apre la guida; «Fatta» segna la serie e parte il recupero
   con l'anello; «Sono pronto» lo chiude; il numero apre il tastierino; «Salta» passa all'esercizio dopo; «Elenco» torna
   alla lista con «Continua»; a fine seduta «Chiudi e salva». Scheda 3, giorno A, dati sintetici.
   Nella guida c'è anche ciò che prima si faceva solo dall'elenco: il riscaldamento (un passo alla volta, saltabile),
   l'avvicinamento dove la rampa è consigliata, «Quante ne avevi ancora?» nel recupero di fine esercizio, la nota della
   seduta e lo stretching alla fine. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apri, apriCard, card, serieIDB, tocchiAlmeno44 } from '../strumenti/sala.ts';
import { sedute } from './aiuti.ts';

const ORA = '2026-12-28T18:00:00+01:00', LP = 'vertical-leg-press';

test.beforeEach(async ({ page }) => {
  await apri(page, ORA);
  await page.evaluate(() => { localStorage.removeItem('gym_elenco'); });       // la guida è la scelta di partenza
  await page.locator('#dayChips button[data-g="A"]').click();
});

/** «Inizia» apre la guida, che comincia dal riscaldamento. Prima si lascia ferma la pagina: il tocco sul giorno l'ha fatta
 *  scorrere, e mentre si torna su la testata si rialza e arriva il carattere dei titoli; un tocco dato lì può cadere a vuoto. */
async function inizia(page: Page): Promise<Locator> {
  await expect(page.locator('#oggi [data-a="inizia"]')).toBeVisible();
  await page.evaluate(async () => { window.scrollTo(0, 0); await document.fonts.ready; });
  await expect(page.locator('body')).not.toHaveClass(/\bscrolled\b/);
  await page.locator('#oggi [data-a="inizia"]').click();
  const g = page.locator('#guidaHost .guida');
  await expect(g).toHaveAttribute('data-stato', 'riscaldamento');
  return g;
}

/** …e oltre il riscaldamento e l'avvicinamento, sulla prima serie. */
async function allaPrimaSerie(page: Page): Promise<Locator> {
  const g = await inizia(page);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await g.locator('[data-a="gd-rampa-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  return g;
}

/** Salta l'esercizio sullo schermo (prima il suo avvicinamento, se lo propone). */
async function salta(g: Locator): Promise<void> {
  if (await g.getAttribute('data-stato') === 'rampa') await g.locator('[data-a="gd-rampa-salta"]').click();
  await g.locator('[data-a="gd-salta"]').click();
}

/** Bersagli da 44 px e nessuna violazione di axe dentro `dove`. */
async function accessibile(page: Page, dove: string): Promise<void> {
  await tocchiAlmeno44(page.locator(dove));
  const v = (await new AxeBuilder({ page }).include(dove).analyze()).violations;
  expect(v.map((x) => x.id + ' ' + x.nodes.map((n) => n.target.join(' ') + ' ' + (n.failureSummary ?? '').slice(0, 160)).join(' | '))).toEqual([]);
}

/** «arrivo previsto 19:07» in minuti dalla mezzanotte. */
async function arrivo(g: Locator): Promise<number> {
  const [h = 0, m = 0] = (await g.locator('[data-z="gd-arrivo"]').innerText()).replace(/^\D+/, '').split(':').map(Number);
  return h * 60 + m;
}

test('Inizia → serie → recupero → serie dopo; il carico si corregge dal tastierino', async ({ page }) => {
  const g = await allaPrimaSerie(page);
  await expect(g.locator('.gd-nome')).toHaveText('Vertical leg press');
  await expect(g.locator('.gd-quale')).toHaveText('serie 1 di 5');
  await expect(g.locator('.gd-alta span')).toHaveText(/arrivo previsto \d\d:\d\d/);
  await accessibile(page, '#guidaHost');
  const kg = (await g.locator('[data-a="gd-kg"]').innerText()).replace(/\D+$/, '');

  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  expect(await serieIDB(page, LP, 0)).toMatchObject({ kg: Number(kg), fatta: true });
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('2:00');
  await expect(g.locator('.gd-rir')).toHaveCount(0);                             // la domanda arriva solo a esercizio finito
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
  const g = await allaPrimaSerie(page);
  await salta(g);
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  await expect(g.locator('[data-a="gd-blocco"]')).toHaveText(/Avvia AMRAP \d+′/);     // il cronometro di sempre, da qui
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#guidaHost')).toHaveCount(0);
  await expect(card(page, LP)).toHaveClass(/saltato/);
  await page.locator('#oggi [data-a="guida"]').click();          // «Continua» sta in «Oggi»
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  // si saltano gli altri, tranne l'ultimo che si fa: poi la fine
  for (let i = 0; i < 4; i++) await salta(g);
  await expect(g.locator('.gd-nome')).toContainText('Push down');
  await salta(g);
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
  await expect(page.locator('#guidaHost .guida')).toHaveAttribute('data-stato', 'riscaldamento');
  await page.locator('[data-a="gd-elenco"]').click();
  await expect(o.locator('.og-titolo')).toHaveText('Stai facendo il giorno A.');
  await o.locator('[data-a="guida"]').click();
  await expect(page.locator('#guidaHost .guida')).toBeVisible();
});

test('una sola ora d\'arrivo: quella di «Oggi» e del percorso è la stessa che la guida mostra un attimo dopo, riscaldamento compreso', async ({ page }) => {
  const ora = await page.locator('[data-z="oggi-ora"]').innerText();
  expect(ora).toMatch(/^\d\d:\d\d$/);
  await expect(page.locator('[data-testid="percorso-arrivo"]')).toHaveText('🏁 ' + ora);
  const g = await inizia(page);
  await expect(g.locator('[data-z="gd-arrivo"]')).toHaveText('arrivo previsto ' + ora);
  const conRiscaldamento = await arrivo(g);
  await g.locator('[data-a="gd-warm-salta"]').click();             // saltato: la guida lo toglie, e «Oggi» e il percorso con lei
  expect(Math.abs(conRiscaldamento - await arrivo(g) - 15)).toBeLessThanOrEqual(1);
  const senza = (await g.locator('[data-z="gd-arrivo"]').innerText()).replace('arrivo previsto ', '');
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('[data-z="oggi-ora"]')).toHaveText(senza);
  await expect(page.locator('[data-testid="percorso-arrivo"]')).toHaveText('🏁 ' + senza);
});

test('un timer di riscaldamento avviato dall\'elenco: nella guida «Fatto» lo ferma e segna il passo, che non viene riproposto', async ({ page }) => {
  await page.locator('#warmup [data-a="warmgo"][data-i="0"]').click();
  await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('8:00');
  expect(await sedute(page)).toEqual([]);                           // dall'elenco il timer non segna nulla
  const g = await inizia(page);
  await expect(g.locator('[data-z="gd-conto"]')).toBeVisible();
  await expect(g.locator('.gd-poi')).toHaveText('Aerobico');
  await g.locator('[data-a="gd-pronto"]').click();                // «Fatto»
  await expect(g.locator('.gd-eyebrow')).toHaveText('Riscaldamento · 2 di 2');
  await expect(g.locator('.gd-nome')).toHaveText('Mobilità');
  expect((await sedute(page))[0]?.['warm']).toEqual({ w0: true });
});

test('lo stesso per lo stretching avviato dall\'elenco: «Fatto» nella guida lo ferma e lo segna', async ({ page }) => {
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();
  await g.locator('[data-a="gd-pronto"]').click();
  for (let i = 0; i < 6; i++) await salta(g);
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await g.locator('[data-a="gd-elenco"]').click();
  await page.locator('#stretch [data-a="stretchgo"]').click();
  expect((await sedute(page))[0]?.['warm']).toBeUndefined();
  await page.locator('#oggi [data-a="guida"]').click();
  await expect(g).toHaveAttribute('data-stato', 'stretching');
  await g.locator('[data-a="gd-pronto"]').click();                // «Fatto»
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await expect(g.locator('[data-a="gd-stretch"]')).toHaveText('✓ Stretching fatto');
  expect((await sedute(page))[0]?.['warm']).toEqual({ stretch: true });
});

test('riscaldamento: un passo alla volta col suo timer; a tempo scaduto tocca al passo dopo; «Già fatto» lo segna', async ({ page }) => {
  const g = await inizia(page);
  await expect(g.locator('.gd-eyebrow')).toHaveText('Riscaldamento · 1 di 2');
  await expect(g.locator('.gd-nome')).toHaveText('Aerobico');
  await expect(g.locator('.gd-grande')).toHaveText(/^8\s*min$/);
  await expect(g.locator('.gd-dice')).toContainText('tappeto o cyclette');
  await accessibile(page, '#guidaHost');

  await g.locator('[data-a="gd-warm-via"]').click();             // «Avvia 8′»: il passo si segna e parte il suo timer
  await expect(g).toHaveAttribute('data-stato', 'riscaldamento');
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('8:00');
  await expect(g.locator('.gd-poi')).toHaveText('Aerobico');
  expect((await sedute(page))[0]?.['warm']).toEqual({ w0: true });
  await expect(page.locator('#focus-bar')).toBeHidden();
  await accessibile(page, '#guidaHost');
  await page.clock.runFor(8 * 60_000 + 500);
  await expect(g.locator('.gd-eyebrow')).toHaveText('Riscaldamento · 2 di 2');
  await expect(g.locator('.gd-nome')).toHaveText('Mobilità');
  await expect(g.locator('[data-a="gd-warm-via"]')).toHaveText('Avvia 7′');
  // la voce dice ciò che viene dopo davvero, non la prima serie
  expect((await registroPiattaforma(page)).parlato.at(-1)).toBe('Vai! Mobilità, 7 minuti');

  await g.locator('[data-a="gd-warm"]').click();                  // «Già fatto»
  await expect(g).toHaveAttribute('data-stato', 'rampa');
  expect((await sedute(page))[0]?.['warm']).toEqual({ w0: true, w1: true });
  await g.locator('[data-a="gd-elenco"]').click();               // è il riscaldamento dell'elenco: lì risulta fatto
  await expect(page.locator('#warmup .warm.done')).toContainText('✓ Riscaldamento fatto');
});

test('«Salta il riscaldamento»: si passa oltre senza segnare nulla, l\'arrivo si accorcia, e non si ripropone', async ({ page }) => {
  const g = await inizia(page);
  const col = await arrivo(g);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'rampa');
  expect(Math.abs(col - await arrivo(g) - 15)).toBeLessThanOrEqual(1);       // 8′ + 7′ di riscaldamento in meno
  expect((await sedute(page))[0]?.['warm']).toBeUndefined();
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#warmup .hd .tot')).toHaveText('0/2 · 15 min');
  await page.locator('#oggi [data-a="guida"]').click();
  await expect(g).toHaveAttribute('data-stato', 'rampa');
});

test('avvicinamento: i passi della rampa uno alla volta, col recupero fra l\'uno e l\'altro; «Salta» porta alla serie', async ({ page }) => {
  const g = await inizia(page);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'rampa');
  await expect(g.locator('.gd-eyebrow')).toHaveText('Avvicinamento · 1 di 3');
  await expect(g.locator('.gd-nome')).toHaveText('Vertical leg press');
  await expect(g.locator('.gd-quale')).toHaveText('prima di 150 kg × 6');
  await expect(g.locator('.gd-grande')).toHaveText(/^75\s*kg$/);
  await expect(g.locator('.gd-per')).toHaveText('× 6 ripetizioni');
  await expect(g.locator('.gd-prima')).toHaveText('non conta nel volume né nei record');
  await accessibile(page, '#guidaHost');

  await g.locator('[data-a="gd-rampa"]').click();                 // «Fatta»: il passo, non una serie
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('1:00');
  await expect(g.locator('.gd-poi')).toHaveText('Poi 105 kg × 4, avvicinamento 2 di 3');
  const [s] = await sedute(page);
  expect(s?.['rampa']).toEqual({ [LP]: [{ kg: 75, rip: 6, fatta: true }, { kg: 105, rip: 4, fatta: false }, { kg: 127.5, rip: 2, fatta: false }] });
  expect(s?.esercizi[LP]?.some((x) => x.fatta) ?? false).toBe(false);
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g.locator('.gd-eyebrow')).toHaveText('Avvicinamento · 2 di 3');
  await expect(g.locator('.gd-grande')).toHaveText(/^105\s*kg$/);

  await g.locator('[data-a="gd-rampa-salta"]').click();          // il resto si salta: la prima serie vera
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-quale')).toHaveText('serie 1 di 5');
  await g.locator('[data-a="gd-elenco"]').click();               // la stessa scelta dell'elenco: lì la rampa è chiusa
  await expect(page.locator('[data-testid="rampa-' + LP + '"]')).toHaveClass(/chiusa/);
});

test('avvicinamento: «Salta questo esercizio» c\'è anche qui, e porta all\'esercizio dopo con un tocco solo', async ({ page }) => {
  const g = await inizia(page);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'rampa');
  await expect(g.locator('.gd-lieve')).toHaveText(['Salta l\'avvicinamento', 'Salta questo esercizio']);
  await accessibile(page, '#guidaHost');
  await g.locator('[data-a="gd-salta"]').click();
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(card(page, LP)).toHaveClass(/saltato/);
});

test('«Quante ne avevi ancora?» nel recupero di fine esercizio: le risposte dell\'elenco, e non blocca', async ({ page }) => {
  const g = await allaPrimaSerie(page);
  for (let i = 0; i < 4; i++) {
    await g.locator('[data-a="gd-fatta"]').click();
    await g.locator('[data-a="gd-pronto"]').click();
  }
  await expect(g.locator('.gd-quale')).toHaveText('serie 5 di 5');
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  const rir = g.locator('.gd-rir');
  await expect(rir.locator('p')).toHaveText('Quante ne avevi ancora?nell\'ultima serie · 0 = cedimento');
  await expect(rir.locator('[data-a="gd-rir"]')).toHaveText(['0', '1', '2', '3+']);
  await accessibile(page, '#guidaHost');

  await rir.locator('[data-v="2"]').click();
  await expect(rir.locator('[data-v="2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(rir.locator('[aria-pressed="true"]')).toHaveCount(1);
  expect((await sedute(page))[0]?.['rir']).toEqual({ [LP]: 2 });
  await expect(g).toHaveAttribute('data-stato', 'recupero');                  // rispondere non chiude il recupero
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  await expect(g.locator('.gd-rir')).toHaveCount(0);

  await g.locator('[data-a="gd-elenco"]').click();               // è la risposta dell'elenco
  await apriCard(page, LP);
  await expect(card(page, LP).locator('.rirrow [data-a="rir"].on')).toHaveText('2');
});

test('«Nota»: il foglio della nota della seduta, scritta e ritrovata, anche nell\'elenco', async ({ page }) => {
  const g = await inizia(page);
  await g.locator('[data-a="gd-nota"]').click();
  const foglio = page.locator('#sheetHost .sheet.gd-foglio'), area = foglio.locator('textarea');
  await expect(foglio.locator('h3')).toHaveText('Nota della seduta');
  await expect(area).toBeFocused();
  await accessibile(page, '#sheetHost');
  await area.fill('Ginocchio a posto');
  await page.clock.runFor(600);
  await expect.poll(async () => (await sedute(page))[0]?.['note']).toBe('Ginocchio a posto');
  await foglio.locator('[data-close]').click();
  await expect(foglio).toHaveCount(0);

  await g.locator('[data-a="gd-nota"]').click();                  // riaperto: la nota è lì
  await expect(area).toHaveValue('Ginocchio a posto');
  await page.keyboard.press('Escape');
  await expect(foglio).toHaveCount(0);
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#noteSeduta')).toHaveValue('Ginocchio a posto');
});

test('alla fine: lo stretching proposto (timer o «Fatto»), la nota si vede e si cambia, poi «Chiudi e salva»', async ({ page }) => {
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();                 // una serie, poi il resto si salta: la fine
  await g.locator('[data-a="gd-pronto"]').click();
  for (let i = 0; i < 6; i++) await salta(g);
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await expect(g.locator('.gd-dopo p')).toContainText('Stretching · 10′');
  await expect(g.locator('.gd-notina')).toHaveText('Aggiungi una nota');
  await accessibile(page, '#guidaHost');

  await g.locator('[data-a="gd-stretch-via"]').click();          // «Avvia 10′»: si segna e parte il suo timer
  await expect(g).toHaveAttribute('data-stato', 'stretching');
  await expect(g.locator('.gd-eyebrow')).toHaveText('Stretching');
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('10:00');
  expect((await sedute(page))[0]?.['warm']).toEqual({ stretch: true });
  await accessibile(page, '#guidaHost');
  await g.locator('[data-a="gd-pronto"]').click();               // «Fatto» ferma il timer
  await expect(g).toHaveAttribute('data-stato', 'fine');
  const fatto = g.locator('[data-a="gd-stretch"]');
  await expect(fatto).toHaveText('✓ Stretching fatto');
  await expect(fatto).toHaveAttribute('aria-pressed', 'true');
  await fatto.click();                                           // ripensamento: torna la proposta, e «Fatto» lo segna
  await expect(g.locator('[data-a="gd-stretch-via"]')).toHaveText('Avvia 10′');
  await fatto.click();
  await expect(fatto).toHaveAttribute('aria-pressed', 'true');

  await g.locator('.gd-notina').click();
  await page.locator('#sheetHost textarea').fill('Tutto bene, spalla un po\' rigida');
  await page.locator('#sheetHost [data-close]').click();
  await expect(g.locator('.gd-notina')).toHaveText('NotaTutto bene, spalla un po\' rigida');
  await accessibile(page, '#guidaHost');

  await g.locator('[data-a="gd-chiudi"]').click();
  await expect(page.locator('#guidaHost')).toHaveCount(0);
  await page.clock.runFor(600);
  await expect.poll(async () => (await sedute(page))[0]).toMatchObject({ chiusa: true, note: 'Tutto bene, spalla un po\' rigida', warm: { stretch: true } });
});
