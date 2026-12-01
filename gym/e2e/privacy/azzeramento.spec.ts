/* C-43 (contratto §3.8, §5.5; INV-207, INV-209, N-10): la conferma dice che una copia resta in Copie di sicurezza;
   dopo l'azzeramento lo slot «pre-azzeramento» esiste davvero (anche se il file scaricato su iOS non venisse salvato)
   e da «Copie di sicurezza» si ripristina: le sedute tornano. serviArchivio sempre attivo (C-11). Dati solo sintetici.
   Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { IDB } from '../../src/costanti.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { piattaformaFinta } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00';
const IDS = ['2026-11-03-z1', '2026-11-05-z2', '2026-11-10-z3'];
const COPIA = 'Prima scarico un backup; una copia resta comunque in Copie di sicurezza.';

const iniziale = (): object => stato(IDS.map((id, i) => seduta({ id, data: id.slice(0, 10), settimana: 4 + Math.floor(i / 2), giorno: i % 2 ? 'B' : 'A',
  scheda: 2, esercizi: i % 2 ? { 'dip-assistiti': [S(-35, 6)] } : { 'hack-squat': [S(17.5, 6)] } })));

async function apri(page: Page): Promise<string[]> {
  const dialoghi: string[] = [];
  page.on('dialog', (d) => { dialoghi.push(d.message()); void d.accept(); });
  await piattaformaFinta(page);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript((ks) => { for (const k of ks) localStorage.setItem(k, '1'); }, CHIAVI_TOUR);
  await seminaIDB(page, iniziale());
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  return dialoghi;
}

async function motiviSnapshot(page: Page): Promise<string[]> {
  return page.evaluate(async ([nome, versione]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open(nome, versione);
      r.onsuccess = () => { ok(r.result); };
      r.onerror = () => { ko(r.error ?? new Error('apertura')); };
    });
    const tutti = await new Promise<{ motivo: string }[]>((ok, ko) => {
      const r = db.transaction('snapshot', 'readonly').objectStore('snapshot').getAll();
      r.onsuccess = () => { ok(r.result as { motivo: string }[]); };
      r.onerror = () => { ko(r.error ?? new Error('lettura')); };
    });
    db.close();
    return tutti.map((s) => s.motivo);
  }, [IDB.nome, IDB.versione] as const);
}

test.beforeEach(async ({ context }) => { await serviArchivio(context, { status: 404 }); });

test('C-43: dopo «Azzera lo storico» la copia «pre-azzeramento» esiste e si ripristina', async ({ page }) => {
  const dialoghi = await apri(page);
  const backup = page.waitForEvent('download');
  await page.locator('#btnWipeSess').click();
  expect((await backup).suggestedFilename()).toBe('ironhorse-backup-prima-del-reset-2026-11-20.json');
  expect(dialoghi[0]).toContain(COPIA);
  await expect(page.locator('#toasts')).toContainText('Storico azzerato · backup scaricato');
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: unknown[] }).sessioni.length).toBe(0);
  expect(await motiviSnapshot(page)).toContain('pre-azzeramento');

  await page.locator('#btnCopie').click();
  const voce = page.locator('#sheetHost .dati-copie li', { hasText: 'prima di un azzeramento' });
  await expect(voce).toHaveCount(1);
  await voce.locator('[data-a="copia-ripristina"]').click();
  await expect(page.locator('#sheetHost .sheet')).toContainText('Sostituisco i dati del telefono');
  await page.locator('#sheetHost [data-a="piano-conferma"]').click();
  await expect(page.locator('#toasts')).toContainText('Copia di sicurezza ripristinata ✔');
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: { id: string }[] }).sessioni.map((s) => s.id)).toEqual(IDS);
  await expect(page.locator('#sessList details.sess')).toHaveCount(3);
});

test('C-43, «Azzera tutto»: due conferme, la prima col testo della copia; la copia pre-azzeramento resta', async ({ page }) => {
  const dialoghi = await apri(page);
  const backup = page.waitForEvent('download');
  await page.locator('#btnWipeAll').click();
  await backup;
  expect(dialoghi).toHaveLength(2);
  expect(dialoghi[0]).toBe('AZZERO TUTTO: sessioni, scheda e palestre salvate.\n\n' + COPIA + ' Procedo?');
  expect(dialoghi[1]).toBe('Sicuro? Questa è l\'ultima conferma.');
  await expect(page.locator('#toasts')).toContainText('Tutto azzerato · backup scaricato');
  expect(await motiviSnapshot(page)).toContain('pre-azzeramento');
});
