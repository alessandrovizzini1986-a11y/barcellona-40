/* Accessibilità (P12; bp-3 §12 punti 2 e 7, §14.2 punto 15; INV-237, INV-239; D-25): axe-core su ogni vista, col
   cassetto aperto, col foglio dei dischi e in vista trainer: zero violazioni «serious» o «critical»; tocchi di almeno
   44×44 px su ogni bottone, link, select, summary e [role=button] visibile (esclusi i link dentro un paragrafo); con
   «riduci movimento» niente coriandoli, medaglia né cavallo. serviArchivio sempre attivo; dati sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { apri, card, giorno, riga, spunta, tab } from './aiuti.ts';

const ORA = '2026-11-16T18:00:00+01:00';

// axe misura i colori calcolati: a metà di una View Transition o di un'animazione d'apertura il contrasto è quello di
// un fotogramma intermedio. Con «riduci movimento» non ci sono transizioni e si misura lo stato fermo.
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });
const dati = (): object => stato([
  seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 9)] } }),
  seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6)] } }),
]);

/** §4.6: i grafici dello Storico e del Report arrivano in un frame successivo, i corpi delle sedute del trainer a blocchi
 *  in idle. axe deve vedere la vista finita, non il primo disegno: si aspetta che nella vista visibile non resti nulla
 *  in sospeso (ogni .chartwrap ha il suo grafico, nessun <details> in attesa del corpo). */
const finita = (page: Page): Promise<unknown> => page.waitForFunction(() =>
  Array.from(document.querySelectorAll('.view.on .chartwrap')).every((el) => el.childElementCount > 0)
  && document.querySelector('.view.on details.sess[data-attesa]') === null);

/** Violazioni gravi di axe-core, una riga per regola con i primi elementi. */
async function gravi(page: Page, dove: string): Promise<string[]> {
  await finita(page);
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => dove + ' · ' + v.id + ' (' + String(v.impact) + '): ' + v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | '));
}

/** Bersagli visibili sotto i 44×44 px (bp-3 §3.6); i link dentro un testo sono esclusi (WCAG 2.5.8, eccezione inline). */
async function piccoli(page: Page, dove: string): Promise<string[]> {
  const sotto = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a[href], select, summary, [role="button"]'))) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || el.closest('[hidden], [aria-hidden="true"]')) continue;
      if (el.tagName === 'A' && el.closest('p, li')) continue;
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) {
        const nome = (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(/\s+/).join('.') : ''))
          + (el.dataset['a'] ? '[data-a=' + el.dataset['a'] + ']' : '');
        out.push(nome + ' ' + String(Math.round(r.width)) + '×' + String(Math.round(r.height)));
      }
    }
    return out;
  });
  return [...new Set(sotto)].map((x) => dove + ' · ' + x);
}

test('bp-3 §12: ogni vista, cassetto, dischi: niente violazioni gravi di axe e tocchi da almeno 44 px', async ({ page }) => {
  await apri(page, { ora: ORA, idb: { stato: dati() } });
  const problemi: string[] = [];
  await giorno(page, 'A');
  problemi.push(...await gravi(page, 'Allenamento'), ...await piccoli(page, 'Allenamento'));
  for (const [v, nome] of [['plan', 'Scheda'], ['history', 'Storico'], ['report', 'Report']] as const) {
    await tab(page, v);
    problemi.push(...await gravi(page, nome), ...await piccoli(page, nome));
  }
  await tab(page, 'workout');
  await riga(page, 'hack-squat', 0).locator('[data-a="num"][data-f="kg"]').click();
  await expect(page.locator('#cassetto.aperto')).toBeVisible();
  problemi.push(...await gravi(page, 'Cassetto'), ...await piccoli(page, 'Cassetto'));
  await page.locator('#cassetto [data-tasto="dischi"]').click();
  await expect(page.locator('#sheetHost .sheet')).toBeVisible();
  problemi.push(...await gravi(page, 'Dischi'), ...await piccoli(page, 'Dischi'));
  expect(problemi).toEqual([]);
});

// bp-3 §6.1: il carico degli assistiti col prefisso «A» e lo spazio, «A 35» (dip del giorno B della Scheda 2), e la riga
// a tempo (la Scheda 2 non ne ha: il giorno A della Scheda 1, settimana 2, ha pull up assistiti e plank), con le card
// aperte e le righe visibili.
for (const c of [
  { nome: 'Scheda 2 · giorno B', ora: ORA, giorno: 'B', stato: dati(), assistiti: ['dip-assistiti'], aTempo: [] },
  { nome: 'Scheda 1 · giorno A', ora: '2026-09-07T18:00:00+02:00', giorno: 'A', stato: stato([]), assistiti: ['pull-up-ass'], aTempo: ['plank'] },
] as const) {
  test(`bp-3 §12, §6.1: ${c.nome}, esercizi assistiti e a tempo a card aperta: niente violazioni gravi, tocchi da 44 px`, async ({ page }) => {
    await apri(page, { ora: c.ora, idb: { stato: c.stato } });
    await giorno(page, c.giorno);
    for (const ex of [...c.assistiti, ...c.aTempo]) {
      const k = card(page, ex);
      if (await k.evaluate((el) => el.classList.contains('chiuso'))) await k.locator('.head .grow').click();
      await expect(riga(page, ex, 0)).toBeVisible();
    }
    for (const ex of c.assistiti) await expect(riga(page, ex, 0).locator('[data-a="num"][data-f="kg"]')).toHaveText(/^A \d/);
    for (const ex of c.aTempo) await expect(riga(page, ex, 0).locator('[data-a="num"][data-f="reps"]')).toBeVisible();
    expect([...await gravi(page, c.nome), ...await piccoli(page, c.nome)]).toEqual([]);
  });
}

