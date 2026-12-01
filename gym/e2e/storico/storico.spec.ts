/* E2E dello Storico del proprietario (P10; INV-152…168, INV-171…173, bp-1 §6.2, bp-4 §10.4, C-30). Eseguiti da P12
   sulla build reale (progetti iphone e pixel). Orologio installato prima di goto, con lo scarto di Roma esplicito (il
   processo di Playwright può girare in UTC); dati solo sintetici; l'archivio è sempre intercettato (C-11). */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00+01:00';                  // Scheda 2, settimana 6
const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));

/** Quattro sedute chiuse della Scheda 2, una «dimenticata» del 13/11 e una bozza del 14/11. */
function fixture(): object {
  return statoV3([
    seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': x(4, 20, 6), 'chin-up': x(4, 0, 6) } }),
    seduta({ data: '2026-11-12', settimana: 5, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': x(4, -30, 7), 'lat-monobraccio': x(3, 30, 10) } }),
    seduta({ data: '2026-11-13', settimana: 5, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(20, 6), S(20, 6, false)] } }),
    seduta({ data: '2026-11-14', settimana: 5, giorno: 'B', scheda: 2, chiusa: false, esercizi: { 'dip-assistiti': [S(-30, 6, false)] } }),
    { ...seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': x(4, 22.5, 6) } }), note: 'Nota di prova <b>' },
    seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'stacchi-rumeni': x(4, 20, 6) } }),
  ]);
}

async function apri(page: Page, stato: object = fixture()): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaMirror(page, stato);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="history"]').click();
  await expect(page.locator('#view-history #sessList')).not.toBeEmpty();
}

const sedute = (page: Page) => page.locator('#sessList details.sess');

test.beforeEach(async ({ context }) => {
  await serviArchivio(context, { status: 404 });              // C-11: sempre, anche per il 404
});

test('colpo d\'occhio, tessere, gruppi e grafico (INV-152…163, 171…173)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'seduta');
  await expect(page.locator('#glance .eyebrow').first()).toHaveText('Ultima seduta · 19/11/26');
  await expect(page.locator('[data-testid="glance-pct"]')).toHaveText(/^(\d+|—)%$/);
  await expect(page.locator('#glance .ghero i')).toHaveText('A TARGET');
  await apriPaginaStorico(page, 'sedute');
  await expect(page.locator('#histTop .tiles .tile span')).toHaveText(['questa settimana', 'volume 7gg', 'totali']);
  await expect(page.locator('#histTop .tile').nth(2).locator('b')).toHaveText('4');
  await expect(page.locator('#histTop .bars .b')).toHaveCount(4);
  await apriPaginaStorico(page, 'muscoli');
  await expect(page.locator('#gruppiBox #mappaMuscoli svg.mappa')).toBeVisible();
  await expect(page.locator('#gruppiBox .gbar').first()).toContainText('Gambe');
  await expect(page.locator('#gruppiBox svg.radar')).toBeVisible();
  await apriPaginaStorico(page, 'progressi');
  await expect(page.locator('#chartEx')).toHaveValue('hack-squat');
  await expect(page.locator('#chartHint')).toHaveText('Carico migliore per sessione · +2.5 kg da 10/11/26');
  await page.locator('#chartEx').selectOption('dip-assistiti');
  await expect(page.locator('#chartBox')).toHaveText('Una sola sessione: al prossimo allenamento parte la curva 📈');
  await expect(page.locator('#chartHint')).toHaveText('');
});

test('sedute pigre: solo i <summary>, il corpo al primo tocco (INV-166, INV-169, §4.6)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  await expect(sedute(page)).toHaveCount(4);
  await expect(page.locator('#sessList details.sess[open]')).toHaveCount(0);
  await expect(page.locator('#sessList .scmeta')).toHaveCount(0);
  const seconda = sedute(page).nth(1);
  await expect(seconda.locator('summary')).toContainText('17/11/26');
  await seconda.locator('summary').click();
  await expect(seconda.locator('.scmeta')).toHaveCount(1);
  await expect(seconda.locator('.scnota')).toHaveText('Nota di AleNota di prova <b>');
  await expect(seconda.locator('[data-a="elimina-seduta"]')).toHaveText('Elimina sessione');
});

