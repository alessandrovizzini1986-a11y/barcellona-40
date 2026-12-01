/* E-PQ-10 (bp-5 §9.8; INV-016, INV-210): (a) una vista che lancia mostra il riquadro con «Riprova» ed «Esporta backup»,
   le altre tab funzionano, «Riprova» la ridisegna quando la causa sparisce, «Esporta backup» dal riquadro scarica;
   (b) un throw asincrono e una promessa rifiutata → un solo toast generico e due voci di diagnostica.
   serviArchivio sempre attivo (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { scaricato } from '../aiuti/scaricato.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00';
const GENERICO = 'Qualcosa non ha funzionato. I dati salvati sono al sicuro. (Dettagli: Impostazioni → Diagnostica)';

async function apri(page: Page): Promise<void> {
  page.on('dialog', (d) => { void d.accept(); });
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
    // con window.__rompi la formattazione di numeri, date e ore lancia: la vista che la usa non si disegna
    // (bp-5 §9.8 usava Intl.NumberFormat.prototype.format; ui/formato.ts formatta con toLocale…String)
    const rotta = (): boolean => (window as unknown as { __rompi?: boolean }).__rompi === true;
    const avvolgi = (proto: object, nome: string): void => {
      const d = Object.getOwnPropertyDescriptor(proto, nome);
      const f: unknown = d?.value;
      if (typeof f !== 'function') return;
      Object.defineProperty(proto, nome, {
        configurable: true, writable: true,
        value(this: unknown, ...a: unknown[]): unknown {
          if (rotta()) throw new Error('rotto per prova');
          return (f as (...x: unknown[]) => unknown).apply(this, a);
        },
      });
    };
    avvolgi(Number.prototype, 'toLocaleString');
    avvolgi(Date.prototype, 'toLocaleDateString');
    avvolgi(Date.prototype, 'toLocaleTimeString');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaIDB(page, stato([
    seduta({ id: '2026-11-03-e1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } }),
  ]));
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
}

const tab = (page: Page, v: string) => page.locator(`nav.tabs button[data-v=${v}]`).click();

test.beforeEach(async ({ context }) => { await serviArchivio(context, { status: 404 }); });

test('E-PQ-10 (a): riquadro d\'errore, le altre tab funzionano, «Riprova» e «Esporta backup»', async ({ page }) => {
  await apri(page);
  await page.evaluate(() => { (window as unknown as { __rompi: boolean }).__rompi = true; });
  await tab(page, 'history');
  const riquadro = page.locator('#view-history .riquadro-errore[role="alert"]');
  await expect(riquadro).toBeVisible();
  await expect(riquadro.locator('[data-a="errore-riprova"]')).toHaveText('Riprova');
  await expect(riquadro.locator('[data-a="errore-backup"]')).toHaveText('⬇️ Esporta backup');
  await expect(riquadro.locator('details')).toContainText('rotto per prova');

  // con la vista ancora rotta: «Esporta backup» dal riquadro porta all'export (in chiaro qui) e scarica. Va provato
  // su questo riquadro: il router ridisegna solo le viste sporche (genDisegnata < gen) e un cambio di tab non
  // invalida, quindi dopo un «Riprova» riuscito il riquadro non tornerebbe senza un ridisegno vero.
  await riquadro.locator('[data-a="errore-backup"]').click();
  const f = await scaricato(page, () => page.locator('#sheetHost [data-a="backup-chiaro"]').click());
  expect(f.nome).toMatch(/^ironhorse-backup-.*\.json$/);

  await page.evaluate(() => { (window as unknown as { __rompi: boolean }).__rompi = false; });
  await tab(page, 'plan');
  await expect(page.locator('#planList')).toBeVisible();
  await tab(page, 'history');
  await riquadro.locator('[data-a="errore-riprova"]').click();
  await apriPaginaStorico(page, 'sedute');
  await expect(page.locator('#sessList')).toBeVisible();
  await expect(page.locator('#view-history .riquadro-errore')).toHaveCount(0);

  await page.clock.runFor(2500);                                            // la diagnostica si salva con 2 s di rinvio
  const diag = (await leggiIDB(page)).diagnostica as { dove: string; messaggio: string }[] | null;
  expect(diag?.some((v) => v.dove === 'vista:storico' && v.messaggio.includes('rotto per prova'))).toBe(true);
});

test('E-PQ-10 (b): throw asincrono e promessa rifiutata → un solo toast generico, due voci di diagnostica', async ({ page }) => {
  await apri(page);
  await page.evaluate(() => {
    // bp-5 §9.8 dice setTimeout, ma qui setTimeout è quello finto di page.clock: l'orologio raccoglie l'eccezione del
    // callback (la rilancia da runFor o la stampa con console.error) e l'evento 'error' della finestra non parte mai.
    // MessageChannel l'orologio non lo finge: il throw nel suo onmessage è un throw asincrono vero, in un task suo,
    // che il browser riporta alla finestra come quello di un setTimeout reale.
    const canale = new MessageChannel();
    canale.port1.onmessage = () => { throw new Error('prova asincrona'); };
    canale.port2.postMessage(0);
    void Promise.reject(new Error('prova rifiutata'));
  });
  await page.clock.runFor(100);
  await expect(page.locator('#toasts')).toContainText(GENERICO);
  await expect(page.locator('#toasts').getByText(GENERICO)).toHaveCount(1);
  await page.clock.runFor(2500);
  const diag = (await leggiIDB(page)).diagnostica as { dove: string; messaggio: string }[] | null;
  const globali = (diag ?? []).filter((v) => v.dove === 'globale');
  expect(globali.map((v) => v.messaggio).sort()).toEqual(['prova asincrona', 'prova rifiutata']);
});
