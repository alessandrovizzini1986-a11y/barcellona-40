/* Migrazione dalla 1.0 nel browser vero (P02, bp-1 §11.2, INV-011, INV-015, D-37): gym_v1 della 1.0 seminato → stato
   v4 in IndexedDB; gym_v1 resta byte per byte com'era finché l'utente non cambia qualcosa; nessuno snapshot all'avvio;
   storico.enc.json sempre intercettato (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS, IDB } from '../../src/costanti.ts';
import type { Meta, Stato } from '../../src/types.ts';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, leggiIDB, seminaMirror } from '../aiuti/dati.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';

const ORA = '2026-11-20T18:00:00';

/** Forma della 1.0: chiuse della scheda 1 senza campo scheda, chiuse della scheda 2, un fantasma vecchio, una bozza. */
function fixture1_0(): ReturnType<typeof statoV3> {
  const s1 = seduta({ id: '2026-09-01-aaaaaaa', data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12), S(70, 10)] } });
  delete (s1 as Partial<typeof s1>).scheda;
  const s2 = seduta({ id: '2026-11-03-bbbbbbb', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } });
  const s3 = seduta({ id: '2026-11-05-ccccccc', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } });
  const fantasma = { ...seduta({ id: '2026-11-05-fffffff', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, inizio: null, chiusa: false, esercizi: { 'dip-assistiti': [S(null, null, false)] } }), warm: {} };
  const bozza = { ...seduta({ id: '2026-11-12-ddddddd', data: '2026-11-12', settimana: 5, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(20, 6, false)] } }), fine: null };
  return statoV3([s3, fantasma, s1, bozza, s2], { luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }], pref: { geo: null } });
}

async function contaSnapshot(page: Page): Promise<number> {
  return page.evaluate(async ([nome, versione]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open(nome, versione);
      r.onsuccess = () => { ok(r.result); };
      r.onerror = () => { ko(r.error ?? new Error('apertura IDB fallita')); };
    });
    const n = await new Promise<number>((ok, ko) => {
      const r = db.transaction('snapshot', 'readonly').objectStore('snapshot').count();
      r.onsuccess = () => { ok(r.result); };
      r.onerror = () => { ko(r.error ?? new Error('conteggio fallito')); };
    });
    db.close();
    return n;
  }, [IDB.nome, IDB.versione] as const);
}

const avviata = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
};
const leggiChiave = (page: Page, k: string): Promise<string | null> => page.evaluate((c) => localStorage.getItem(c), k);

test.beforeEach(async ({ context, page }) => {
  await serviArchivio(context, { status: 404 });              // C-11: mai il file su disco, anche per il 404
  await page.clock.install({ time: new Date(ORA) });
});

test('gym_v1 della 1.0 → stato v4 in IndexedDB; gym_v1 invariato; nessuno snapshot all\'avvio', async ({ page }) => {
  const v3 = fixture1_0();
  const testo = JSON.stringify(v3);
  await seminaMirror(page, v3);
  await page.goto('./');
  await avviata(page);

  const { stato, meta } = await leggiIDB(page) as { stato: Stato; meta: Meta };
  expect(stato.v).toBe(4);
  expect('scheda' in stato).toBe(false);
  expect('resoconto' in stato).toBe(false);
  expect(stato.sessioni.map((s) => s.id)).toEqual(['2026-09-01-aaaaaaa', '2026-11-03-bbbbbbb', '2026-11-05-ccccccc', '2026-11-12-ddddddd']);
  expect(stato.sessioni[0]?.scheda).toBe(1);                   // dedotta dagli esercizi (r.1483–1493)
  expect(meta).toMatchObject({ schema: 4, rev: 1, origine: 'gym_v1', anelli: [null, null, null, null, null] });
  expect(await leggiChiave(page, CHIAVI_LS.dati)).toBe(testo);
  expect(await leggiChiave(page, CHIAVI_LS.bak)).toBeNull();   // D-37: mai scritto
  expect(await contaSnapshot(page)).toBe(0);

  // un secondo avvio senza toccare nulla: niente commit, niente mirror, niente snapshot
  await page.reload();
  await avviata(page);
  expect(((await leggiIDB(page)).meta as Meta).rev).toBe(1);
  expect(await leggiChiave(page, CHIAVI_LS.dati)).toBe(testo);
  expect(await contaSnapshot(page)).toBe(0);
});

test('alla prima azione che scrive gym_v1 diventa il mirror v4 compatibile con la 1.0', async ({ page }) => {
  const v3 = fixture1_0();
  const testo = JSON.stringify(v3);
  await seminaMirror(page, v3);
  // utente che ha già visto il tour: senza le sue chiavi il tour di primo avvio (900 ms, D-T4) coprirebbe i tasti
  await page.addInitScript((ks) => { for (const k of ks) localStorage.setItem(k, '1'); }, CHIAVI_TOUR);
  await page.goto('./');
  await avviata(page);
  await page.locator('button.ck[data-a=ck]').first().click();
  await expect.poll(() => leggiChiave(page, CHIAVI_LS.dati)).not.toBe(testo);
  const mirror = JSON.parse((await leggiChiave(page, CHIAVI_LS.dati)) ?? '{}') as Record<string, unknown>;
  expect(mirror).toMatchObject({ v: 3, scheda: { giorni: [] }, _ironhorse: { schema: 4 } });
  expect('quarantena' in mirror).toBe(false);
  const { stato } = await leggiIDB(page) as { stato: Stato };
  expect(stato.sessioni.filter((s) => !s.chiusa && s.data === '2026-11-20')).toHaveLength(1);
  expect(await leggiChiave(page, CHIAVI_LS.bak)).toBeNull();
});
