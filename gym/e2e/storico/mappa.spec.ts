/* E2E della mappa muscolare (P10; bp-3 §9.4–9.6, §14.2 punto 11; C-12): fasce sulle regioni da una fixture di tre
   sedute, tocco su una regione e «tocco vicino» al trapezio, elenco navigabile da tastiera, finestra «Media 4
   settimane», esclusi «senza mappa». Orologio prima di goto con lo scarto di Roma; dati sintetici; archivio sempre
   intercettato (C-11). */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00+01:00';
const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));

/** Dorsali 10 (fascia 3), bicipiti 6 (fascia 2), quadricipiti 3 (fascia 1); un esercizio senza contributi (C-12). */
function fixture(): object {
  return statoV3([
    seduta({ data: '2026-11-16', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'chin-up': x(4, 0, 6), 'hack-squat': x(3, 20, 6) } }),
    seduta({ data: '2026-11-18', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(3, 30, 10), 'esercizio-di-prova': x(2, 10, 10) } }),
    seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(3, 30, 10), 'curl-cavo-basso': x(1, 10, 10) } }),
  ]);
}

async function apri(page: Page): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaMirror(page, fixture());
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="history"]').click();
  await apriPaginaStorico(page, 'muscoli');
  await expect(page.locator('#mappaMuscoli svg.mappa')).toBeVisible();
}

const regione = (page: Page, m: string) => page.locator('#mappaMuscoli polygon[data-m="' + m + '"]');
const dettaglio = (page: Page) => page.locator('[data-testid="mappa-dettaglio"]');

test.beforeEach(async ({ context }) => {
  await serviArchivio(context, { status: 404 });
});

test('fasce sulle regioni, legenda, badge, esclusi «senza mappa» (bp-3 §9.4, C-12)', async ({ page }) => {
  await apri(page);
  await expect(regione(page, 'dorsali')).toHaveCount(2);
  for (const [m, f] of [['dorsali', 3], ['bicipiti', 2], ['quadricipiti', 1], ['polpacci', 0]] as const) {
    await expect(regione(page, m).first(), m).toHaveClass('m f' + String(f));
  }
  await expect(page.locator('#mappaMuscoli .mper')).toHaveText('Ultimi 7 giorni · al 20/11');
  await expect(page.locator('#mappaMuscoli .mleg span')).toHaveText(['0', '1–4,5', '5–9,5', '10 e oltre']);
  await expect(page.locator('#mappaMuscoli .badge-verifica')).toHaveText('da verificare');
  await expect(page.locator('#mappaMuscoli .mescl')).toContainText('Senza mappa: esercizio-di-prova');
});

test('tocco su una regione e «tocco vicino» al trapezio: dettaglio giusto (bp-3 §9.6)', async ({ page }) => {
  await apri(page);
  await regione(page, 'dorsali').first().click();
  await expect(dettaglio(page)).toContainText('Dorsali · 10 serie (ultimi 7 giorni) · fascia 10 e oltre');
  await expect(dettaglio(page)).toContainText('Lat machine monobraccio in ginocchio · 6 serie × 1');
  await expect(page.locator('#mappaMuscoli polygon.sel')).toHaveCount(2);
  // appena sopra il trapezio davanti (fuori da ogni regione): coordinate del viewBox 430×460 → pixel dello schermo
  const box = await page.locator('#mappaMuscoli svg.mappa').boundingBox();
  if (!box) throw new Error('svg senza riquadro');
  await page.mouse.click(box.x + (113 / 430) * box.width, box.y + ((57 + 10) / 460) * box.height);
  await expect(dettaglio(page)).toContainText('Trapezio · 0 serie');
  await expect(page.locator('#mappaMuscoli polygon.sel[data-m="trapezio"]')).toHaveCount(4);
});

test('elenco navigabile da tastiera: Tab e Invio scelgono il muscolo (aria-pressed)', async ({ page }) => {
  await apri(page);
  const prima = page.locator('#mappaMuscoli .mriga').first();
  await prima.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#mappaMuscoli .mriga').nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#mappaMuscoli .mriga').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#mappaMuscoli .mriga').nth(1)).toBeFocused();
  await expect(dettaglio(page)).toContainText('Adduttori');
});

test('«Media 4 settimane»: stessa mappa divisa per 4, landmark con la stessa finestra (bp-4 §8.4)', async ({ page }) => {
  await apri(page);
  await page.locator('[data-a="mappa-finestra"][data-v="media4"]').click();
  await expect(page.locator('#mappaMuscoli .mper')).toHaveText('Media 4 settimane · al 20/11');
  await expect(page.locator('[data-a="mappa-finestra"][data-v="media4"]')).toHaveAttribute('aria-checked', 'true');
  await expect(regione(page, 'dorsali').first()).toHaveClass('m f1');
  await page.locator('details.landmark summary').click();
  await expect(page.locator('details.landmark')).toContainText('media delle ultime 4 settimane');
  await expect(page.locator('details.landmark')).toContainText('La scheda la decide il trainer.');
});
