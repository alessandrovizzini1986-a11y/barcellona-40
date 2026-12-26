/* E2E di ciò che l'app Android ha in più del sito (app/android.ts), col ponte finto: il tasto Indietro che chiude una
   cosa alla volta, le scorciatoie dell'icona, i dati del widget, il foglio del primo avvio con lo storico vuoto, il
   permesso delle notifiche al primo recupero e nel pannello «Schermo», la voce del telefono nel pannello della voce,
   l'avviso di una versione nuova dell'app. Senza ponte, niente di tutto questo. Scheda 3, giorno A, dati sintetici;
   ironhorse/versione.json (la cartella accanto a gym/) è sempre una risposta finta. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { installaPonteFinto } from '../../tests/fabbrica/ponte-finto.ts';
import { CHIAVE_PROVA, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';
import { apri as apriNuovo } from '../integrazione/aiuti.ts';
import { apri, apriCard, card, riga } from '../strumenti/sala.ts';
import { ORA, accessibile, allaPrimaSerie, avvia, di, evento, inizia, type ConPonte } from './aiuti.ts';

const LP = 'vertical-leg-press';
const VERSIONE = /\/ironhorse\/versione\.json$/;
const SENZA_PERMESSO = { risposte: { permessi: { ok: true, notifiche: false, svegliaEsatta: true } } };

const indietro = (page: Page): Promise<boolean> => page.evaluate(() => (window as unknown as { __ihIndietro: () => boolean }).__ihIndietro());
const foglio = (page: Page) => page.locator('#sheetHost .sheet');
const vista = (page: Page, v: 'workout' | 'history') => page.locator('#view-' + v);
const ls = (page: Page, k: string): Promise<string | null> => page.evaluate((x) => localStorage.getItem(x), k);
const widget = async (page: Page) => (await di(page, 'widget')).at(-1);

test.describe('tasto Indietro e scorciatoie', () => {
  test('Indietro chiude il tastierino, poi il foglio, poi la guida; con niente da chiudere risponde false', async ({ page }) => {
    await avvia(page);
    expect(await indietro(page)).toBe(false);

    const g = await allaPrimaSerie(page);
    await g.locator('[data-a="gd-kg"]').click();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    expect(await indietro(page)).toBe(true);
    await expect(page.locator('#cassetto.aperto')).toHaveCount(0);

    await g.locator('[data-a="gd-nota"]').click();
    await expect(foglio(page)).toBeVisible();
    expect(await indietro(page)).toBe(true);
    await expect(foglio(page)).toHaveCount(0);
    await expect(g).toBeVisible();                                   // la guida resta: una cosa alla volta

    expect(await indietro(page)).toBe(true);
    await expect(page.locator('#guidaHost')).toHaveCount(0);
    await expect(page.locator('#oggi [data-a="guida"]')).toBeVisible();   // l'elenco, con «Continua»
    expect(await indietro(page)).toBe(false);                        // la seduta resta aperta: il guscio va in secondo piano
  });

  test('Indietro nello Storico: dalla sottopagina al riepilogo, poi all\'Allenamento, poi false', async ({ page }) => {
    await avvia(page);
    await page.locator('nav.tabs button[data-v=history]').click();
    await apriPaginaStorico(page, 'dati');
    expect(await indietro(page)).toBe(true);
    await expect(page.locator('#storicoHub')).toBeVisible();
    await expect(vista(page, 'history')).toHaveClass(/\bon\b/);
    expect(await indietro(page)).toBe(true);
    await expect(vista(page, 'workout')).toHaveClass(/\bon\b/);
    expect(await indietro(page)).toBe(false);
  });

  test('scorciatoie e widget: «storico» porta allo Storico anche da dentro la guida, «oggi» all\'Allenamento', async ({ page }) => {
    await avvia(page);
    await inizia(page);
    await evento(page, { tipo: 'azione', azione: 'storico' });
    await expect(vista(page, 'history')).toHaveClass(/\bon\b/);
    await expect(page.locator('#guidaHost')).toHaveCount(0);
    await evento(page, { tipo: 'azione', azione: 'oggi' });
    await expect(vista(page, 'workout')).toHaveClass(/\bon\b/);
    await expect(page.locator('#oggi')).toBeInViewport();
  });
});

test('widget: i dati partono all\'avvio, quando la seduta comincia e quando si chiude; mai due volte uguali', async ({ page }) => {
  await avvia(page);
  await expect.poll(() => di(page, 'widget')).toHaveLength(1);
  const primo = await widget(page);
  expect(primo).toMatchObject({ data: '2026-12-28', stella: '0/8', oggi: { sopra: 'Oggi tocca a', titolo: 'Giorno A' }, poi: { sopra: 'Tocca a', titolo: 'Giorno A' } });
  expect((primo?.['oggi'] as { riga: string }).riga).toMatch(/^Settimana \d+ di \d+ · \d+ serie$/);
  // lo stesso giorno, le stesse serie di «Oggi»
  await expect(page.locator('#oggi')).toContainText((primo?.['oggi'] as { riga: string }).riga.replace(/^.* · /, ''));

  const g = await allaPrimaSerie(page);
  await expect.poll(() => widget(page)).toMatchObject({ data: '2026-12-28', oggi: { sopra: 'In corso', titolo: 'Giorno A' } });
  await g.locator('[data-a="gd-fatta"]').click();
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g).toHaveAttribute('data-stato', 'serie');
  expect(await di(page, 'widget')).toHaveLength(2);                  // una serie fatta non cambia ciò che il widget dice

  for (let i = 0; i < 6; i++) {
    if (await g.getAttribute('data-stato') === 'rampa') await g.locator('[data-a="gd-rampa-salta"]').click();
    await g.locator('[data-a="gd-salta"]').click();
  }
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await g.locator('[data-a="gd-chiudi"]').click();
  await expect.poll(() => widget(page)).toMatchObject({
    data: '2026-12-28', stella: '1/8',
    oggi: { sopra: 'Oggi', titolo: 'Per oggi hai finito', riga: 'La prossima volta: giorno B' }, poi: { sopra: 'Tocca a', titolo: 'Giorno B' },
  });
});

test.describe('primo avvio con lo storico vuoto', () => {
  test('«Porta qui il tuo storico» arriva prima del tour; «Comincio da zero» lo chiude e non torna più', async ({ page }) => {
    await page.addInitScript(installaPonteFinto, {});
    await apriNuovo(page, { ora: ORA, tutorialVisto: false, noAuto: false });
    const f = page.locator('#sheetHost .sheet.f3');
    await expect(f.locator('h3')).toHaveText('Porta qui il tuo storico');
    // prima la strada che porta tutto, e dice come farsi il file adesso; il link porta solo ciò che vede il trainer
    await expect(f.locator('.f3-strada b')).toHaveText(['Scegli il file di backup', 'Incolla il link del trainer']);
    await expect(f.locator('.f3-strada span')).toHaveText([
      'Fallo adesso nella IronHorse di prima: Storico → Dati e backup → Esporta backup → In chiaro. Porta tutto.',
      'Quello che hai mandato a Stefano: arrivano solo le sedute chiuse.',
    ]);
    await accessibile(page, '#sheetHost');
    await page.clock.runFor(2000);                                   // il tour (900 ms) non parte sopra il foglio
    await expect(page.locator('#tutHost .tut')).toHaveCount(0);

    await f.locator('[data-a="primo-zero"]').click();
    await expect(f).toHaveCount(0);
    expect(await ls(page, CHIAVI_LS.benvenutoApp)).toBe('1');

    await page.reload();                                             // dall'avvio dopo: niente foglio, e il tour di sempre
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await page.clock.runFor(2000);
    await expect(page.locator('#tutHost .tut')).toBeVisible();
    await expect(foglio(page)).toHaveCount(0);
  });

  test('«Incolla il link del trainer» è il ripristino dal sito di sempre: le sedute arrivano e il widget lo sa', async ({ page, context }) => {
    await page.addInitScript(installaPonteFinto, {});
    await apriNuovo(page, { ora: ORA, noAuto: false });
    await serviArchivio(context, await bustaDiProva({
      formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-12-22T19:00:00.000Z', luoghi: [],
      sessioni: [seduta({ id: '2026-12-21-a', data: '2026-12-21', giorno: 'A', settimana: 4, scheda: 3, esercizi: { [LP]: [S(140, 8)] } }),
        seduta({ id: '2026-12-22-b', data: '2026-12-22', giorno: 'B', settimana: 4, scheda: 3, esercizi: { 'stacchi-rumeni-bilanciere': [S(60, 8)] } })],
    }));
    await page.locator('#sheetHost [data-a="primo-link"]').click();
    await expect(foglio(page)).toContainText('Incolla il link che hai mandato a Stefano, o solo la chiave dopo #k=');
    await foglio(page).locator('[data-campo="chiave"]').fill('https://esempio.test/barcellona-40/gym/trainer.html#k=' + CHIAVE_PROVA);
    await foglio(page).locator('[data-a="chiave-usa"]').click();
    await expect(page.locator('#toasts')).toContainText('Storico ripristinato dal sito: 2 sessioni ✔');
    await expect.poll(() => widget(page)).toMatchObject({ stella: '2/8' });

    await page.reload();                                             // lo storico non è più vuoto: il foglio non torna
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await expect(page.locator('#workoutList')).toBeVisible();
    await expect(foglio(page)).toHaveCount(0);
    expect(await ls(page, CHIAVI_LS.benvenutoApp)).toBeNull();
  });

  test('«Scegli il file di backup» è l\'import di sempre; chiuso senza scegliere, il foglio torna all\'avvio dopo', async ({ page }) => {
    await page.addInitScript(installaPonteFinto, {});
    await apriNuovo(page, { ora: ORA, noAuto: false });
    await page.locator('#sheetHost .sheet.f3').click({ position: { x: 20, y: 20 } });   // un tocco sullo sfondo
    await expect(foglio(page)).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');

    const v1 = statoV3([{ id: '2026-12-21-v1', data: '2026-12-21', giorno: 'A', settimana: 4, chiusa: true, inizio: null, fine: null,
      esercizi: { [LP]: [S(140, 8)] } }]);
    await page.locator('#sheetHost .sheet.f3 input[type="file"]')
      .setInputFiles({ name: 'palestra-backup-2026-12-22.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(v1)) });
    await expect(foglio(page)).toContainText('Dal file: 1 seduta nuova');
    await foglio(page).locator('[data-a="piano-conferma"]').click();
    await expect(page.locator('#toasts')).toContainText('Backup importato ✔');
    await expect(foglio(page)).toHaveCount(0);
  });

  test('con lo storico già sul telefono il foglio non compare', async ({ page }) => {
    await page.addInitScript(installaPonteFinto, {});
    await apriNuovo(page, { ora: ORA, noAuto: false, mirror: statoV3([{ id: '2026-12-21-v1', data: '2026-12-21', giorno: 'A', settimana: 4, chiusa: true,
      inizio: null, fine: null, esercizi: { [LP]: [S(140, 8)] } }]) });
    await expect.poll(() => di(page, 'pronto')).toHaveLength(1);
    await expect(foglio(page)).toHaveCount(0);
  });

  test('dopo un azzeramento (storico vuoto, ma «non ripristinare»): il foglio non ripropone ciò che si è cancellato', async ({ page }) => {
    await page.addInitScript(installaPonteFinto, {});
    await apriNuovo(page, { ora: ORA });                             // gym_noauto, come lo lascia un azzeramento
    await expect.poll(() => di(page, 'pronto')).toHaveLength(1);
    await expect(foglio(page)).toHaveCount(0);
    expect(await ls(page, CHIAVI_LS.benvenutoApp)).toBeNull();
  });
});

test.describe('permesso delle notifiche', () => {
  test('al primo recupero, senza permesso: un foglio breve sopra il recupero che continua; «Attiva» lo chiede al guscio', async ({ page }) => {
    await avvia(page, SENZA_PERMESSO);
    const g = await allaPrimaSerie(page);
    await page.clock.runFor(2000);
    await expect(foglio(page)).toHaveCount(0);                       // mai durante una serie
    expect(await di(page, 'permessi')).toHaveLength(1);              // lo ha chiesto solo il pannello «Schermo», per la sua riga

    await g.locator('[data-a="gd-fatta"]').click();
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    await page.clock.runFor(1500);
    const f = page.locator('#sheetHost .sheet.f3');
    await expect(f.locator('h3')).toHaveText('Ti avviso quando finisce il recupero');
    await expect(f.locator('button')).toHaveText(['Attiva', 'Non ora']);
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    await accessibile(page, '#sheetHost');

    await f.locator('[data-a="notifiche-attiva"]').click();
    await expect(f).toHaveCount(0);
    expect(await di(page, 'chiedi-notifiche')).toHaveLength(1);
    await evento(page, { tipo: 'permessi', notifiche: true, svegliaEsatta: true });
    await expect(page.locator('#toasts')).toContainText('Notifiche attive: a fine recupero ti avviso io');

    await g.locator('[data-a="gd-pronto"]').click();                 // al recupero dopo non se ne riparla
    await g.locator('[data-a="gd-fatta"]').click();
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    await page.clock.runFor(2000);
    await expect(foglio(page)).toHaveCount(0);
    expect(await di(page, 'permessi')).toHaveLength(2);              // il pannello, poi il primo recupero: dal secondo non si chiede più
  });

  test('nella «Modalità trainer» a schermo pieno il foglio si apre sopra, si vede e si tocca', async ({ page }) => {
    await avvia(page, SENZA_PERMESSO);
    await (await inizia(page)).locator('[data-a="gd-elenco"]').click();
    await apriCard(page, LP);
    await card(page, LP).locator('[data-a="focus"]').click();
    const trainer = page.locator('#focusHost .focus');
    await expect(trainer).toBeVisible();
    await trainer.locator('.serie[data-i="0"] [data-a="ck"]').click();   // parte il recupero
    await page.clock.runFor(1500);
    const f = page.locator('#sheetHost .sheet.f3');
    await expect(f.locator('h3')).toHaveText('Ti avviso quando finisce il recupero');
    // sopra la modalità trainer: finito di salire, al centro del bottone c'è il bottone, non lo schermo pieno davanti
    await expect.poll(() => f.locator('[data-a="notifiche-attiva"]').evaluate((b) => {
      const r = b.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b;
    })).toBe(true);
    await f.locator('[data-a="notifiche-attiva"]').click();
    await expect(f).toHaveCount(0);
    expect(await di(page, 'chiedi-notifiche')).toHaveLength(1);
    await expect(trainer).toBeVisible();                             // la modalità trainer resta com'era
  });

  test('«Non ora» resta scritto sul telefono: all\'avvio dopo, un recupero non lo ripropone', async ({ page }) => {
    await avvia(page, SENZA_PERMESSO);
    const g = await allaPrimaSerie(page);
    await g.locator('[data-a="gd-fatta"]').click();
    await page.clock.runFor(1500);
    await page.locator('#sheetHost .sheet.f3 [data-close]').click();
    await expect(foglio(page)).toHaveCount(0);
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    expect(Number(await ls(page, CHIAVI_LS.notificheApp))).toBeGreaterThan(0);

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await apriCard(page, LP);
    const chiesti = (await di(page, 'permessi')).length;
    await riga(page, LP, 1).locator('[data-a="ck"]').click();
    await expect(page.locator('#focus-bar')).toBeVisible();
    await page.clock.runFor(2000);
    await expect(foglio(page)).toHaveCount(0);
    expect(await di(page, 'permessi')).toHaveLength(chiesti);        // il recupero non lo chiede nemmeno al guscio
  });

  test('permesso già dato: nessun foglio', async ({ page }) => {
    await avvia(page);
    const g = await allaPrimaSerie(page);
    await g.locator('[data-a="gd-fatta"]').click();
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    await page.clock.runFor(2000);
    await expect(foglio(page)).toHaveCount(0);
    expect(await di(page, 'permessi')).toHaveLength(2);
    expect(await ls(page, CHIAVI_LS.notificheApp)).toBeNull();
  });

  test('pannello «Schermo»: a notifiche spente la riga lo dice (solo a voce; voce su Off, niente) e «Attiva le notifiche» le chiede', async ({ page }) => {
    await avvia(page, SENZA_PERMESSO);
    await (await inizia(page)).locator('[data-a="gd-elenco"]').click();
    const schermo = page.locator('#hero .schermo');
    await expect(schermo.locator('.limite')).toHaveText('Le notifiche di IronHorse sono spente: a telefono bloccato la fine del recupero te la dico solo a voce.');
    await expect(schermo.locator('[data-a="notifiche"]')).toHaveText('Attiva le notifiche');
    await accessibile(page, '#hero .schermo');
    await page.locator('#hero [data-a="voce"][data-v="off"]').click();
    await expect(schermo.locator('.limite')).toHaveText('Le notifiche di IronHorse sono spente e la voce è su Off: a telefono bloccato a fine recupero non ti avviso.');
    await page.locator('#hero [data-a="voce"][data-v="bassa"]').click();

    await schermo.locator('[data-a="notifiche"]').click();
    expect(await di(page, 'chiedi-notifiche')).toHaveLength(1);
    await evento(page, { tipo: 'permessi', notifiche: true, svegliaEsatta: true });
    await expect(page.locator('#toasts')).toContainText('Notifiche attive: a fine recupero ti avviso io');
    await expect(schermo.locator('.limite')).toHaveText('A telefono bloccato ti avviso alla fine del recupero e della tenuta, non durante EMOM e AMRAP: tieni attive le notifiche di IronHorse.');
    await expect(schermo.locator('[data-a="notifiche"]')).toHaveCount(0);
  });
});

test.describe('la voce del telefono', () => {
  test('motore senza voce italiana: una riga sotto il pannello dice come installarla, e la voce parla lo stesso', async ({ page }) => {
    await avvia(page, { risposte: { 'voce-stato': { ok: true, pronta: true, italiano: false } } });
    await (await inizia(page)).locator('[data-a="gd-elenco"]').click();
    await expect(page.locator('#hero > .limite')).toHaveText('Sul telefono manca la voce italiana: Impostazioni → Sintesi vocale → installa l\'italiano.');
    await expect(page.locator('#hero .voce').first()).toContainText('Voce');
    await page.locator('#hero [data-a="voceprova"]').click();
    expect(await di(page, 'voce')).toHaveLength(1);
    expect((await new AxeBuilder({ page }).include('#hero').analyze()).violations).toEqual([]);
  });

  test('motore che arriva dopo la pagina: il pannello passa da «Suoni» a «Voce» da solo, senza un tocco', async ({ page }) => {
    await avvia(page, { risposte: { 'voce-stato': { ok: true, pronta: false, italiano: false } } });
    await (await inizia(page)).locator('[data-a="gd-elenco"]').click();
    const titolo = page.locator('#hero .voce > span').first();
    await expect(titolo).toHaveText('🔊 Suoni');
    await expect(page.locator('#hero [data-a="voceprova"]')).toHaveCount(0);
    await page.evaluate(() => { (window as unknown as ConPonte).IronHorseNativo.risposte['voce-stato'] = { ok: true, pronta: true, italiano: true }; });
    await page.clock.runFor(1100);
    await expect(titolo).toHaveText('🔊 Voce');
    await expect(page.locator('#hero [data-a="voceprova"]')).toBeVisible();
    await expect(page.locator('#hero > .limite')).toHaveCount(0);
  });
});

test.describe('versione nuova dell\'app', () => {
  const FILE = 'https://esempio.test/barcellona-40/ironhorse/ironhorse-1.1.apk';
  const rispondi = async (page: Page, r: { status?: number; json?: object }): Promise<void> => { await page.route(VERSIONE, (route) => route.fulfill(r)); };

  test('versione.json più nuovo: un avviso discreto sopra la barra; «Scarica» fa aprire il file al telefono', async ({ page, baseURL }) => {
    await rispondi(page, { json: { codice: 2, nome: '1.1', url: FILE, note: 'Widget più leggibile' } });
    const letto = page.waitForRequest(VERSIONE);
    await avvia(page);
    // accanto a gym/, non dentro: fuori dalla base del service worker
    expect((await letto).url()).toBe(new URL('../ironhorse/versione.json', baseURL).href);
    const a = page.locator('#avviso-app');
    await expect(a.locator('b')).toHaveText('C\'è una versione nuova dell\'app');
    await expect(a.locator('span')).toHaveText('1.1 · Widget più leggibile');
    await expect(foglio(page)).toHaveCount(0);                       // non è un foglio: l'app sotto si usa
    await accessibile(page, '#avviso-app');
    expect(await di(page, 'apri')).toEqual([]);

    await a.locator('[data-a="app-scarica"]').click();
    expect(await di(page, 'apri')).toEqual([{ tipo: 'apri', url: FILE }]);
    await expect(a).toHaveCount(0);
  });

  test('✕ chiude l\'avviso senza aprire nulla', async ({ page }) => {
    await rispondi(page, { json: { codice: 2, nome: '1.1', url: FILE, note: '' } });
    await avvia(page);
    const a = page.locator('#avviso-app');
    await expect(a.locator('span')).toHaveText('1.1');
    // «↑» (torna su) sale sopra l'avviso, come fa con la Focus Bar: non gli resta sotto
    await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); });
    await expect(page.locator('#btnSu')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const fondo = (document.getElementById('btnSu') as HTMLElement).getBoundingClientRect().bottom;
      return fondo <= (document.getElementById('avviso-app') as HTMLElement).getBoundingClientRect().top;
    })).toBe(true);
    await a.locator('[data-a="app-dopo"]').click();
    await expect(a).toHaveCount(0);
    expect(await di(page, 'apri')).toEqual([]);
  });

  test('se il telefono non riesce ad aprire il download l\'app lo dice, e l\'avviso resta', async ({ page }) => {
    await rispondi(page, { json: { codice: 2, nome: '1.1', url: FILE, note: '' } });
    await avvia(page, { risposte: { apri: { ok: false, errore: 'interno' } } });
    const a = page.locator('#avviso-app');
    await a.locator('[data-a="app-scarica"]').click();
    await expect(page.locator('#toasts')).toContainText('Non riesco ad aprire il download: riprova fra poco.');
    await expect(a).toBeVisible();
  });

  test('durante la seduta l\'avviso lascia il posto alla Focus Bar', async ({ page }) => {
    await rispondi(page, { json: { codice: 2, nome: '1.1', url: FILE, note: '' } });
    await avvia(page);
    const a = page.locator('#avviso-app');
    await expect(a).toBeVisible();
    const g = await allaPrimaSerie(page);
    await g.locator('[data-a="gd-fatta"]').click();
    await g.locator('[data-a="gd-elenco"]').click();
    await expect(page.locator('#focus-bar')).toBeVisible();
    await expect(a).toBeHidden();
  });

  for (const [nome, r] of [['assente (404)', { status: 404 }], ['non più nuovo', { json: { codice: 1, nome: '1.0', url: FILE, note: '' } }]] as const) {
    test('versione.json ' + nome + ': nessun avviso', async ({ page }) => {
      await rispondi(page, r);
      const letto = page.waitForResponse(VERSIONE);
      await avvia(page);
      await letto;
      await expect.poll(() => di(page, 'pronto')).toHaveLength(1);
      await expect(page.locator('#avviso-app')).toHaveCount(0);
    });
  }
});

test('nella sezione Dati la versione dell\'app Android, accanto a quella del sito', async ({ page }) => {
  await avvia(page);
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  await expect(page.locator('[data-testid="versione-android"]')).toHaveText('App Android: 1.0-finto');
});

test('nel browser, senza ponte: niente tasto Indietro, niente foglio, versione.json non si legge', async ({ page }) => {
  let letture = 0;
  await page.route(VERSIONE, (route) => { letture++; return route.fulfill({ status: 404 }); });
  await apri(page, ORA);
  await page.clock.runFor(2000);
  expect(await page.evaluate(() => '__ihIndietro' in window)).toBe(false);
  await expect(foglio(page)).toHaveCount(0);
  await page.locator('nav.tabs button[data-v=history]').click();
  await apriPaginaStorico(page, 'dati');
  await expect(page.locator('[data-testid="versione-app"]')).toBeVisible();
  await expect(page.locator('[data-testid="versione-android"]')).toHaveCount(0);
  expect(letture).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('gym_app_')))).toEqual([]);
});
