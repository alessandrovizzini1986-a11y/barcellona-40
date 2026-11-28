/* E2E del timer (bp-2 §15.2 E-TM-01…09; INV-118…125, INV-128, INV-134, N-01, N-02). Eseguiti da P12 sulla build
   reale (progetti iphone e pixel, service worker bloccato). Orologio installato prima di goto; dati solo sintetici;
   l'archivio è sempre intercettato (C-11). */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { impostaVisibilita, piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';

/** Lunedì della settimana 6 della Scheda 2: giorno A, primo esercizio hack squat (recupero 150 s). */
const ORA_S2 = new Date('2026-11-16T18:00:00');
/** Lunedì della settimana 2 della Scheda 1: giorno A con il plank (3 × 35″, recupero 60 s). */
const ORA_S1 = new Date('2026-09-07T18:00:00');
const RECUPERO = [220, 110, 220];
const GALOPPO = [70, 60, 40, 50, 180, 90, 230];

async function apri(page: Page, o: { ora?: Date; stato?: object } = {}): Promise<void> {
  await serviArchivio(page.context(), { status: 404 });
  await piattaformaFinta(page);
  await page.clock.install({ time: o.ora ?? ORA_S2 });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  if (o.stato) await seminaMirror(page, o.stato);
  await page.goto('./');
  await expect(page.locator('#workoutList')).toBeVisible();
}

const card = (page: Page, exId: string) => page.locator(`article.ex[data-ex="${exId}"]`);
async function apriCard(page: Page, exId: string): Promise<void> {
  const c = card(page, exId);
  if (await c.evaluate((el) => el.classList.contains('chiuso'))) await c.locator('[data-a="testa"]').first().click();
  await expect(c.locator('.serie').first()).toBeVisible();
}
const spunta = (page: Page, exId: string, i: number) => card(page, exId).locator(`.serie[data-i="${i}"] [data-a="ck"]`).click();
const tempo = (page: Page) => page.locator('#focus-bar [data-testid="fb-tempo"]');
const titoloAvviso = (page: Page) => page.locator('#avviso-perso [data-testid="avviso-perso-titolo"]');

/** Spunta tutte le serie di un esercizio tranne l'ultima, fermando ogni recupero; poi l'ultima (cavallo). */
async function finoAllUltima(page: Page, exId: string): Promise<void> {
  await apriCard(page, exId);
  const n = await card(page, exId).locator('.serie').count();
  for (let i = 0; i < n - 1; i++) {
    await spunta(page, exId, i);
    await page.locator('#focus-bar [data-a="fb-stop"]').click();
  }
  await spunta(page, exId, n - 1);
}

test.describe('timer di recupero', () => {
  test('E-TM-01: spunta → Focus Bar con 2:30, wake lock già alla spunta, cavallo precaricato (INV-119)', async ({ page }) => {
    await apri(page);
    const cavallo = page.waitForRequest(/cavallo\.webp$/);
    await spunta(page, 'hack-squat', 0);
    await cavallo;
    await expect(tempo(page)).toHaveText('2:30');
    await expect(page.locator('#focus-bar [data-testid="fb-prossima"]')).toContainText('2/');
    expect((await registroPiattaforma(page)).wakeLock.richieste).toBeGreaterThanOrEqual(1);
  });

  test('E-TM-02: «Dieci secondi», poi «Vai! …», vibrazione recupero e «VAI!»; barra chiusa 10 s dopo', async ({ page }) => {
    await apri(page);
    await spunta(page, 'hack-squat', 0);
    await page.clock.runFor(140_000);
    expect((await registroPiattaforma(page)).parlato).toContain('Dieci secondi');
    await page.clock.runFor(10_000);
    const r = await registroPiattaforma(page);
    expect(r.parlato.at(-1)).toMatch(/^Vai! Hack squat, serie 2/);
    expect(r.vibrazioni).toContainEqual(RECUPERO);
    await expect(page.locator('#focus-bar')).toContainText('VAI');
    await page.clock.runFor(10_100);
    await expect(page.locator('#focus-bar .fb--scaduto')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.timer)).toBeNull();
  });

  test('E-TM-03 / INV-118: ultima serie di un esercizio → cavallo a fine recupero e «Esercizio finito. Ora: …»', async ({ page }) => {
    await apri(page);
    await finoAllUltima(page, 'leg-curl-mono');
    await page.clock.runFor(40_000);
    await expect(page.locator('#cavallata')).toHaveCount(1);
    expect((await registroPiattaforma(page)).parlato.at(-1)).toMatch(/^Esercizio finito\. Ora: /);
    await page.clock.runFor(2100);
    await expect(page.locator('#cavallata')).toHaveCount(0);
  });

  test('E-TM-04 / N-02: nascosta a 30 s, rientro a 5 min → nessun segnale in ritardo, avviso con l\'orario', async ({ page }) => {
    await apri(page);
    await spunta(page, 'hack-squat', 0);
    await page.clock.runFor(30_000);
    const prima = await registroPiattaforma(page);
    await impostaVisibilita(page, 'hidden');
    await page.clock.fastForward(270_000);
    await impostaVisibilita(page, 'visible');
    await expect(titoloAvviso(page)).toHaveText(/Recupero finito alle \d\d:\d\d/);
    const dopo = await registroPiattaforma(page);
    expect(dopo.parlato).toEqual(prima.parlato);
    expect(dopo.vibrazioni.filter((v) => JSON.stringify(v) === JSON.stringify(RECUPERO))).toHaveLength(0);
    await expect(page.locator('#cavallata')).toHaveCount(0);
    await spunta(page, 'hack-squat', 1);
    await expect(page.locator('#avviso-perso')).toBeHidden();
  });

  test('E-TM-05 / INV-120: ricarica a metà recupero → il conto riprende dal punto giusto', async ({ page }) => {
    await apri(page);
    await spunta(page, 'hack-squat', 0);
    await page.clock.runFor(60_000);
    await page.reload();
    await expect(tempo(page)).toHaveText(/^1:(29|30|31)$/);
  });

  test('E-TM-06 / D-10: −15 e +15; −15 oltre lo zero → «VAI!» subito', async ({ page }) => {
    await apri(page);
    await spunta(page, 'hack-squat', 0);
    await expect(tempo(page)).toHaveText('2:30');
    await page.locator('#focus-bar [data-a="fb-meno15"]').click();
    await expect(tempo(page)).toHaveText('2:15');
    await page.locator('#focus-bar [data-a="fb-piu15"]').click();
    await expect(tempo(page)).toHaveText('2:30');
    for (let i = 0; i < 10; i++) await page.locator('#focus-bar [data-a="fb-meno15"]').click();
    await expect(page.locator('#focus-bar')).toContainText('VAI');
  });

  test('INV-125: ✕ ferma il timer', async ({ page }) => {
    await apri(page);
    await spunta(page, 'hack-squat', 0);
    await page.locator('#focus-bar [data-a="fb-stop"]').click();
    await expect(tempo(page)).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.timer)).toBeNull();
  });
});

