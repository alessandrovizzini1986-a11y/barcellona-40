/* E2E della tab «Scheda» (P11; INV-146…151, C-03, C-12, C-17, C-30). Eseguiti da P12 sulla build reale (progetti
   iphone e pixel). Orologio installato prima di goto, prima, durante e dopo la scheda; dati solo sintetici; l'archivio
   è sempre intercettato (C-11). PRIMA e DURANTE cadono in S1/S2, che non cambiano più; il caso «dopo» è il giorno dopo
   la fine dell'ultima scheda del catalogo (ultima-scheda.ts), così regge una Scheda 3 aggiunta come solo dati (C-12). */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { Meta, Stato } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaMirror } from '../aiuti/dati.ts';
import { S, scenarioA, seduta, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';
import { DOPO_ULTIMA, ULTIMA } from './ultima-scheda.ts';

// ore con lo scarto di Roma: il processo di Playwright può girare in UTC, il browser è in Europe/Rome
const PRIMA = '2026-08-20T18:00:00+02:00';     // prima della Scheda 1
const DURANTE = '2026-11-03T18:00:00+01:00';   // Scheda 2, settimana 4

async function apri(page: Page, ora: string, stato?: object): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ora) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  if (stato) await seminaMirror(page, stato);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="plan"]').click();
  await expect(page.locator('#view-plan #planHead .wkbar')).toBeVisible();
}

const testata = (page: Page) => page.locator('#planHead');
const tacche = (page: Page, cls: string) => page.locator('#planHead .wkbar > div' + cls);

test.beforeEach(async ({ context }) => {
  await serviArchivio(context, { status: 404 });              // C-11: sempre, anche per il 404
});

test.describe('testata con l\'orologio prima, durante e dopo (INV-146)', () => {
  test('prima: Scheda 1, settimana 1, «La scheda parte il …», niente archivio', async ({ page }) => {
    await apri(page, PRIMA);
    await expect(testata(page).locator('.eyebrow').first()).toHaveText('Scheda 1 · 2 sedute a settimana');
    await expect(testata(page)).toContainText('Dal 31/08/26 al 11/10/26 · 6 settimane');
    await expect(testata(page)).toContainText('La scheda parte il 31/08/26: per ora vedi la settimana 1.');
    await expect(tacche(page, '')).toHaveCount(6);
    await expect(tacche(page, '.now')).toHaveCount(1);
    await expect(tacche(page, '.done')).toHaveCount(0);
    await expect(page.locator('#planList details.arch')).toHaveCount(0);
  });

  test('durante: «Settimana 4 di 6», tre tacche fatte, consigli del trainer', async ({ page }) => {
    await apri(page, DURANTE);
    await expect(testata(page)).toContainText('Settimana 4 di 6 — i target qui sotto sono già precompilati nell\'allenamento.');
    await expect(tacche(page, '.done')).toHaveCount(3);
    await expect(tacche(page, ':nth-child(4).now')).toHaveCount(1);
    await expect(testata(page).locator('.consigli .eyebrow')).toHaveText('🧑‍🏫 Consigli del trainer');
    await expect(testata(page).locator('.consigli li').first()).toBeVisible();
  });

  test('dopo l\'ultima scheda: «Periodo concluso: resta visibile la settimana N…»', async ({ page }) => {
    const n = ULTIMA.settimane;
    await apri(page, DOPO_ULTIMA);
    await expect(testata(page).locator('.eyebrow').first()).toHaveText(ULTIMA.nome + ' · ' + String(ULTIMA.sedute) + ' sedute a settimana');
    await expect(testata(page)).toContainText('Periodo concluso: resta visibile la settimana ' + String(n) + '. Consegna il report al trainer.');
    await expect(tacche(page, '.done')).toHaveCount(n - 1);
    await expect(page.locator('#planList .pnow span').first()).toHaveText('Settimana ' + String(n));
  });
});

