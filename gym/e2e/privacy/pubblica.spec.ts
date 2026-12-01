/* E-PQ-09 (bp-5 §9.8; INV-198, INV-199, INV-200, INV-201, C-26, C-45): «Pubblica per Stefano» con la chiave nei
   segreti → storico.enc.json che il test decifra in Node (solo chiuse con serie, niente coordinate né pref, niente campi
   fuori dalla lista bianca); senza chiave il foglio «Crea una chiave nuova / Incolla il link»; «Link per Stefano» con
   share finto → URL con #k=; share annullato (AbortError) → niente prompt. serviArchivio sempre attivo (C-11). */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import type { BustaCifrataV1, Sessione } from '../../src/types.ts';
import { CHIAVE_PROVA, apriBusta, serviArchivio } from '../aiuti/busta-node.ts';
import { CHIAVI_TOUR, seminaIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';
import { scaricato } from '../aiuti/scaricato.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-20T18:00:00';

function datiSeminati(): object {
  const chiusa = seduta({ id: '2026-11-03-q1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } });
  const canarino = Object.assign(seduta({ id: '2026-11-05-q2', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2,
    esercizi: { 'dip-assistiti': [S(-35, 6)] } }), { scartati: { x: 'CANARINO' }, ancora: 1_793_900_000_000, rampa: {} } as Partial<Sessione>);
  const senzaSerie = seduta({ id: '2026-11-10-q3', data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6, false)] } });
  const aperta = seduta({ id: '2026-11-20-q4', data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(20, 6)] } });
  return stato([chiusa, canarino, senzaSerie, aperta], {
    luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.1, lng: 9.2 }], pref: { geo: true },
  });
}

async function apri(page: Page, segreti: object | undefined, o: { share?: boolean } = {}): Promise<void> {
  await piattaformaFinta(page, o);
  await page.clock.install({ time: new Date(ORA) });
  await page.addInitScript(([tut, noAuto]) => {
    for (const k of tut) localStorage.setItem(k, '1');
    localStorage.setItem(noAuto, '1');
  }, [CHIAVI_TOUR, CHIAVI_LS.noAuto] as const);
  await seminaIDB(page, datiSeminati(), undefined, segreti);
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
}

/** Consegna in due tempi (C-45): se l'attivazione è scaduta compare il bottone «📤 Condividi storico.enc.json». */
async function consegna(page: Page): Promise<void> {
  const bottone = page.locator('#sheetHost [data-a="consegna"]');
  await expect(page.locator('#sheetHost .sheet')).toContainText('cifrato per il link di Stefano');
  if (await bottone.isVisible()) await bottone.click();
}

test.beforeEach(async ({ context }) => { await serviArchivio(context, { status: 404 }); });

test('E-PQ-09: con la chiave → storico.enc.json cifrato, decifrato nel test: solo chiuse con serie, niente coordinate', async ({ page }) => {
  await apri(page, { chiaveTrainer: CHIAVE_PROVA, chiaveTrainerIl: 1 });
  const f = await scaricato(page, async () => {
    await page.locator('#btnPubblica').click();
    await consegna(page);
  });
  expect(f.nome).toBe('storico.enc.json');
  for (const x of ['hack-squat', 'Palestra Prova', 'sessioni']) expect(f.testo).not.toContain(x);
  const busta = JSON.parse(f.testo) as BustaCifrataV1;
  expect(busta).toMatchObject({ formato: 'ironhorse-cifrato', v: 1, contenuto: 'archivio', kdf: { iterazioni: 600_000 } });
  const chiaro = apriBusta(busta, CHIAVE_PROVA);
  const a = JSON.parse(chiaro) as { sessioni: { id: string }[]; luoghi: object[] };
  expect(a.sessioni.map((s) => s.id)).toEqual(['2026-11-03-q1', '2026-11-05-q2']);
  expect(a.luoghi).toEqual([{ id: 'l1', nome: 'Palestra Prova 1' }]);
  for (const x of ['"lat"', '"pref"', 'CANARINO', '"ancora"', '"rampa"', '"scartati"']) expect(chiaro).not.toContain(x);
  await expect(page.locator('#toasts')).toContainText('storico.enc.json pronto · mandalo in chat per pubblicarlo');
});

test('E-PQ-09: senza chiave → foglio «Crea una chiave nuova / Incolla il link che hai già mandato a Stefano»', async ({ page }) => {
  await apri(page, undefined);
  await page.locator('#btnPubblica').click();
  const foglio = page.locator('#sheetHost .sheet');
  await expect(foglio.locator('[data-a="chiave-crea"]')).toHaveText('Crea una chiave nuova');
  await expect(foglio).toContainText('Incolla il link che hai già mandato a Stefano');
  const f = await scaricato(page, async () => {
    await foglio.locator('[data-a="chiave-crea"]').click();
    await consegna(page);
  });
  expect(f.nome).toBe('storico.enc.json');
});

test('E-PQ-09: «Link per Stefano» con share finto → URL con #k=', async ({ page }) => {
  await apri(page, { chiaveTrainer: CHIAVE_PROVA }, { share: true });
  await page.locator('#btnLinkPT').click();
  await expect.poll(async () => (await registroPiattaforma(page)).condivisioni.length).toBe(1);
  const [c] = (await registroPiattaforma(page)).condivisioni;
  expect(c?.url).toMatch(new RegExp('/gym/trainer\\.html#k=' + CHIAVE_PROVA + '$'));
  expect(c?.titolo).toBe('Alessandro Vizzini · report allenamenti');
});

test('INV-201: share annullato (AbortError) → niente prompt, niente toast', async ({ page }) => {
  const dialoghi: string[] = [];
  page.on('dialog', (d) => { dialoghi.push(d.type()); void d.dismiss(); });
  await page.addInitScript(() => {
    const nav = navigator as unknown as Record<string, unknown>;
    nav.share = () => Promise.reject(new DOMException('annullato', 'AbortError'));
  });
  await apri(page, { chiaveTrainer: CHIAVE_PROVA });
  await page.locator('#btnLinkPT').click();
  await page.waitForTimeout(300);
  expect(dialoghi).toEqual([]);
  await expect(page.locator('#toasts')).not.toContainText('Link copiato');
  await expect(page.locator('#sheetHost .sheet')).toHaveCount(0);
});

test('INV-195: «👁 Anteprima» con la chiave apre trainer.html#k= in una scheda nuova, senza referrer', async ({ page, context }) => {
  await apri(page, { chiaveTrainer: CHIAVE_PROVA });
  const a = page.locator('#btnAnteprima');
  await expect(a).toHaveAttribute('href', new RegExp('trainer\\.html#k=' + CHIAVE_PROVA + '$'));
  await expect(a).toHaveAttribute('target', '_blank');
  await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  const nuova = context.waitForEvent('page');
  await a.click();
  await (await nuova).waitForURL(/index\.html\?trainer#k=/);
});
