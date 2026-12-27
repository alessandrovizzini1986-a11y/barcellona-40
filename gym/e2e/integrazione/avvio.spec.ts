/* Avvio del proprietario (P12; contratto §4.2, §4.6; INV-011, INV-013, INV-014, INV-205, C-29) sulla build reale:
   dal mirror della 1.0, solo la vista Allenamento disegnata, il giorno della seduta di oggi, il toast di ripresa dopo
   700 ms, la sentinella spenta; la copia di sicurezza della 1.0; il ripristino automatico dal sito su un telefono vuoto
   con la chiave salvata; «Copia dettagli» col nome dell'app una volta sola. serviArchivio sempre attivo (C-11); dati
   solo sintetici. */
import { expect, test } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { CHIAVE_PROVA, bustaDiProva } from '../aiuti/busta-node.ts';
import { leggiIDB } from '../aiuti/dati.ts';
import { S, seduta, stato, statoV3 } from '../aiuti/fixture.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apri, sedute, tab, toast } from './aiuti.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

const ORA = '2026-11-16T18:30:00+01:00';
const OGGI = '2026-11-16';

const v3 = (): object => statoV3([
  seduta({ id: '2026-11-12-a', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
  seduta({ id: OGGI + '-b', data: OGGI, scheda: 2, settimana: 6, giorno: 'A', chiusa: false, inizio: new Date(ORA).getTime() - 20 * 60_000,
    esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(null, null, false)] } }),
]);

test('INV-013/014: dal mirror 1.0 si disegna solo l\'Allenamento, sul giorno della seduta di oggi; ripresa dopo 700 ms', async ({ page }) => {
  await apri(page, { ora: ORA, mirror: v3() });
  await expect(page).toHaveTitle('IronHorse');
  await expect(page.locator('#workoutList article.ex').first()).toBeVisible();
  await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'A');
  await expect(page.locator('#planList')).toHaveCount(0);                    // §4.6: le altre viste al primo mostra
  await expect(page.locator('#sessList')).toHaveCount(0);
  await expect(page.locator('#reportBody')).toHaveCount(0);
  await expect(page.locator('#ih-sentinella')).toBeHidden();
  await expect(toast(page, 'Riprendo l\'allenamento: 2 serie già salvate ✔')).toBeVisible();
  await expect(page.locator('#hiText')).toHaveText('Buonasera 🌆');
  await expect(page.locator('#whenText')).toContainText('in corso');
  // la migrazione è finita in IndexedDB e il mirror ha le stesse sedute
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: { id: string }[] } | null)?.sessioni.map((x) => x.id))
    .toEqual(['2026-11-12-a', OGGI + '-b']);
  expect((await sedute(page)).map((x) => x.id)).toEqual(['2026-11-12-a', OGGI + '-b']);
});

test('INV-011: gym_v1 rotto e gym_v1_bak buono → «Ripristinato dalla copia di sicurezza»', async ({ page }) => {
  await page.addInitScript(([k, bak, testo]) => {
    if (sessionStorage.getItem('ih-e2e-bak') === null) {
      localStorage.setItem(k, '{"v":3,"sessioni":[{"id":');
      localStorage.setItem(bak, testo);
      sessionStorage.setItem('ih-e2e-bak', '1');
    }
  }, [CHIAVI_LS.dati, CHIAVI_LS.bak, JSON.stringify(v3())] as const);
  await apri(page, { ora: ORA });
  await expect(toast(page, 'Ripristinato dalla copia di sicurezza')).toBeVisible();
  await expect.poll(async () => ((await leggiIDB(page)).stato as { sessioni: unknown[] } | null)?.sessioni.length).toBe(2);
  await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'A');
});

