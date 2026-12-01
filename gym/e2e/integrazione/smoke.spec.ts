/* Smoke (P12; C-21, §7.4): l'unico spec che gira anche su WebKit (progetto `webkit`, solo in CI), e su iphone e pixel.
   Copre il motore (IndexedDB, crypto, CSS), non iOS: avvio con dati seminati, spunta → IndexedDB, ricarica e ripresa,
   export cifrato decifrato in Node e reimportato in un telefono vuoto, vista trainer da trainer.html#k=.
   Niente aiuti che dipendono da Chromium. serviArchivio sempre attivo (C-11); dati solo sintetici. */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { BustaCifrataV1 } from '../../src/types.ts';
import { CHIAVE_PROVA, apriBusta, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { leggiIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { scaricato } from '../aiuti/scaricato.ts';
import { apri, giorno, riga, spunta, tab, toast } from './aiuti.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-16T18:00:00+01:00';
const CHIUSE = [
  seduta({ id: '2026-11-10-s1', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
  seduta({ id: '2026-11-12-s2', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
];

type StatoIDB = { sessioni: { id: string; chiusa: boolean; esercizi: Record<string, { fatta: boolean }[]> }[] } | null;
const statoIDB = async (page: Page): Promise<StatoIDB> => (await leggiIDB(page)).stato as StatoIDB;

test('smoke: avvio, spunta in IndexedDB, ricarica e ripresa', async ({ page }) => {
  await apri(page, { ora: ORA, idb: { stato: stato(CHIUSE) } });
  await giorno(page, 'A');
  await spunta(page, 'hack-squat', 0);
  await expect(riga(page, 'hack-squat', 0)).toHaveClass(/fatta/);
  await expect.poll(async () => (await statoIDB(page))?.sessioni.find((x) => !x.chiusa)?.esercizi['hack-squat']?.[0]?.fatta).toBe(true);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(toast(page, 'Riprendo l\'allenamento: 1 serie già salvate ✔')).toBeVisible();
  await expect(riga(page, 'hack-squat', 0)).toHaveClass(/fatta/);
  await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'A');
});

test('smoke: export cifrato (busta «backup» che Node decifra) e import in un telefono vuoto', async ({ page, browser }) => {
  page.on('dialog', (d) => { void d.accept(); });
  await apri(page, { ora: ORA, idb: { stato: stato(CHIUSE) } });
  await tab(page, 'history');
  await apriPaginaStorico(page, 'dati');
  await page.locator('#btnExport').click();
  await page.locator('#sheetHost [data-a="backup-cifrato"]').click();
  const pass = await page.locator('#sheetHost [data-campo="generata"]').inputValue();
  await page.locator('#sheetHost [data-campo="salvata"]').check();
  const f = await scaricato(page, async () => {
    await page.locator('#sheetHost [data-a="pass-ok"]').click();
    const consegna = page.locator('#sheetHost [data-a="consegna"]');
    await expect(page.locator('#sheetHost .sheet')).toContainText('.cifrato.json');
    if (await consegna.isVisible()) await consegna.click();
  });
  const busta = JSON.parse(f.testo) as BustaCifrataV1;
  expect(busta).toMatchObject({ formato: 'ironhorse-cifrato', contenuto: 'backup' });
  const b = JSON.parse(apriBusta(busta, pass)) as { sessioni: { id: string }[] };
  expect(b.sessioni.map((x) => x.id)).toEqual(CHIUSE.map((x) => x.id));

  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  p2.on('dialog', (d) => { void d.accept(); });
  await apri(p2, { ora: ORA });
  await tab(p2, 'history');
  const file = join(tmpdir(), 'ih-smoke-' + String(Date.now()) + '-' + f.nome);
  writeFileSync(file, f.testo);
  await p2.locator('#fileImport').setInputFiles(file);
  await p2.locator('#sheetHost [data-campo="pass"]').fill(pass);
  await p2.locator('#sheetHost [data-a="pass-ok"]').click();
  await p2.locator('#sheetHost [data-a="piano-conferma"]').click();
  await expect(toast(p2, 'Backup importato ✔')).toBeVisible();
  await expect.poll(async () => (await statoIDB(p2))?.sessioni.map((x) => x.id)).toEqual(CHIUSE.map((x) => x.id));
  await expect(p2.locator('#sessList details.sess')).toHaveCount(2);
  await ctx.close();
});

test('smoke: vista trainer da trainer.html#k=, sola lettura', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-15T19:00:00.000Z', sessioni: CHIUSE, luoghi: [] }));
  await page.clock.install({ time: new Date(ORA) });
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer#k=/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await expect(page.locator('body')).toHaveClass(/trainer/);
  await expect(page.locator('[data-testid="banner-trainer"]')).toContainText('Storico di Alessandro');
  await expect(page.locator('#sessList details.sess')).toHaveCount(2);
  // INV-187 (r.462–463, r.3488–3490): via le tab Allenamento e Scheda, le loro viste e tutto ciò che è .noshare, tranne
  // il «?» che apre il tour del trainer (D-T5)
  await expect(page).toHaveTitle('IronHorse · vista trainer');
  for (const v of ['workout', 'plan']) {
    await expect(page.locator(`nav.tabs button[data-v="${v}"]`)).toBeHidden();
    await expect(page.locator('#view-' + v)).toBeHidden();
  }
  for (const v of ['history', 'report']) await expect(page.locator(`nav.tabs button[data-v="${v}"]`)).toBeVisible();
  await expect(page.locator('#btnHelp')).toBeVisible();
  for (const el of await page.locator('.noshare:not(#btnHelp)').all()) await expect(el).toBeHidden();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  // D-T3: le uniche scritture locali della vista trainer sono le due chiavi del tour = '1', e solo alla sua chiusura
  await expect(page.locator('#tutHost .tut.pronto')).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#tutHost .tut')).toHaveCount(0);
  expect(await page.evaluate(() => Object.entries(localStorage).sort((a, b) => a[0].localeCompare(b[0]))))
    .toEqual([['tour_trainer_novita_hub_done', '1'], ['tour_trainer_v2_done', '1']]);
});
