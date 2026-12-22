/* E2E dell'aggiornamento automatico (22/12): attivazione col permesso, invio a fine seduta senza foglio del backup,
   Stefano legge la versione nuova col link di sempre. GitHub è finto (mai la rete vera); dati sintetici. */
import { expect, test, type BrowserContext } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { BustaCifrataV1 } from '../../src/types.ts';
import { CHIAVE_PROVA, RE_ONLINE, apriBusta, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';
import { apri, apriCard, card } from '../strumenti/sala.ts';

const PERMESSO = 'github_pat_' + 'Ab1'.repeat(12), ORA = '2026-12-28T18:00:00+01:00';
const vecchie = () => ['2026-12-01', '2026-12-07'].map((data, i) => seduta({ id: data, data, settimana: 2 + i, giorno: 'A', scheda: 3, esercizi: { 'vertical-leg-press': [S(130, 8)] } }));

/** Un repository finto con un file solo. */
async function github(ctx: BrowserContext, o: { rifiuta?: number } = {}) {
  const stato = { file: null as string | null, sha: 0, scritture: 0, auth: [] as (string | undefined)[] };
  await ctx.unroute(RE_ONLINE);
  await ctx.route(RE_ONLINE, async (r) => {
    const q = r.request();
    stato.auth.push(q.headers()['authorization']);
    if (q.method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }); return; }
    const cors = { 'access-control-allow-origin': '*' };
    if (q.method() === 'GET') {
      if (stato.file === null) await r.fulfill({ status: 404, headers: cors, body: '{}' });
      else if ((q.headers()['accept'] ?? '').includes('raw')) await r.fulfill({ status: 200, headers: cors, body: stato.file });
      else await r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ sha: 's' + String(stato.sha) }) });
      return;
    }
    if (o.rifiuta) { await r.fulfill({ status: o.rifiuta, headers: cors, body: '{}' }); return; }
    stato.file = Buffer.from((JSON.parse(q.postData() ?? '{}') as { content: string }).content, 'base64').toString('utf8');
    stato.sha++; stato.scritture++;
    await r.fulfill({ status: 201, headers: cors, body: '{}' });
  });
  return stato;
}

test('attivo col permesso, chiudo una seduta: lo storico parte da solo e Stefano lo vede col link di sempre', async ({ page, context }) => {
  await apri(page, ORA, statoV3(vecchie()));
  await serviArchivio(context, await bustaDiProva({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-12-07T20:00:00.000Z', sessioni: vecchie(), luoghi: [] }));
  const gh = await github(context);
  await page.locator('nav.tabs button[data-v="history"]').click();
  await apriPaginaStorico(page, 'dati');
  const box = page.locator('[data-testid="online"]');
  await box.locator('[data-a="online-attiva"]').click();
  const foglio = page.locator('#sheetHost .sheet');
  await expect(foglio.locator('a[href^="https://github.com/new?"]')).toHaveAttribute('href', /name=ironhorse-dati/);
  await expect(foglio.locator('a[href*="personal-access-tokens/new"]')).toHaveAttribute('href', /contents=write/);
  // un permesso «classic» aprirebbe tutto l'account: rifiutato prima di ogni richiesta
  await foglio.locator('[data-campo="permesso"]').fill('ghp_' + 'a'.repeat(36));
  await foglio.locator('[data-a="online-prova"]').click();
  await expect(foglio.locator('.dati-errore')).toContainText('fine-grained');
  expect(gh.auth).toEqual([]);
  await foglio.locator('[data-campo="permesso"]').fill(PERMESSO);
  await foglio.locator('[data-a="online-prova"]').click();
  // la chiave non è sul telefono: la chiede, e deve aprire ciò che Stefano vede
  await page.locator('#sheetHost [data-campo="chiave"]').fill('https://esempio.test/gym/trainer.html#k=' + CHIAVE_PROVA);
  await page.locator('#sheetHost [data-a="chiave-usa"]').click();
  await expect(page.locator('.toast').filter({ hasText: 'Stefano vede già 2 sedute' })).toHaveCount(1);
  await expect(box).toContainText('⚡ Attivo · ultimo invio 28/12/26');
  expect(gh.scritture).toBe(1);
  expect(gh.auth.filter(Boolean).every((a) => a === 'Bearer ' + PERMESSO)).toBe(true);

  // una seduta nuova, chiusa: niente foglio «scarica il backup», parte da solo
  await page.locator('nav.tabs button[data-v="workout"]').click();
  await page.locator('#dayChips button[data-g="A"]').click();
  await apriCard(page, 'vertical-leg-press');
  await card(page, 'vertical-leg-press').locator('.serie .ck').first().click();
  page.once('dialog', (d) => { void d.accept(); });
  await page.locator('[data-a="chiudi-seduta"]').click();
  await page.clock.runFor(4000);
  await expect(page.locator('.toast').filter({ hasText: 'Storico di Stefano aggiornato da solo' })).toHaveCount(1);
  await expect(page.locator('#sheetHost .sheet')).toHaveCount(0);
  expect(gh.scritture).toBe(2);
  const inviato = JSON.parse(apriBusta(JSON.parse(gh.file ?? '{}') as BustaCifrataV1)) as { sessioni: { data: string }[] };
  expect(inviato.sessioni.map((s) => s.data)).toEqual(['2026-12-01', '2026-12-07', '2026-12-28']);
  // il permesso non esce dai segreti: né nello stato né nel mirror
  expect(await page.evaluate((p) => JSON.stringify({ ...localStorage }).includes(p), PERMESSO)).toBe(false);

  // Stefano: il sito ha ancora il file vecchio, ma lui vede quello nuovo
  const t = await context.newPage();
  await t.addInitScript((k) => { for (const x of k) localStorage.setItem(x, '1'); }, [CHIAVI_LS.tourTrainer, CHIAVI_LS.novitaTrainer]);
  await t.goto('trainer.html#k=' + CHIAVE_PROVA);
  await t.waitForURL(/index\.html\?trainer/);
  await expect(t.locator('#sessList details.sess')).toHaveCount(3);
});

test('permesso che non può scrivere: non resta attivo e dice cosa controllare', async ({ page, context }) => {
  await apri(page, ORA, statoV3(vecchie()));
  await github(context, { rifiuta: 403 });
  await page.locator('nav.tabs button[data-v="history"]').click();
  await apriPaginaStorico(page, 'dati');
  await page.locator('[data-a="online-attiva"]').click();
  const foglio = page.locator('#sheetHost .sheet');
  await foglio.locator('[data-campo="permesso"]').fill(PERMESSO);
  await foglio.locator('[data-a="online-prova"]').click();
  await page.locator('#sheetHost [data-campo="chiave"]').fill(CHIAVE_PROVA);
  await page.locator('#sheetHost [data-a="chiave-usa"]').click();
  await expect(page.locator('.toast').filter({ hasText: 'Non riesco a scrivere in «ironhorse-dati»' })).toHaveCount(1);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v="history"]').click();
  await apriPaginaStorico(page, 'dati');
  await expect(page.locator('[data-a="online-attiva"]')).toBeVisible();
});