test('§4.2 punto 10, INV-205: telefono vuoto con la chiave salvata → ripristino automatico, giorno consigliato', async ({ page }) => {
  const archivio = {
    formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-15T19:00:00.000Z', luoghi: [],
    sessioni: [
      seduta({ id: '2026-11-10-s1', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6)] } }),
      seduta({ id: '2026-11-12-s2', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
      seduta({ id: '2026-11-14-s3', data: '2026-11-14', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6)] } }),
    ],
  };
  await apri(page, {
    ora: ORA, noAuto: false, archivio: await bustaDiProva(archivio),
    idb: { stato: stato([]), segreti: { chiaveTrainer: CHIAVE_PROVA, chiaveTrainerIl: 1, passBackup: null, passBackupIl: null, passBackupSalvata: false } },
  });
  await expect(toast(page, 'Storico ripristinato dal sito: 3 sessioni ✔')).toBeVisible();
  await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'B');   // INV-204: dopo A, A → B consigliato
  await expect.poll(async () => (await sedute(page)).length).toBe(3);
});

test('dopo un azzeramento (meta.noAutoRipristino) niente ripristino automatico, nemmeno con la chiave', async ({ page }) => {
  const richieste: string[] = [];
  page.on('request', (r) => { if (r.url().includes('storico.enc.json')) richieste.push(r.url()); });
  await apri(page, { ora: ORA, noAuto: false, idb: { stato: stato([]), meta: { noAutoRipristino: true }, segreti: { chiaveTrainer: CHIAVE_PROVA } } });
  await page.clock.runFor(2000);
  expect(richieste).toEqual([]);
  expect(await sedute(page)).toEqual([]);
});

test('«Copia dettagli»: la riga della versione è «IronHorse 2.0», col nome una volta sola (main.ts, impostaVersione)', async ({ page }) => {
  await apri(page, { ora: ORA, mirror: v3() });
  await tab(page, 'history');
  await apriPaginaStorico(page, 'dati');
  await page.locator('#btnDiagnostica').click();
  await page.locator('#sheetHost [data-a="diag-copia"]').click();
  // il SW è bloccato negli E2E: resta la versione di main.ts, senza «· <versione SW>»
  await expect.poll(async () => (await registroPiattaforma(page)).appunti?.split('\n').find((r) => r.startsWith('IronHorse')))
    .toBe('IronHorse 2.0');
});

test('primo avvio con la transazione di versione di IndexedDB già annullata (WebView 113, pagina ferma un minuto): nessun toast d\'errore, si parte dalla copia locale', async ({ page }) => {
  const nonGestiti: string[] = [];
  page.on('pageerror', (e) => { nonGestiti.push(e.name + ': ' + e.message); });
  // come quando il motore annulla la transazione prima che giri il gestore dell'app: qui la annulla un ascoltatore
  // registrato per primo, e la createObjectStore dell'app lancia (sull'emulatore: InvalidStateError, «Uncaught»)
  await page.addInitScript(() => {
    const vera: unknown = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open')?.value;
    IDBFactory.prototype.open = function (this: IDBFactory, ...a: Parameters<IDBFactory['open']>): IDBOpenDBRequest {
      const r = (vera as (...x: Parameters<IDBFactory['open']>) => IDBOpenDBRequest).apply(this, a);
      r.addEventListener('upgradeneeded', () => { r.transaction?.abort(); });
      return r;
    };
  });
  await apri(page, { ora: ORA });
  await page.clock.runFor(1500);                                   // oltre i toast d'avvio
  await expect(page.locator('#dayChips button.on')).toBeVisible();
  expect(nonGestiti).toEqual([]);
  await expect(toast(page, 'Qualcosa non ha funzionato')).toHaveCount(0);
  await tab(page, 'history');
  await apriPaginaStorico(page, 'dati');
  await page.locator('#btnDiagnostica').click();
  const diagnostica = page.locator('#sheetHost pre.dati-diagnostica');
  await expect(diagnostica).toContainText('Modalità dati: solo-mirror');
  await expect(diagnostica).toContainText('avviso idb.struttura');
});
