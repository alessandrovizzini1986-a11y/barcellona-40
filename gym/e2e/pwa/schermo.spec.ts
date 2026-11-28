/* E2E dello schermo acceso (bp-2 §15.2 E-SC-01…05; INV-133, INV-134, D-11, C-15). Il wake lock finto di
   piattaforma.ts non si rilascia da solo: qui una sonda imita il browser, che lo rilascia quando la pagina si nasconde. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVI_TOUR } from '../aiuti/dati.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { impostaVisibilita, piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';

const ORA = new Date('2026-11-16T18:00:00');

async function apri(page: Page, o: { url?: string; modalita?: 'seduta' | 'timer' | 'mai' } = {}): Promise<void> {
  await serviArchivio(page.context(), { status: 404 });
  await piattaformaFinta(page);
  // come il browser: a pagina nascosta il lock si perde (MDN, bp-2 §2.1)
  await page.addInitScript(() => {
    const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl) return;
    const vere = wl.request.bind(wl);
    const attive: { release: () => Promise<void> }[] = [];
    wl.request = async (t: string) => { const s = await vere(t); attive.push(s); return s; };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') for (const s of attive.splice(0)) void s.release();
    });
  });
  await page.clock.install({ time: ORA });
  await page.addInitScript(([tut, noAuto, schermo, m]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
    if (m) localStorage.setItem(schermo, m);
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto, CHIAVI_LS.schermo, o.modalita ?? ''] as const);
  await page.goto(o.url ?? './');
}
const wl = async (page: Page) => (await registroPiattaforma(page)).wakeLock;
const spunta = (page: Page, i: number) =>
  page.locator(`article.ex[data-ex="hack-squat"] .serie[data-i="${i}"] [data-a="ck"]`).click();

test('E-SC-01: modalità seduta: «Inizia» accende, la chiusura della seduta rilascia', async ({ page }) => {
  await apri(page);
  page.on('dialog', (d) => { void d.accept(); });
  await page.locator('#view-workout [data-a="inizia"]').first().click();
  await expect.poll(async () => (await wl(page)).attivi).toBe(1);
  // INV-101 (r.2517): senza serie spuntate la seduta non si chiude («niente da salvare»), quindi se ne spunta una
  await spunta(page, 0);
  await page.locator('#btnCloseSession').click();
  await expect(page.locator('#toasts')).toContainText('Sessione salvata');
  await expect.poll(async () => (await wl(page)).attivi).toBe(0);
});

test('E-SC-02: modalità timer: lock alla spunta, rilascio 10 s dopo lo scadere', async ({ page }) => {
  await apri(page, { modalita: 'timer' });
  await spunta(page, 0);
  await expect.poll(async () => (await wl(page)).attivi).toBe(1);
  await page.clock.runFor(150_000);
  expect((await wl(page)).attivi).toBe(1);
  await page.clock.runFor(10_100);
  await expect.poll(async () => (await wl(page)).attivi).toBe(0);
});

test('E-SC-03: nascosta → visibile durante la seduta → nuova richiesta (dal gestore, non dal controllo del lock)', async ({ page }) => {
  await apri(page);
  await spunta(page, 0);
  await expect.poll(async () => (await wl(page)).attivi).toBe(1);
  const prima = (await wl(page)).richieste;
  await impostaVisibilita(page, 'hidden');
  await expect.poll(async () => (await wl(page)).attivi).toBe(0);
  await impostaVisibilita(page, 'visible');
  await expect.poll(async () => (await wl(page)).richieste).toBe(prima + 1);
});

test('E-SC-04: 20 minuti senza tocchi né timer → rilascio; il tocco successivo → nuova richiesta', async ({ page }) => {
  await apri(page);
  await spunta(page, 0);
  await page.locator('#focus-bar [data-a="fb-stop"]').click();
  await expect.poll(async () => (await wl(page)).attivi).toBe(1);
  await page.clock.fastForward(20 * 60_000);
  await expect.poll(async () => (await wl(page)).attivi).toBe(0);
  const prima = (await wl(page)).richieste;
  await spunta(page, 1);
  await expect.poll(async () => (await wl(page)).richieste).toBe(prima + 1);
});

test('E-SC-05: vista trainer → nessuna richiesta', async ({ page }) => {
  await apri(page, { url: './?trainer' });
  await expect(page.locator('body')).toHaveClass(/trainer/);
  await page.locator('body').click();
  await page.clock.runFor(5000);
  expect((await wl(page)).richieste).toBe(0);
});

test('modalità «mai»: nemmeno un recupero accende lo schermo', async ({ page }) => {
  await apri(page, { modalita: 'mai' });
  await spunta(page, 0);
  await page.clock.runFor(1000);
  expect((await wl(page)).richieste).toBe(0);
});
