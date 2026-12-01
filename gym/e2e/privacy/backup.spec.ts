/* E-PQ-07 (bp-5 §9.8; INV-196, INV-202, INV-203, C-45): export cifrato con la passphrase generata (letta dal campo),
   decifrato in Node con la stessa passphrase; import in un contesto vuoto con una passphrase sbagliata e poi giusta;
   variante in chiaro (conferma col testo dell'avviso, file senza busta); import di un backup 1.0 sintetico (unito).
   serviArchivio sempre attivo (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { BustaCifrataV1 } from '../../src/types.ts';
import { apriBusta, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato, statoV3 } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { scaricato } from '../aiuti/scaricato.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00';
const IDS = ['2026-11-03-b1', '2026-11-05-b2'];

const dati = (): object => stato([
  seduta({ id: IDS[0] ?? '', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } }),
  seduta({ id: IDS[1] ?? '', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
], { luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.1, lng: 9.2 }] });

async function apri(page: Page, semina: object | null): Promise<string[]> {
  const dialoghi: string[] = [];
  page.on('dialog', (d) => { dialoghi.push(d.message()); void d.accept(); });
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  if (semina) await seminaIDB(page, semina);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  return dialoghi;
}

/** Consegna in due tempi (C-45): se il bottone «💾 Salva …» compare, il download parte dal suo tocco. */
async function consegna(page: Page): Promise<void> {
  const bottone = page.locator('#sheetHost [data-a="consegna"]');
  await expect(page.locator('#sheetHost .sheet')).toContainText('.cifrato.json');
  if (await bottone.isVisible()) await bottone.click();
}

async function importa(page: Page, testo: string, nome: string): Promise<void> {
  const file = join(tmpdir(), 'ih-e2e-' + String(Date.now()) + '-' + nome);
  writeFileSync(file, testo);
  await page.locator('#fileImport').setInputFiles(file);
}

async function nuovaPagina(context: BrowserContext): Promise<Page> {
  const p = await context.newPage();
  return p;
}

test.beforeEach(async ({ context }) => { await serviArchivio(context, { status: 404 }); });

test('E-PQ-07: cifrato con passphrase generata → busta «backup» che Node decifra; import in un telefono vuoto', async ({ page, browser }) => {
  await apri(page, dati());
  await page.locator('#btnExport').click();
  await page.locator('#sheetHost [data-a="backup-cifrato"]').click();
  const campo = page.locator('#sheetHost [data-campo="generata"]');
  await expect(campo).toHaveAttribute('autocomplete', 'new-password');
  const pass = await campo.inputValue();
  expect(pass).toMatch(/^[A-Za-z0-9]{22}$/);
  await page.locator('#sheetHost [data-a="pass-ok"]').click();
  await expect(page.locator('#sheetHost .dati-errore')).toBeVisible();           // casella obbligatoria
  await page.locator('#sheetHost [data-campo="salvata"]').check();
  const f = await scaricato(page, async () => {
    await page.locator('#sheetHost [data-a="pass-ok"]').click();
    await consegna(page);
  });
  expect(f.nome).toBe('ironhorse-backup-2026-11-20.cifrato.json');
  const busta = JSON.parse(f.testo) as BustaCifrataV1;
  expect(busta).toMatchObject({ formato: 'ironhorse-cifrato', contenuto: 'backup', kdf: { iterazioni: 600_000 } });
  const b = JSON.parse(apriBusta(busta, pass)) as { formato: string; sessioni: { id: string }[] };
  expect(b.formato).toBe('ironhorse-backup');
  expect(b.sessioni.map((s) => s.id)).toEqual(IDS);
  await expect(page.locator('#toasts')).toContainText('Backup scaricato ✔');

  // telefono nuovo (contesto vuoto): import con passphrase sbagliata, poi giusta
  const ctx = await browser.newContext();
  await serviArchivio(ctx, { status: 404 });
  const p2 = await nuovaPagina(ctx);
  await apri(p2, null);
  await importa(p2, f.testo, f.nome);
  const foglio = p2.locator('#sheetHost .sheet');
  await foglio.locator('[data-campo="pass"]').fill('PassphraseSbagliata123');
  await foglio.locator('[data-a="pass-ok"]').click();
  await expect(p2.locator('#sheetHost .sheet')).toContainText('Passphrase sbagliata o file danneggiato.');
  await p2.locator('#sheetHost [data-campo="pass"]').fill(pass);
  await p2.locator('#sheetHost [data-a="pass-ok"]').click();
  await p2.locator('#sheetHost [data-a="piano-conferma"]').click();
  await expect(p2.locator('#toasts')).toContainText('Backup importato ✔');
  await expect.poll(async () => ((await leggiIDB(p2)).stato as { sessioni: { id: string }[] }).sessioni.map((s) => s.id)).toEqual(IDS);
  await ctx.close();
});

test('E-PQ-07, in chiaro: conferma col testo dell\'avviso (coordinate comprese), file senza busta', async ({ page }) => {
  const dialoghi = await apri(page, dati());
  await page.locator('#btnExport').click();
  const f = await scaricato(page, () => page.locator('#sheetHost [data-a="backup-chiaro"]').click());
  expect(dialoghi[0]).toBe('Il file non è protetto: chi lo apre legge sedute, note e nomi delle palestre e le coordinate GPS di 1 palestra.'
    + ' Tienilo per te, non mandarlo in chat.');
  expect(f.nome).toBe('ironhorse-backup-2026-11-20.json');
  const x = JSON.parse(f.testo) as Record<string, unknown>;
  expect(x.formato).toBe('ironhorse-backup');
  expect(f.testo).not.toContain('ironhorse-cifrato');
  expect(x.scheda).toEqual({ id: 2, giorni: [] });                              // la 1.0 lo reimporta (r.1824)
});

test('INV-202: un backup della 1.0 (palestra-backup v3 sintetico) si unisce ai dati', async ({ page }) => {
  await apri(page, dati());
  const v1 = statoV3([{ id: '2026-10-20-v1', data: '2026-10-20', giorno: 'A', settimana: 2, chiusa: true, inizio: null, fine: null,
    esercizi: { 'hack-squat': [S(12.5, 6)] } }]);
  await importa(page, JSON.stringify(v1, null, 1), 'palestra-backup-2026-10-21.json');
  await expect(page.locator('#sheetHost .sheet')).toContainText('Dal file: 1 seduta nuova');
  await page.locator('#sheetHost [data-a="piano-conferma"]').click();
  await expect(page.locator('#toasts')).toContainText('Backup importato ✔');
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: unknown[] }).sessioni.length).toBe(3);
  // il campo si azzera: lo stesso file si può reimportare (r.1830)
  expect(await page.locator('#fileImport').inputValue()).toBe('');
});
