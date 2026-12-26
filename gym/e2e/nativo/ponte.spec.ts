/* E2E del ponte verso l'app Android (contratto del ponte, versione 1). Prima dell'app la pagina riceve un finto
   window.IronHorseNativo (tests/fabbrica/ponte-finto.ts) che registra i messaggi: «pronto» all'avvio, schermo acceso con
   «Inizia», il timer con la scadenza giusta dopo «Fatta», «timer-ferma» con «Sono pronto», la voce alla scadenza viva,
   la riconciliazione dopo una scadenza a pagina nascosta, il backup e il report che passano dal guscio.
   Le API del browser che l'app sostituisce (speechSynthesis, wake lock, vibrate, print, download) sono quelle spiate
   da piattaformaFinta: col ponte devono restare ferme. Scheda 3, giorno A, dati sintetici. */
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { CHIAVI_LS, COSTANTI } from '../../src/costanti.ts';
import { installaPonteFinto, type OpzioniPonteFinto, type PonteFinto } from '../../tests/fabbrica/ponte-finto.ts';
import { impostaVisibilita, registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';
import { apri } from '../strumenti/sala.ts';

const ORA = '2026-12-28T18:00:00+01:00';
type Messaggio = Record<string, unknown>;
type ConPonte = { IronHorseNativo: PonteFinto };

async function avvia(page: Page, o: OpzioniPonteFinto = {}): Promise<void> {
  await page.addInitScript(installaPonteFinto, o);
  await apri(page, ORA);
  await page.evaluate((k) => { localStorage.removeItem(k); }, CHIAVI_LS.elenco);   // la guida è la scelta di partenza
  await page.locator('#dayChips button[data-g="A"]').click();
}

const messaggi = (page: Page): Promise<Messaggio[]> => page.evaluate(() => (window as unknown as ConPonte).IronHorseNativo.messaggi);
const di = async (page: Page, tipo: string): Promise<Messaggio[]> => (await messaggi(page)).filter((m) => m['tipo'] === tipo);
/** L'ultima cosa che il guscio ha saputo del timer: «timer» o «timer-ferma». */
const ultimo = async (page: Page): Promise<Messaggio | undefined> =>
  (await messaggi(page)).filter((m) => m['tipo'] === 'timer' || m['tipo'] === 'timer-ferma').at(-1);
/** Il testo di un messaggio file-*, riletto dal base64 (UTF-8). */
const contenuto = (m: Messaggio | undefined): string => Buffer.from(String(m?.['base64']), 'base64').toString('utf8');

/** «Inizia» apre la guida sul riscaldamento (come in guida.spec.ts: la pagina si lascia ferma prima del tocco). */
async function inizia(page: Page): Promise<Locator> {
  await expect(page.locator('#oggi [data-a="inizia"]')).toBeVisible();
  await page.evaluate(async () => { window.scrollTo(0, 0); await document.fonts.ready; });
  await expect(page.locator('body')).not.toHaveClass(/\bscrolled\b/);
  await page.locator('#oggi [data-a="inizia"]').click();
  const g = page.locator('#guidaHost .guida');
  await expect(g).toHaveAttribute('data-stato', 'riscaldamento');
  return g;
}

/** …e oltre il riscaldamento e l'avvicinamento, sulla prima serie. */
async function allaPrimaSerie(page: Page): Promise<Locator> {
  const g = await inizia(page);
  await g.locator('[data-a="gd-warm-salta"]').click();
  await g.locator('[data-a="gd-rampa-salta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  return g;
}

test('avvio: «pronto» a fine avvio, nessun timer nel guscio, pannello della voce con la prova che parla dal telefono', async ({ page }) => {
  await avvia(page);
  await expect.poll(() => di(page, 'pronto')).toHaveLength(1);
  // dei timer il guscio sa solo che non ce ne sono; «pronto» arriva una volta, ad avvio finito
  expect((await messaggi(page)).map((m) => m['tipo']).filter((t) => t === 'pronto' || String(t).startsWith('timer'))).toEqual(['timer-ferma', 'pronto']);

  await (await inizia(page)).locator('[data-a="gd-elenco"]').click();
  const pannello = page.locator('#hero');
  await expect(pannello.locator('.voce').first()).toContainText('Voce');        // disponibile: lo dice voce-stato
  await pannello.locator('[data-a="voceprova"]').click();
  const voce = (await di(page, 'voce')).at(-1);
  expect(voce).toMatchObject({ volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate });
  expect(String(voce?.['testo'])).toMatch(/^Vai! Vertical leg press, serie 1/);
  await pannello.locator('[data-a="voce"][data-v="media"]').click();
  expect((await di(page, 'voce')).at(-1)).toEqual({ tipo: 'voce', testo: 'Voce media', volume: COSTANTI.voce.media, velocita: COSTANTI.voce.rate });
  expect((await registroPiattaforma(page)).parlato).toEqual([]);                // la sintesi del browser non si tocca
  // sotto «Schermo» non resta la riga del browser («…non ti avviso: te lo dico quando torni»): qui avvisa il guscio
  await expect(pannello.locator('.limite')).toHaveText('Anche a telefono bloccato ti avviso a fine recupero: tieni attive le notifiche di IronHorse.');
});

test('una seduta nella guida: schermo acceso con «Inizia», timer dopo «Fatta», timer-ferma con «Sono pronto», voce alla scadenza viva', async ({ page }) => {
  await avvia(page);
  expect(await di(page, 'schermo')).toEqual([]);
  const g = await allaPrimaSerie(page);
  expect(await di(page, 'schermo')).toEqual([{ tipo: 'schermo', acceso: true }]);

  // «Fatta»: il guscio riceve il recupero con la stessa scadenza che la pagina ha salvato
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await expect(g.locator('[data-z="gd-conto"]')).toHaveText('2:00');
  const salvato = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as { fine: number; id: string }, CHIAVI_LS.timer);
  const adesso = await page.evaluate(() => Date.now());
  const timer = await ultimo(page);
  expect(timer).toMatchObject({
    tipo: 'timer', id: salvato.id + '@' + String(salvato.fine), fine: salvato.fine, tot: 120,
    fineTitolo: 'Recupero finito', volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate,
  });
  expect(salvato.fine - adesso).toBeGreaterThan(115_000);
  expect(salvato.fine - adesso).toBeLessThanOrEqual(120_000);
  expect(String(timer?.['testo'])).toMatch(/^Prossima: Vertical leg press · S2\/5 · /);
  expect(timer?.['fineTesto']).toBe(timer?.['testo']);
  expect(String(timer?.['frase'])).toMatch(/^Vai! Vertical leg press, serie 2, /);

  // titolo e testo sono quelli della Focus Bar: la si guarda dall'elenco, a recupero in corso
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#focus-bar [data-testid="fb-titolo"]')).toHaveText(String(timer?.['titolo']));
  await expect(page.locator('#focus-bar [data-testid="fb-prossima"]')).toHaveText(String(timer?.['testo']));
  await page.locator('#oggi [data-a="guida"]').click();          // «Continua» sta in «Oggi»

  // +15″: un timer nuovo per il guscio; «Sono pronto»: timer-ferma
  await g.locator('[data-a="gd-piu"]').click();
  expect(await ultimo(page)).toMatchObject({ tipo: 'timer', fine: salvato.fine + 15_000, tot: 135 });
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  expect(await ultimo(page)).toEqual({ tipo: 'timer-ferma' });

  // scadenza viva: suono, vibrazione e voce li fa la pagina, ma con gli strumenti del telefono
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  const prima = (await messaggi(page)).length;
  await page.clock.runFor(121_000);
  await expect(g).toHaveAttribute('data-stato', 'serie');
  const dopo = (await messaggi(page)).slice(prima);
  const frasi = dopo.filter((m) => m['tipo'] === 'voce');
  expect(frasi.map((m) => m['testo'])).toEqual(['Dieci secondi', expect.stringMatching(/^Vai! Vertical leg press, serie 3, /)]);
  expect(frasi.at(-1)).toMatchObject({ volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate });
  expect(dopo.filter((m) => m['tipo'] === 'vibra').map((m) => m['schema'])).toContainEqual([220, 110, 220]);
  const ordine = dopo.map((m) => m['tipo']).filter((t) => t === 'timer-esito' || t === 'timer-ferma');
  expect(ordine).toEqual(['timer-esito', 'timer-ferma']);                        // prima si chiede, poi si ferma

  const web = await registroPiattaforma(page);
  expect(web.parlato).toEqual([]);
  expect(web.vibrazioni).toEqual([]);
  expect(web.wakeLock.richieste).toBe(0);
});

test('scadenza a pagina nascosta: se il guscio ha già avvisato, al rientro niente avviso perso né voce in ritardo', async ({ page }) => {
  await avvia(page);
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await impostaVisibilita(page, 'hidden');
  await page.clock.runFor(180_000);
  await page.evaluate(() => { (window as unknown as ConPonte).IronHorseNativo.risposte['timer-esito'] = { ok: true, avvisato: true, alle: Date.now() - 60_000 }; });
  const prima = (await messaggi(page)).length;
  await impostaVisibilita(page, 'visible');
  await expect(g).toHaveAttribute('data-stato', 'serie');
  await expect(g.locator('.gd-quale')).toHaveText('serie 2 di 5');
  await expect(page.locator('#avviso-perso')).toBeHidden();
  const dopo = (await messaggi(page)).slice(prima).map((m) => m['tipo']);
  expect(dopo.filter((t) => t !== 'schermo')).toEqual(['timer-esito', 'timer-ferma']);
});

test('scadenza a pagina nascosta senza avviso del guscio: l\'avviso perso di sempre', async ({ page }) => {
  await avvia(page);
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await g.locator('[data-a="gd-elenco"]').click();
  await impostaVisibilita(page, 'hidden');
  await page.clock.runFor(180_000);
  await impostaVisibilita(page, 'visible');
  await expect(page.locator('#avviso-perso [data-testid="avviso-perso-titolo"]')).toContainText('Recupero finito alle');
});

test('backup in chiaro: va al foglio di condivisione del telefono, intero; nessun download del browser', async ({ page }) => {
  let scaricati = 0;
  page.on('download', () => { scaricati++; });
  page.on('dialog', (d) => { void d.accept(); });
  await avvia(page);
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();
  await g.locator('[data-a="gd-pronto"]').click();
  await g.locator('[data-a="gd-elenco"]').click();
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  await page.locator('#btnExport').click();
  await page.locator('#sheetHost [data-a="backup-chiaro"]').click();
  await expect(page.locator('#toasts')).toContainText('Backup scaricato ✔');
  const file = await di(page, 'file-condividi');
  expect(file).toHaveLength(1);
  expect(file[0]).toMatchObject({ nome: 'ironhorse-backup-2026-12-28.json', mime: 'application/json', titolo: 'ironhorse-backup-2026-12-28.json' });
  const backup = JSON.parse(contenuto(file[0])) as { formato: string; sessioni: { giorno: string; esercizi: Record<string, { fatta: boolean }[]> }[] };
  expect(backup.formato).toBe('ironhorse-backup');
  expect(backup.sessioni).toHaveLength(1);
  expect(backup.sessioni[0]?.esercizi['vertical-leg-press']?.[0]?.fatta).toBe(true);
  expect(await di(page, 'file-salva')).toEqual([]);
  expect(scaricati).toBe(0);
});

test('foglio di condivisione che non si apre: il file va nei Download e l\'app lo dice; il report si stampa dal guscio', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await avvia(page, { risposte: { 'file-condividi': { ok: false, errore: 'interno' } } });
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'seduta');
  await page.locator('#storicoPag [data-a="briefing"]').click();
  await page.locator('#sheetHost [data-a="briefing-scarica"]').click();
  await expect.poll(() => di(page, 'file-salva')).toHaveLength(1);
  const [md] = await di(page, 'file-salva');
  expect(md).toMatchObject({ mime: 'text/markdown' });
  expect(String(md?.['nome'])).toMatch(/\.md$/);
  expect(contenuto(md)).toContain('#');
  // la riga «Su Android il file finisce in Download…» compare solo su un telefono Android (pixel), dove ora è vera
  const android = await page.evaluate(() => /Android/i.test(navigator.userAgent));
  if (android) await expect(page.locator('#sheetHost .briefing-android')).toBeVisible();
  else await expect(page.locator('#sheetHost .briefing-android')).toBeHidden();
  await page.locator('#sheetHost [data-close]').click();

  await page.locator('nav.tabs button[data-v=report]').click();
  await page.locator('#btnPrint').click();
  await expect.poll(() => di(page, 'stampa')).toEqual([{ tipo: 'stampa', nome: 'ironhorse-report-2026-12-28' }]);
  expect((await registroPiattaforma(page)).stampe).toBe(0);
});

test('capacità mancanti: senza «voce», «schermo», «aptica» e «timer» l\'app usa il browser come sempre', async ({ page }) => {
  await avvia(page, { capacita: ['file'] });
  const g = await allaPrimaSerie(page);
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await page.clock.runFor(121_000);
  await expect(g).toHaveAttribute('data-stato', 'serie');
  expect((await messaggi(page)).map((m) => m['tipo'])).toEqual(['pronto']);
  const web = await registroPiattaforma(page);
  expect(web.parlato.at(-1)).toMatch(/^Vai! Vertical leg press, serie 2, /);
  expect(web.vibrazioni).toContainEqual([220, 110, 220]);
  expect(web.wakeLock.richieste).toBeGreaterThan(0);
  await g.locator('[data-a="gd-elenco"]').click();
  await expect(page.locator('#hero .limite')).toHaveText('Se blocchi il telefono, a fine recupero non ti avviso: te lo dico quando torni.');
});
