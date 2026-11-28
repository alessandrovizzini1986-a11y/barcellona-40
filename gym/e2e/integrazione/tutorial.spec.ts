/* Tutorial (P12; INV-227, INV-228, INV-229; bp-3 §13.3; contratto §5.3, §5.5): parte da solo al primo avvio dopo
   900 ms, otto passi coi testi di app/tutorial.ts (1, 2, 5, 8 verbatim dalla 1.0; 3, 4, 6, 7 cambiati per scelta), ogni
   passo sulla tab giusta e sull'elemento giusto (passi 3 e 4 sulla prima card APERTA), «Indietro» spento al primo,
   «Fine» all'ultimo col toast, «Salta» senza toast; gym_tut_v1 = '1' in entrambi i casi; ogni tocco vibra 'tap'; il
   tutorial non scrive sedute. serviArchivio sempre attivo; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS, HAP } from '../../src/costanti.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apri, sedute, toast } from './aiuti.ts';

const ORA = '2026-11-16T18:00:00+01:00';
/** I passi come li vede chi usa l'app: vista (id della <main>), elemento, titolo, testo. */
const PASSI: readonly (readonly [vista: string, sel: string, titolo: string, testo: string])[] = [
  ['view-plan', '#planHead .wkbar', 'La tua scheda', 'Giorni A e B, sei settimane. La settimana in corso si calcola dalla data: la barra accesa è quella di oggi.'],
  ['view-workout', '#dayChips', 'Si comincia', 'Scegli il giorno, poi spunta il riscaldamento: 8\' di aerobico e 7\' di mobilità, col timer già pronto.'],
  ['view-workout', '.ex:not(.chiuso) .serie', 'Le serie', 'Carico e ripetizioni sono già compilati col target della settimana. Toccali per cambiarli col tastierino: «Conferma & Recupera» salva, spunta la serie e fa partire il recupero.'],
  ['view-workout', '.ex:not(.chiuso) .serie .ck', 'Il recupero', 'Spunta la serie e il recupero parte da solo: lo vedi nella barra in basso, con la prossima serie. La ✕ lo chiude se vuoi ripartire subito.'],
  ['view-workout', '.ex.rtbox, .ex:last-of-type', 'Esercizi speciali', 'Serie a MAX: scrivi le ripetizioni fatte, decidono i carichi della settimana dopo. Superset ⇄: i due esercizi di fila, il recupero parte dopo il secondo.'],
  ['view-history', '#histTop .tiles', 'Storico e grafici', 'Volume, costanza, progressione per esercizio e mappa dei muscoli allenati. Tutto si aggiorna da solo.'],
  ['view-history', '#btnExport', 'Backup', 'Il browser può cancellare i dati del sito: esporta ogni tanto un backup, meglio cifrato con la tua passphrase, e lo rimetti a posto con Importa.'],
  ['view-report', '#btnPrint', 'Report per il trainer', 'Scegli il periodo o un singolo allenamento, poi Salva PDF e mandaglielo. Il resoconto lo scrivi nella tab Scheda.'],
];

const tut = (page: Page) => page.locator('#tutHost .tut');

// senza transizioni: l'header che si compatta scorrendo (0,3 s di CSS, in tempo vero e non dell'orologio finto)
// sposterebbe l'elemento dopo la misura, come nella 1.0 (INV-221); qui si prova la posizione calcolata dal tutorial
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

/** Il riquadro acceso sta sull'elemento del passo: margine 8 px, mai oltre i 6 px dal bordo (r.3398–3400). Si
 *  riprova facendo scorrere l'orologio: un ridimensionamento arriva in tempo vero e ridisegna dopo 160 + 120 ms finti. */
async function sullElemento(page: Page, sel: string): Promise<void> {
  const scarto = async (): Promise<number> => {
    const [anello, el] = await Promise.all([tut(page).locator('.ringlight').boundingBox(), page.locator(sel).first().boundingBox()]);
    if (!anello || !el || el.height <= 0) return Infinity;                      // INV-229: mai un rettangolo vuoto
    return Math.max(Math.abs(anello.x - Math.max(6, el.x - 8)), Math.abs(anello.y - Math.max(6, el.y - 8)));
  };
  await expect.poll(async () => {
    const d = await scarto();
    if (d >= 2) await page.clock.runFor(150);
    return d;
  }, { timeout: 5000 }).toBeLessThan(2);
}

test('INV-227/228: parte da solo dopo 900 ms; otto passi, tab ed elementi giusti; Fine → toast e gym_tut_v1', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false });
  await page.clock.runFor(800);
  await expect(tut(page)).toHaveCount(0);
  await page.clock.runFor(600);
  await expect(tut(page)).toBeVisible();
  for (const [i, [vista, sel, titolo, testo]] of PASSI.entries()) {
    await expect(tut(page).locator('.n')).toHaveText(String(i + 1) + ' / 8');
    await expect(tut(page).locator('h4')).toHaveText(titolo);
    await expect(tut(page).locator('.box p')).toHaveText(testo);
    await expect(page.locator('#' + vista)).toHaveClass(/\bon\b/);
    await sullElemento(page, sel);
    if (i === 0) await expect(tut(page).locator('[data-a="tut-indietro"]')).toBeDisabled();
    await expect(tut(page).locator('[data-a="tut-avanti"]')).toHaveText(i === PASSI.length - 1 ? 'Fine' : 'Avanti');
    await tut(page).locator('[data-a="tut-avanti"]').click();
  }
  await expect(tut(page)).toHaveCount(0);
  await expect(toast(page, 'Pronto: buon allenamento 💪')).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.tutorial)).toBe('1');
  const tap = (await registroPiattaforma(page)).vibrazioni.filter((v) => JSON.stringify(v) === JSON.stringify(HAP.tap));
  expect(tap.length).toBeGreaterThanOrEqual(PASSI.length + 1);                   // apertura + un tocco per passo
  expect(await sedute(page)).toEqual([]);                                         // il tutorial non scrive sedute
});

test('INV-228: Indietro torna al passo prima; Salta chiude senza toast e segna gym_tut_v1; poi non riparte, «?» sì', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false });
  await page.clock.runFor(1400);
  await tut(page).locator('[data-a="tut-avanti"]').click();
  await expect(tut(page).locator('.n')).toHaveText('2 / 8');
  await tut(page).locator('[data-a="tut-indietro"]').click();
  await expect(tut(page).locator('.n')).toHaveText('1 / 8');
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
  await expect(toast(page, 'Pronto: buon allenamento 💪')).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.tutorial)).toBe('1');
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(2000);
  await expect(tut(page)).toHaveCount(0);
  await page.locator('#btnHelp').click();
  await page.clock.runFor(400);
  await expect(tut(page).locator('.n')).toHaveText('1 / 8');
});

test('INV-228: al ridimensionamento il passo si ridisegna sull\'elemento', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false });
  await page.clock.runFor(1400);
  await tut(page).locator('[data-a="tut-avanti"]').click();
  await page.clock.runFor(400);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => window.innerWidth === 360);
  await page.clock.runFor(400);
  await sullElemento(page, '#dayChips');
});