test('bp-3 §12: Focus Bar in recupero e modalità trainer: niente violazioni gravi, tocchi da 44 px', async ({ page }) => {
  await apri(page, { ora: ORA, idb: { stato: dati() } });
  await giorno(page, 'A');
  await spunta(page, 'hack-squat', 0);
  await expect(page.locator('#focus-bar .fb--recupero')).toBeVisible();
  const problemi = [...await gravi(page, 'Focus Bar'), ...await piccoli(page, 'Focus Bar')];
  await card(page, 'hack-squat').locator('[data-a="focus"]').click();
  await expect(page.locator('#focusHost .focus')).toBeVisible();
  problemi.push(...await gravi(page, 'Modalità trainer'), ...await piccoli(page, 'Modalità trainer'));
  expect(problemi).toEqual([]);
});

test('D-T9: Spotlight Tour aperto (atleta), passi 1, 3 e 8: niente violazioni gravi di axe, tocchi da 44 px', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  const problemi: string[] = [];
  for (let n = 1; n <= 8; n++) {
    await expect.poll(async () => {
      const t = await page.evaluate(() => (document.querySelector('#tutHost .tut.pronto') ? document.querySelector('#tutHost .tut-n')?.textContent ?? '' : ''));
      if (t !== String(n) + ' / 8') await page.clock.runFor(100);
      return t;
    }, { timeout: 10_000 }).toBe(String(n) + ' / 8');
    if (n === 1 || n === 3 || n === 8) problemi.push(...await gravi(page, 'Tour · passo ' + String(n)), ...await piccoli(page, 'Tour · passo ' + String(n)));
    if (n < 8) await page.locator('#tutHost [data-a="tut-avanti"]').click();
  }
  expect(problemi).toEqual([]);
});

test('bp-3 §12, §11: vista trainer senza violazioni gravi', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-15T19:00:00.000Z', luoghi: [],
    sessioni: (dati() as { sessioni: object[] }).sessioni }));
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tourTrainer);   // tour già visto: niente velo
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.novitaTrainer);
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(page.locator('#sessList details.sess')).toHaveCount(2);
  const problemi = [...await gravi(page, 'Trainer · Storico'), ...await piccoli(page, 'Trainer · Storico')];
  await page.locator('nav.tabs button[data-v="report"]').click();
  await expect(page.locator('#view-report')).toHaveClass(/\bon\b/);
  problemi.push(...await gravi(page, 'Trainer · Report'));
  expect(problemi).toEqual([]);
});

test('D-T9: Spotlight Tour aperto (trainer), passi 1, 4 (novità) e 6: niente violazioni gravi di axe, tocchi da 44 px', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-15T19:00:00.000Z', luoghi: [],
    sessioni: (dati() as { sessioni: object[] }).sessioni }));
  await page.clock.install({ time: new Date(ORA) });
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(1400);
  const problemi: string[] = [];
  for (let n = 1; n <= 6; n++) {
    await expect.poll(async () => {
      const t = await page.evaluate(() => (document.querySelector('#tutHost .tut.pronto') ? document.querySelector('#tutHost .tut-n')?.textContent ?? '' : ''));
      if (t !== String(n) + ' / 6') await page.clock.runFor(100);
      return t;
    }, { timeout: 10_000 }).toBe(String(n) + ' / 6');
    if (n === 1 || n === 4 || n === 6) problemi.push(...await gravi(page, 'Tour trainer · passo ' + String(n)), ...await piccoli(page, 'Tour trainer · passo ' + String(n)));
    if (n < 6) await page.locator('#tutHost [data-a="tut-avanti"]').click();
  }
  expect(problemi).toEqual([]);
});

test('INV-237: con «riduci movimento» una spunta da record non mostra coriandoli, medaglia né cavallo', async ({ page }) => {
  await apri(page, { ora: ORA, idb: { stato: dati() } });
  await giorno(page, 'A');
  await riga(page, 'hack-squat', 0).locator('[data-a="num"][data-f="kg"]').click();
  for (const t of ['2', '5']) await page.locator(`#cassetto [data-tasto="${t}"]`).click();
  await page.locator('#cassetto [data-a="conferma"]').click();
  await expect(riga(page, 'hack-squat', 0)).toHaveClass(/fatta/);
  await expect(page.locator('#party')).toHaveCount(0);
  await expect(page.locator('.medal')).toHaveCount(0);
  await expect(page.locator('#cavallata')).toHaveCount(0);
});
