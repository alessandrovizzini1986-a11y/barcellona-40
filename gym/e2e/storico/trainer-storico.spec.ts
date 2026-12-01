/* E2E dello Storico in vista trainer (P10; INV-168, INV-190, §4.5, §4.6, bp-3 §9.3 regola 5, bp-4 §8.5, §10.4):
   tendine aperte coi corpi disegnati a blocchi, niente «Elimina sessione», briefing, landmark né «Da sistemare»,
   mappa sui 7 giorni fino all'ultima seduta pubblicata. Archivio cifrato servito con serviArchivio (C-11); orologio
   prima di goto con lo scarto di Roma; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta } from '../aiuti/fixture.ts';

const ORA = '2026-11-20T18:00:00+01:00';
const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));

/** Sette sedute chiuse della Scheda 2, l'ultima il 05/11: più di un blocco di corpi (3 per passo). */
function archivio(): object {
  const date = ['2026-10-13', '2026-10-15', '2026-10-20', '2026-10-22', '2026-10-27', '2026-11-03', '2026-11-05'];
  return {
    formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z',
    sessioni: date.map((data, i) => seduta({
      id: data + '-t' + String(i), data, settimana: 1 + Math.floor(i / 2), giorno: i % 2 ? 'B' : 'A', scheda: 2,
      esercizi: i % 2 ? { 'dip-assistiti': x(4, -35 + i, 6), 'lat-monobraccio': x(3, 30, 10) } : { 'hack-squat': x(4, 10 + i, 6) },
    })),
    luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }],
  };
}

async function apri(page: Page): Promise<void> {
  await page.goto('trainer.html#k=' + CHIAVE_PROVA);
  await page.waitForURL(/index\.html\?trainer/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio !== undefined);
  await expect(page.locator('#sessList details.sess')).toHaveCount(7);
}

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, await bustaDiProva(archivio()));
  await page.clock.install({ time: new Date(ORA) });
  // tour del trainer già visto (D-T4): senza, il suo velo prenderebbe il tocco sulla riga della mappa
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tourTrainer);
  await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.novitaTrainer);
});

test('INV-190: tutte le sedute aperte, coi corpi che arrivano a blocchi dalla più recente (§4.6)', async ({ page }) => {
  await apri(page);
  await expect(page.locator('#sessList details.sess:not([open])')).toHaveCount(0);
  await expect(page.locator('#sessList details.sess').first()).toHaveAttribute('data-id', '2026-11-05-t6');
  await page.clock.runFor(200);
  await expect(page.locator('#sessList details.sess .scmeta')).toHaveCount(7);
  await expect(page.locator('#sessList details.sess[data-attesa]')).toHaveCount(0);
});

test('INV-168, §4.5: niente «Elimina sessione», briefing, landmark né «Da sistemare»', async ({ page }) => {
  await apri(page);
  await page.clock.runFor(200);
  await expect(page.locator('#sessList .scmeta')).toHaveCount(7);
  await expect(page.locator('[data-a="elimina-seduta"]')).toHaveCount(0);
  await expect(page.locator('[data-a="briefing"]')).toHaveCount(0);
  await expect(page.locator('details.landmark')).toHaveCount(0);
  await expect(page.locator('#daSistemare')).toBeEmpty();
  await expect(page.locator('#datiHost')).toBeEmpty();
});

test('bp-3 §9.3 regola 5: la mappa guarda i 7 giorni fino all\'ultima seduta pubblicata; colpo d\'occhio visibile', async ({ page }) => {
  await apri(page);
  await expect(page.locator('#mappaMuscoli .mper')).toHaveText('Ultimi 7 giorni · al 05/11');
  await expect(page.locator('#mappaMuscoli polygon[data-m="dorsali"]').first()).not.toHaveClass('m f0');
  await expect(page.locator('#glance .eyebrow').first()).toHaveText('Ultima seduta · 05/11/26');
  await page.locator('#mappaMuscoli .mriga[data-m="pettorali"]').click();
  await expect(page.locator('[data-testid="mappa-dettaglio"]')).toContainText('Pettorali');
});

test('colpo d\'occhio cliccabile: la tessera porta alle serie dell\'esercizio, l\'anello alla seduta; anche da tastiera', async ({ page }) => {
  await apri(page);
  const seduta = page.locator('#sessList details.sess[data-id="2026-11-05-t6"]');
  const tessera = page.locator('#glance .gt', { hasText: 'Hack squat' });
  await expect(tessera).toHaveAttribute('role', 'button');
  await tessera.click();
  await expect(seduta).toHaveAttribute('open', '');
  const serie = seduta.locator('.sc', { hasText: 'Hack squat' });
  await expect(serie).toBeInViewport();
  await expect(serie).toBeFocused();
  await page.evaluate(() => { window.scrollTo(0, 0); });
  await page.locator('#glance .ghero').focus();
  await page.keyboard.press('Enter');
  await expect(seduta).toBeInViewport();
});