test.describe('giorni, esercizi, archivio (INV-147…150)', () => {
  test('una card per giorno, superset «5a»/«5b», tabella di tutte le settimane', async ({ page }) => {
    await apri(page, DURANTE);
    const giorni = page.locator('#planList > div.card');        // non la tendina della Scheda 1 (details.card.arch)
    await expect(giorni).toHaveCount(2);
    await expect(giorni.first().locator('.pill')).toHaveText('Giorno A');
    await expect(giorni.first()).toContainText('8 esercizi');
    const ss = giorni.first().locator('.ssgrp').first();
    await expect(ss.locator('.sshead')).toContainText('⇄ Superset · 3 giri');
    await expect(ss.locator('.pexh i')).toHaveText(['5a', '5b']);
    const hack = giorni.first().locator('.pex').first();
    await expect(hack.locator('.pnow')).toContainText('Settimana 4');
    await hack.locator('.pall summary').click();
    await expect(hack.locator('.pall tr.now th')).toHaveText('S4');
    await expect(hack.locator('.pall tr').nth(4)).toContainText('dipende dal max della settimana prima');
  });

  test('archivio pigro: la Scheda 1 si disegna al primo tocco, con le sedute chiuse con serie', async ({ page }) => {
    const sedute = [
      seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } }),
      seduta({ data: '2026-09-03', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'leg-curl': [S(20, 10)] } }),
    ];
    await apri(page, DURANTE, statoV3(sedute));
    const arch = page.locator('#planList details.arch');
    await expect(arch).toHaveCount(1);
    await expect(arch.locator('> summary')).toContainText('📦 Archivio · Scheda 1');
    await expect(arch.locator('> summary span')).toHaveText('31/08/26–11/10/26 · 2 sedute');
    await expect(arch.locator('.pex')).toHaveCount(0);
    await arch.locator('> summary').click();
    await expect(arch).toContainText('Scheda conclusa. Le sue sedute restano nello storico e nel report, con i target di allora.');
    await expect(arch.locator('.pnow span').first()).toHaveText('Settimana 6');
  });

  test('tocco sul pittogramma: vibrazione «tap» e foglio «Come si fa» (INV-150)', async ({ page }) => {
    await apri(page, DURANTE);
    const prima = (await registroPiattaforma(page)).vibrazioni.length;   // apri() ha già vibrato col tocco sulla tab bar
    await page.locator('#planList [data-a="come"][data-ex="hack-squat"]').click();
    await expect(page.locator('#sheetHost .sheet h3')).toHaveText('Hack squat');
    expect((await registroPiattaforma(page)).vibrazioni.slice(prima)).toEqual([[8]]);
  });

  test('riga della progressione della scheda corrente (r.1975, C-17)', async ({ page }) => {
    const A = scenarioA();
    await apri(page, A.ora, statoV3(A.sessioni));
    await expect(page.locator('#planList .pex').first().locator('.regola'))
      .toContainText('Settimana 4: max 9 rip a 17.5+17.5 kg → +2.5+2.5 kg.');
  });
});

test.describe('resoconto della scheda (INV-151, C-03) e disegno in sola lettura (C-30)', () => {
  test('si scrive senza perdere il fuoco, finisce in resoconti[«2»] e sopravvive alla ricarica', async ({ page }) => {
    await apri(page, DURANTE);
    await expect(page.locator('#resocontoInfo')).toContainText('è quello che il trainer ti chiede per il 22/11/26.');
    const area = page.locator('#resoconto');
    await area.click();
    await page.keyboard.type('Chin up: 4×3 pulite');
    await expect(area).toBeFocused();
    await expect(area).toHaveValue('Chin up: 4×3 pulite');
    await page.clock.runFor(1000);                                  // rinvio di 400 ms del motivo «resoconto»
    await expect.poll(async () => ((await leggiIDB(page)).stato as Stato | null)?.resoconti['2']).toBe('Chin up: 4×3 pulite');
    await page.goto('./');
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await page.locator('nav.tabs button[data-v="plan"]').click();
    await expect(page.locator('#resoconto')).toHaveValue('Chin up: 4×3 pulite');
  });

  test('aprire la tab, l\'archivio e le tabelle non scrive nulla (meta.rev e gym_v1 invariati)', async ({ page }) => {
    const sedute = [seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } })];
    await apri(page, DURANTE, statoV3(sedute));
    const prima = await leggiIDB(page);
    const mirror = await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.dati);
    await page.locator('#planList details.arch > summary').click();
    await page.locator('#planList .pall summary').first().click();
    await page.locator('nav.tabs button[data-v="workout"]').click();
    await page.locator('nav.tabs button[data-v="plan"]').click();
    const dopo = await leggiIDB(page);
    expect((dopo.meta as Meta).rev).toBe((prima.meta as Meta).rev);
    expect((dopo.stato as Stato).sessioni).toHaveLength(1);
    expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.dati)).toBe(mirror);
  });
});