test('«Elimina sessione»: conferma, via dallo storico, toast, e dopo la ricarica resta via (INV-167)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  const prima = sedute(page).first();
  await prima.locator('summary').click();
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Elimino questa sessione dallo storico?');
    void d.accept();
  });
  await prima.locator('[data-a="elimina-seduta"]').click();
  await expect(page.locator('#toasts')).toContainText('Sessione eliminata');
  await expect(sedute(page)).toHaveCount(3);
  await expect.poll(async () => {
    const { stato } = await leggiIDB(page);
    return (stato as { sessioni: { id: string }[] }).sessioni.some((s) => s.id === '2026-11-19-B');
  }).toBe(false);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="history"]').click();
  await apriPaginaStorico(page, 'sedute');
  await expect(sedute(page)).toHaveCount(3);
  await expect(page.locator('#sessList')).not.toContainText('19/11/26');
});

test('«Da sistemare»: la dimenticata si chiude ora, la bozza si scarta (bp-1 §6.2)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  const card = page.locator('#daSistemare');
  await expect(card.locator('li')).toHaveCount(2);
  await card.locator('[data-a="chiudi-dimenticata"]').click();
  await expect(page.locator('#toasts')).toContainText('Seduta chiusa: ora è nello storico');
  await expect(sedute(page)).toHaveCount(5);
  await expect(card.locator('li')).toHaveCount(1);
  page.once('dialog', (d) => { void d.accept(); });
  await card.locator('[data-a="scarta-bozza"]').click();
  await expect(page.locator('#daSistemare li')).toHaveCount(0);
  // il commit in IDB è asincrono: si aspetta che arrivi
  await expect.poll(async () => {
    const { stato } = await leggiIDB(page);
    return (stato as { sessioni: { chiusa: boolean }[] }).sessioni.filter((s) => !s.chiusa).length;
  }).toBe(0);
});

test('briefing per coach AI: anteprima anonima e «📋 Copia» (bp-4 §10.4, C-34)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'seduta');
  await page.locator('[data-a="briefing"]').click();
  const foglio = page.locator('#sheetHost .sheet');
  await expect(foglio.locator('h3')).toHaveText('Briefing per coach AI');
  await expect(foglio.locator('.briefing-testo')).toHaveValue(/^# Briefing allenamento · IronHorse/);
  await foglio.locator('[data-a="briefing-copia"]').click();
  await expect(page.locator('#toasts')).toContainText('Briefing copiato');
  const appunti = (await registroPiattaforma(page)).appunti ?? '';
  expect(appunti).toContain('## Regole del trainer');
  expect(appunti).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  expect(appunti).not.toContain('Nota di prova');
});

test('C-30: guardare lo Storico non scrive nulla (tendine, mappa, landmark, grafico, briefing)', async ({ page }) => {
  await apri(page);
  const prima = await leggiIDB(page);
  await apriPaginaStorico(page, 'sedute');
  await sedute(page).nth(2).locator('summary').click();
  await apriPaginaStorico(page, 'muscoli');
  await page.locator('[data-a="mappa-finestra"][data-v="media4"]').click();
  await page.locator('#mappaMuscoli .mriga[data-m="dorsali"]').click();
  await page.locator('details.landmark summary').click();
  await apriPaginaStorico(page, 'progressi');
  await page.locator('#chartEx').selectOption('stacchi-rumeni');
  await apriPaginaStorico(page, 'seduta');
  await page.locator('[data-a="briefing"]').click();
  await page.keyboard.press('Escape');
  const dopo = await leggiIDB(page);
  expect((dopo.meta as { rev: number }).rev).toBe((prima.meta as { rev: number }).rev);
  expect(dopo.stato).toEqual(prima.stato);
});
