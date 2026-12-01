/* E2E dello Storico in vista trainer (P10; INV-168, §4.5, §4.6, bp-3 §9.3 regola 5, bp-4 §8.5, §10.4): riepilogo
   con le 5 card (niente «Dati e backup») e pagine di dettaglio con ritorno da «‹ Storico» e dal tasto indietro;
   tendine chiuse col corpo al tocco (dal 01/12, prima tutte aperte: INV-190), niente «Elimina sessione», briefing,
   landmark né «Da sistemare», mappa sui 7 giorni fino all'ultima seduta pubblicata. Archivio cifrato servito con
   serviArchivio (C-11); orologio prima di goto con lo scarto di Roma; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta } from '../aiuti/fixture.ts';
import { apriPaginaStorico, cardStorico, sezioneStorico, type PaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00+01:00';
const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));

/** Sette sedute chiuse della Scheda 2, l'ultima il 05/11. */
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

test('riepilogo: 5 card senza «dati», il tocco apre la pagina, «‹ Storico» e il tasto indietro tornano (#k= resta)', async ({ page }) => {
  await apri(page);
  const hub = page.locator('#storicoHub'), pag = page.locator('#storicoPag');
  await expect(hub).toBeVisible();
  await expect(pag).toBeHidden();
  await expect(page.locator('#storicoHub button.hcard[data-a="pag"]')).toHaveCount(5);
  await expect(cardStorico(page, 'dati')).toHaveCount(0);
  const titoli: [PaginaStorico, string][] = [
    ['seduta', 'Ultima seduta'], ['scheda', 'Scheda e settimane'], ['muscoli', 'Muscoli'], ['progressi', 'Progressi'], ['sedute', 'Sedute'],
  ];
  for (const [i, [p, titolo]] of titoli.entries()) {
    await expect(cardStorico(page, p), p).toBeVisible();
    await cardStorico(page, p).click();
    await expect(hub).toBeHidden();
    await expect(sezioneStorico(page, p)).toBeVisible();
    await expect(page.locator('#storicoPag section.spag:visible')).toHaveCount(1);
    await expect(page.locator('#spagTitolo')).toHaveText(titolo);
    await expect(page).toHaveURL(/#k=/);
    // a turno «‹ Storico» e il tasto indietro del browser
    if (i % 2) await page.goBack();
    else await page.locator('[data-a="pag-indietro"]').click();
    await expect(hub).toBeVisible();
    await expect(pag).toBeHidden();
    await expect(page).toHaveURL(/#k=/);
  }
  expect(new URL(page.url()).hash).toBe('#k=' + CHIAVE_PROVA);
});

test('tendine chiuse, il corpo si disegna al tocco (§4.6; prima tutte aperte, INV-190)', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  await expect(page.locator('#sessList details.sess[open]')).toHaveCount(0);
  await expect(page.locator('#sessList details.sess').first()).toHaveAttribute('data-id', '2026-11-05-t6');
  await page.clock.runFor(200);
  await expect(page.locator('#sessList .scmeta')).toHaveCount(0);       // niente corpi disegnati in idle
  const prima = page.locator('#sessList details.sess').first();
  await prima.locator('summary').click();
  await expect(prima).toHaveAttribute('open', '');
  await expect(prima.locator('.scmeta')).toHaveCount(1);
  await expect(page.locator('#sessList .scmeta')).toHaveCount(1);
  await expect(page.locator('#sessList details.sess[open]')).toHaveCount(1);
});

test('INV-168, §4.5: niente «Elimina sessione», briefing, landmark né «Da sistemare»', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  const tendine = page.locator('#sessList details.sess');
  for (let i = 0; i < 7; i++) await tendine.nth(i).locator('summary').click();
  await expect(page.locator('#sessList .scmeta')).toHaveCount(7);
  await expect(page.locator('[data-a="elimina-seduta"]')).toHaveCount(0);
  await expect(page.locator('[data-a="briefing"]')).toHaveCount(0);
  await expect(page.locator('details.landmark')).toHaveCount(0);
  await expect(page.locator('#daSistemare')).toBeEmpty();
  await expect(page.locator('#datiHost')).toBeEmpty();
});

test('bp-3 §9.3 regola 5: la mappa guarda i 7 giorni fino all\'ultima seduta pubblicata; colpo d\'occhio visibile', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'muscoli');
  await expect(page.locator('#mappaMuscoli .mper')).toHaveText('Ultimi 7 giorni · al 05/11');
  await expect(page.locator('#mappaMuscoli polygon[data-m="dorsali"]').first()).not.toHaveClass('m f0');
  await page.locator('#mappaMuscoli .mriga[data-m="pettorali"]').click();
  await expect(page.locator('[data-testid="mappa-dettaglio"]')).toContainText('Pettorali');
  await apriPaginaStorico(page, 'seduta');
  await expect(page.locator('#glance .eyebrow').first()).toBeVisible();
  await expect(page.locator('#glance .eyebrow').first()).toHaveText('Ultima seduta · 05/11/26');
});

