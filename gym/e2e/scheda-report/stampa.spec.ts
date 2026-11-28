/* E2E della stampa del report (P11; INV-175, INV-185, INV-186, §4.6 beforeprint). Eseguiti da P12 sulla build reale.
   `page.emulateMedia({ media: 'print' })` con l'orologio prima, durante e dopo la scheda (il caso «dopo» segue l'ultima
   scheda del catalogo, ultima-scheda.ts: regge una Scheda 3 aggiunta come solo dati, C-12); dati solo sintetici;
   l'archivio è sempre intercettato (C-11). Lo screenshot in stampa resta allegato al rapporto per il controllo a occhio. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { DOPO_ULTIMA, ULTIMA } from './ultima-scheda.ts';

function fixture(): object {
  return statoV3([
    seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12), S(70, 10)] } }),
    seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] } }),
    seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(22.5, 6), S(22.5, 6)] } }),
  ]);
}

async function apri(page: Page, ora: string): Promise<void> {
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ora) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaMirror(page, fixture());
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
}

test.beforeEach(async ({ context }) => {
  await serviArchivio(context, { status: 404 });              // C-11: sempre, anche per il 404
});

test('beforeprint disegna il report mai aperto, grafici compresi (§4.6, bp-3 §4.3 punto 5)', async ({ page }) => {
  await apri(page, '2026-11-20T18:00:00+01:00');
  await expect(page.locator('#view-workout')).toBeVisible();
  expect(await page.locator('#view-report #reportBody').count()).toBe(0);       // vista pigra: mai disegnata
  // il conteggio nello stesso evaluate dell'evento: subito, prima che passi un frame
  const grafici = await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'));
    return document.querySelectorAll('#rep-ch-hack-squat svg.chart').length;
  });
  expect(grafici).toBe(1);
  await expect(page.locator('#reportBody h2.sec').first()).toHaveText('Target vs eseguito · settimana per settimana');
});

for (const [nome, ora, riga] of [
  ['prima della Scheda 1', '2026-08-20T18:00:00+02:00', 'Scheda 1 · '],
  ['durante la Scheda 2', '2026-11-20T18:00:00+01:00', 'settimana 6/6'],
  ['dopo l\'ultima scheda', DOPO_ULTIMA, 'settimana ' + String(ULTIMA.settimane) + '/' + String(ULTIMA.settimane)],
] as const) {
  test('in stampa solo il report, in bianco e nero, con la testata (' + nome + ', INV-186)', async ({ page }, info) => {
    await apri(page, ora);
    await page.locator('nav.tabs button[data-v="report"]').click();
    await expect(page.locator('#reportBody')).not.toBeEmpty();
    await page.locator('#repPeriod').selectOption('0');
    await page.emulateMedia({ media: 'print' });

    await expect(page.locator('#printhead')).toBeVisible();
    await expect(page.locator('#printhead h1')).toHaveText('Report allenamenti · Alessandro Vizzini');
    await expect(page.locator('#printScheda')).toContainText(riga);
    await expect(page.locator('#printPeriod')).toContainText('Periodo: tutto lo storico · generato il ');
    for (const sel of ['header.top', 'nav.tabs', '#view-workout', '#view-plan', '#view-history', '#view-report .noprint', '#toasts']) {
      await expect(page.locator(sel).first(), sel).toBeHidden();
    }
    await expect(page.locator('#view-report')).toBeVisible();
    const colori = await page.evaluate(() => {
      const card = document.querySelector('#view-report .card.rex');
      return {
        sfondo: getComputedStyle(document.body).backgroundColor,
        ombra: card ? getComputedStyle(card).boxShadow : null,
        rex: card ? getComputedStyle(card).breakInside : null,
      };
    });
    expect(colori.sfondo).toMatch(/^(?:rgb\(255, 255, 255\)|color\(srgb 1 1 1\))$/);   // bianco da color-mix (§5.1)
    expect(colori.ombra).toBe('none');
    expect(colori.rex).toBe('avoid');
    await info.attach('stampa-' + ora.slice(0, 10) + '.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });

    await page.emulateMedia({ media: 'screen' });
    await expect(page.locator('#printhead')).toBeHidden();
  });
}