test.describe('plank', () => {
  test('INV-128: plank vivo → «Stop. Serie fatta.», serie segnata da sola, recupero senza cavallo', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await apriCard(page, 'plank');
    await card(page, 'plank').locator('[data-a="plank"]').click();
    await page.clock.runFor(35_000);
    const r = await registroPiattaforma(page);
    expect(r.parlato).toContain('Stop. Serie fatta.');
    await expect(card(page, 'plank').locator('.serie[data-i="0"]')).toHaveClass(/fatta/);
    await expect(tempo(page)).toHaveText(/^(1:00|0:59)$/);
    await expect(page.locator('#cavallata')).toHaveCount(0);
  });

  test('E-TM-07: plank perso → serie segnata in silenzio, avviso con due orari, nessun cavallo', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await apriCard(page, 'plank');
    await card(page, 'plank').locator('[data-a="plank"]').click();
    await page.clock.runFor(10_000);
    const prima = await registroPiattaforma(page);
    await impostaVisibilita(page, 'hidden');
    await page.clock.fastForward(170_000);
    await impostaVisibilita(page, 'visible');
    await expect(titoloAvviso(page)).toHaveText(/Plank finito alle \d\d:\d\d · serie 1 segnata · recupero finito alle \d\d:\d\d/);
    await expect(card(page, 'plank').locator('.serie[data-i="0"]')).toHaveClass(/fatta/);
    const dopo = await registroPiattaforma(page);
    expect(dopo.parlato).toEqual(prima.parlato);
    expect(dopo.vibrazioni).toEqual(prima.vibrazioni);
    await expect(page.locator('#cavallata')).toHaveCount(0);
  });

  test('N-11 / C-13: plank finito tre giorni fa → nessuna scrittura, nessun avviso, chiave rimossa', async ({ page }) => {
    const fine = new Date('2026-09-04T18:00:00').getTime();
    await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [CHIAVI_LS.timer,
      JSON.stringify({ fine, tot: 35, label: 'Plank', modo: 'plank', exId: 'plank', idx: 0, sessId: '2026-09-04-A' })] as const);
    const vecchia = seduta({ data: '2026-09-04', settimana: 1, giorno: 'A', scheda: 1, chiusa: false, esercizi: { 'leg-press': [S(60, 12)] } });
    await apri(page, { ora: ORA_S1, stato: statoV3([vecchia]) });
    await expect(page.locator('#avviso-perso')).toBeHidden();
    await page.waitForFunction((k) => localStorage.getItem(k) === null, CHIAVI_LS.timer);
  });
});

test.describe('livelli e accessibilità', () => {
  test('E-TM-08 / N-01: con la modalità trainer aperta Focus Bar e cavallo stanno sopra .focus', async ({ page }) => {
    await apri(page);
    await apriCard(page, 'leg-curl-mono');
    await card(page, 'leg-curl-mono').locator('[data-a="focus"]').first().click();
    await expect(page.locator('.focus')).toBeVisible();
    const n = await page.locator('.focus .serie').count();
    for (let i = 0; i < n; i++) {
      await page.locator(`.focus .serie[data-i="${i}"] [data-a="ck"]`).click();
      if (i < n - 1) {
        const sopra = await page.evaluate(() => {
          const fb = document.querySelector('#focus-bar');
          const r = fb?.getBoundingClientRect();
          if (!fb || !r) return false;
          return fb.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        expect(sopra).toBe(true);
        await page.locator('#focus-bar [data-a="fb-stop"]').click();
      }
    }
    await page.clock.runFor(40_000);
    await expect(page.locator('#cavallata')).toHaveCount(1);
    const z = await page.evaluate(() => {
      const c = document.querySelector('#cavallata'), f = document.querySelector('.focus');
      return c && f ? Number(getComputedStyle(c).zIndex) - Number(getComputedStyle(f).zIndex) : -1;
    });
    expect(z).toBeGreaterThan(0);
  });

  test('E-TM-09: riduci movimento → niente nodo #cavallata, vibrazione del galoppo sì', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await apri(page);
    await finoAllUltima(page, 'leg-curl-mono');
    await page.clock.runFor(40_000);
    await expect(page.locator('#cavallata')).toHaveCount(0);
    expect((await registroPiattaforma(page)).vibrazioni).toContainEqual(GALOPPO);
  });
});