test('colpo d\'occhio cliccabile: la tessera porta alle serie dell\'esercizio, l\'anello alla seduta; anche da tastiera', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'seduta');
  const seduta = page.locator('#sessList details.sess[data-id="2026-11-05-t6"]');
  const tessera = page.locator('#glance .gt', { hasText: 'Hack squat' });
  await expect(tessera).toHaveAttribute('role', 'button');
  await tessera.click();
  await expect(sezioneStorico(page, 'sedute')).toBeVisible();                // la tessera porta alla pagina «sedute»
  await expect(page.locator('#spagTitolo')).toHaveText('Sedute');
  await expect(seduta).toHaveAttribute('open', '');
  const serie = seduta.locator('.sc', { hasText: 'Hack squat' });
  await expect(serie).toBeInViewport();
  await expect(serie).toBeFocused();
  // di nuovo sulla pagina «seduta», l'anello da tastiera; la tendina si richiude prima per vedere che si riapre
  await seduta.locator('summary').click();
  await expect(seduta).not.toHaveAttribute('open', '');
  await apriPaginaStorico(page, 'seduta');
  await page.evaluate(() => { window.scrollTo(0, 0); });
  await page.locator('#glance .ghero').focus();
  await page.keyboard.press('Enter');
  await expect(sezioneStorico(page, 'sedute')).toBeVisible();
  await expect(seduta).toHaveAttribute('open', '');
  await expect(seduta).toBeInViewport();
});

/** Distanza fra la cima di un elemento e il fondo della testata sticky (negativa = coperto). */
const sottoTestata = (page: Page, sel: string, nome: string): Promise<number> => page.evaluate(([s, n]) => {
  const el = [...document.querySelectorAll(s)].find((x) => x.querySelector('.sch b')?.textContent === n);
  // sotto la testata e sotto le barre fisse sotto di lei («‹ Storico»): quello che ci passa sotto non si vede
  const fisse = [...document.querySelectorAll('.fisso-sotto-testata')].map((x) => x.getBoundingClientRect()).filter((r) => r.height > 0);
  const t = Math.max(document.getElementById('testata')?.getBoundingClientRect().bottom ?? 0, ...fisse.map((r) => r.bottom));
  const titolo = el?.querySelector('.sch b') ?? el;
  return titolo ? titolo.getBoundingClientRect().top - t : -999;
}, [sel, nome] as const);

for (const [w, h] of [[390, 844], [360, 640]] as const) {
  test(`a ${String(w)}×${String(h)}: ogni tessera atterra col titolo dell'esercizio appena sotto la testata (richiesta del 01/12)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await apri(page);
    await apriPaginaStorico(page, 'seduta');
    const nomi = await page.locator('#glance .gt b').allInnerTexts();
    expect(nomi.length).toBeGreaterThan(0);
    for (const nome of nomi) {
      await page.locator('#glance .gt', { hasText: nome }).click();
      // appena sotto la testata; se la pagina finisce prima, scorsa fino in fondo con l'esercizio comunque scoperto
      await expect.poll(async () => {
        const d = await sottoTestata(page, '#sessList details.sess[open] .sc', nome);
        const inFondo = await page.evaluate(() => window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2);
        return d >= 4 && (d <= 40 || inFondo);
      }, { timeout: 5000 }).toBe(true);
      await apriPaginaStorico(page, 'seduta');
    }
  });
}

test('bottone «↑»: compare dopo aver scorso, sta sopra la nav e riporta in cima; nascosto in cima', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await apri(page);
  await apriPaginaStorico(page, 'sedute');
  const su = page.locator('#btnSu');
  await expect(su).toBeHidden();
  for (const d of await page.locator('#sessList details.sess summary').all()) await d.click();
  await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); });
  await expect(su).toBeVisible();
  await expect(su).toHaveAttribute('aria-label', 'Torna su');
  const b = await su.boundingBox(), nav = await page.locator('nav.tabs').boundingBox();
  expect(b && nav && b.y + b.height <= nav.y && b.width >= 44 && b.height >= 44).toBe(true);
  await su.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(su).toBeHidden();
});

test('cronologia: tessera → «Sedute», indietro torna a «Ultima seduta»; da lì «‹ Storico» salta al riepilogo; #k= resta', async ({ page }) => {
  await apri(page);
  await apriPaginaStorico(page, 'seduta');
  await page.locator('#glance .gt').first().click();
  await expect(page.locator('#spagTitolo')).toHaveText('Sedute');
  await page.goBack();
  await expect(page.locator('#spagTitolo')).toHaveText('Ultima seduta');
  await expect(sezioneStorico(page, 'seduta')).toBeVisible();
  await page.locator('#glance .gt').first().click();
  await expect(page.locator('#spagTitolo')).toHaveText('Sedute');
  await page.locator('[data-a="pag-indietro"]').click();
  await expect(page.locator('#storicoHub')).toBeVisible();
  await expect(page.locator('#storicoPag')).toBeHidden();
  expect(new URL(page.url()).hash).toBe('#k=' + CHIAVE_PROVA);
});
