/* Spotlight Tour lato trainer (D-T3…D-T6, D-T8, D-T9; SPEC-TOUR §3.2, §4.2, §6.2; CRITICA G1, G3, M2d, M6). Su
   trainer.html#k= e su index.html?trainer(=report)#k= con l'archivio sintetico servito: parte da solo una volta, 900 ms
   dopo il primo caricamento, anche con la chiave errata; sei passi su Storico e Report (il 4° è la novità «Settimana per
   esercizio», chiesta da Stefano), ognuno col buco esatto sul
   bersaglio vero e la card dentro la zona utile; Avanti, Indietro, cambio di tab, «Chiudi Tour», Salta, Esc, frecce;
   le uniche scritture della vista trainer sono tour_trainer_v2_done e tour_trainer_novita_hub_done = '1', solo alla
   chiusura, e IndexedDB resta vuoto (D-T3); chi aveva già visto il tour riceve una volta la novità (riepilogo dello Storico e passo 4);
   dopo un reload non riparte, il «?» (visibile, D-T5) lo riapre; un tocco nel buco non fa partire nulla; un hashchange a
   tour aperto rifà il passo coi dati (M6); testi in 3 righe a 360 px e buco anche in orizzontale. serviArchivio sempre
   attivo (C-11); orologio prima di goto; dati sintetici. Gli E2E non importano src/app: i testi sono copiati qui. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS, HAP } from '../../src/costanti.ts';
import { CHIAVE_PROVA, RE_ARCHIVIO, bustaDiProva, serviArchivio } from '../aiuti/busta-node.ts';
import { databasi } from '../aiuti/dati.ts';
import { S, seduta } from '../aiuti/fixture.ts';
import { piattaformaFinta, registroPiattaforma } from '../aiuti/piattaforma.ts';

const ORA = '2026-11-20T18:00:00+01:00';
const ALTRA = 'ChiaveSbagliata2026abc';
/** I passi come li vede il trainer: vista, bersaglio atteso con le due sedute, titolo, testo con dati, testo senza dati. */
const PASSI: readonly (readonly [vista: string, bersaglio: string, titolo: string, testo: string, senza: string | null])[] = [
  ['view-history', '[data-testid="banner-trainer"]', 'Vista trainer: sola lettura',
    'Qui guardi gli allenamenti che Alessandro ha pubblicato: niente si modifica né si cancella. Il tour lo riapri dal «?» in alto.',
    'Qui vedrai gli allenamenti che Alessandro pubblica: niente si modifica né si cancella. Il tour lo riapri dal «?» in alto.'],
  ['view-history', '[data-testid="banner-trainer"] > span', 'La chiave è nel link',
    'Niente password né file: lo storico arriva cifrato e lo apre la chiave in fondo al link (#k=…). Se non si apre, qui leggi perché.', null],
  ['view-history', '#storicoHub [data-p="seduta"]', 'Colpo d\'occhio e stalli',
    'L\'anello è la % di serie a target dell\'ultima seduta. Tocca la card: esito e RIR per esercizio, stallo e fatica.',
    'Qui comparirà l\'ultima seduta a colpo d\'occhio: % a target, serie e volume. Per ora non c\'è nulla di pubblicato.'],
  ['view-history', '#storicoHub [data-p="scheda"]', 'Novità, su tua richiesta',
    'Come hai chiesto: tocca la card della scheda per le 6 settimane affiancate di ogni esercizio, o «Settimana» per una.',
    'Come hai chiesto: con le sedute pubblicate qui vedi una riga per esercizio, settimana per settimana.'],
  ['view-history', '#storicoHub [data-p="muscoli"]', 'Muscoli e progressione',
    'Serie a settimana per muscolo. Tocca la card per la mappa: un muscolo mostra gli esercizi. In «Progressi» il grafico.',
    'Quando arrivano le serie, la figura si colora muscolo per muscolo: serie a settimana, 7\u00a0giorni o media 4\u00a0settimane.'],
  ['view-report', '#view-report .noprint', 'Report e PDF',
    'Qui leggi la scheda: target contro eseguito, settimana per settimana. Scegli periodo o allenamento, poi «Salva PDF».',
    'Con le sedute pubblicate qui leggi target contro eseguito. Scegli periodo o singolo allenamento, poi «Salva PDF».'],
];
/** Il primo passo della novità (solo nel percorso novita-trainer): lo Storico in riepilogo. Poi viene PASSI[3]. */
const RIEPILOGO = ['view-history', '#storicoHub [data-p="seduta"]', 'Storico in riepilogo',
  'Niente più pagine lunghe: ogni card riassume, toccala per il dettaglio. «‹ Storico» o il tasto indietro per tornare.'] as const;

function archivio(sessioni = true): object {
  return {
    formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z', luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }],
    sessioni: sessioni ? [
      seduta({ id: '2026-11-03-t1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
      seduta({ id: '2026-11-05-t2', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
    ] : [],
  };
}

/** Apre la vista trainer (trainer.html#… reindirizza a index.html?trainer…#…) e aspetta la fine dell'avvio. */
async function apri(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForURL(/index\.html\?trainer/);
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
}

const tut = (page: Page) => page.locator('#tutHost .tut');
const avanti = (page: Page) => tut(page).locator('[data-a="tut-avanti"]');
const voci = (page: Page): Promise<[string, string][]> =>
  page.evaluate(() => (Object.entries(localStorage) as [string, string][]).sort((a, b) => a[0].localeCompare(b[0])));
/** Chiusura del tour intero: le due chiavi del trainer, in ordine alfabetico. */
const FINE: [string, string][] = [[CHIAVI_LS.novitaTrainer, '1'], [CHIAVI_LS.tourTrainer, '1']];
const N = PASSI.length;

test.beforeEach(async ({ context, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await piattaformaFinta(page);
  await serviArchivio(context, await bustaDiProva(archivio()));
  await page.clock.install({ time: new Date(ORA) });                   // prima di ogni goto, una volta sola
});

/** Fa scorrere l'orologio finto finché la card del passo n è pronta. */
async function passo(page: Page, n: number, di = N): Promise<void> {
  const atteso = String(n) + ' / ' + String(di);
  await expect.poll(async () => {
    const t = await page.evaluate(() => (document.querySelector('#tutHost .tut.pronto') ? document.querySelector('#tutHost .tut-n')?.textContent ?? '' : ''));
    if (t !== atteso) await page.clock.runFor(100);
    return t;
  }, { timeout: 10_000 }).toBe(atteso);
}

/** '' se l'anello è una fetta verticale del bersaglio gonfiato di 8 px (stretto a [6, larghezza − 6]); altrimenti perché no.
 *  Con data-unione il bersaglio è l'unione dei due elementi (come in tour-atleta.spec.ts). */
function scartoBersaglio(page: Page, sel: string): Promise<string> {
  return page.evaluate((sel) => {
    const r = document.querySelector<HTMLElement>('#tutHost .tut');
    if (!r?.classList.contains('pronto')) return 'tour non pronto';
    if (r.dataset['bersaglio'] !== sel) return 'bersaglio «' + (r.dataset['bersaglio'] ?? '') + '»';
    const an = r.querySelector<HTMLElement>('.tut-anello');
    const el = document.querySelector(sel);
    if (!an || an.hidden || !el) return 'anello nascosto o bersaglio assente';
    const b = el.getBoundingClientRect(), a = an.getBoundingClientRect(), vw = r.getBoundingClientRect().width;
    let { top, bottom, left, right } = b;
    const u = r.dataset['unione'] ? document.querySelector(r.dataset['unione']) : null;
    if (u) {
      const q = u.getBoundingClientRect();
      top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); left = Math.min(left, q.left); right = Math.max(right, q.right);
    }
    const sx = Math.max(6, left - 8), dx = Math.min(vw - 6, right + 8);
    if (Math.abs(a.left - sx) > 2 || Math.abs(a.right - dx) > 2) return `lati ${String(a.left)}–${String(a.right)}, attesi ${String(sx)}–${String(dx)}`;
    if (a.top < top - 9 || a.bottom > bottom + 9) return `anello ${String(a.top)}–${String(a.bottom)} fuori da ${String(top)}–${String(bottom)}`;
    if (a.height < 24) return 'anello alto ' + String(a.height);
    return '';
  }, sel);
}
const sulBersaglio = async (page: Page, sel: string): Promise<void> => {
  await expect.poll(async () => {
    const d = await scartoBersaglio(page, sel);
    if (d) await page.clock.runFor(150);
    return d;
  }, { timeout: 8000 }).toBe('');
};

/** '' se la card sta nello schermo, sopra la nav e mai sopra il buco. */
function scartoCard(page: Page): Promise<string> {
  return page.evaluate(() => {
    const card = document.querySelector('#tutHost .tut-card');
    if (!card) return 'nessuna card';
    const c = card.getBoundingClientRect();
    if (c.top < -0.5 || c.bottom > window.innerHeight + 0.5) return `fuori dallo schermo ${String(c.top)}–${String(c.bottom)}`;
    const nav = document.querySelector('nav.tabs')?.getBoundingClientRect();
    if (nav && nav.height > 0 && c.bottom > nav.top + 0.5) return 'sulla nav';
    const an = document.querySelector<HTMLElement>('#tutHost .tut-anello');
    if (an && !an.hidden) {
      const a = an.getBoundingClientRect();
      if (c.top < a.bottom - 0.5 && a.top < c.bottom - 0.5) return 'card sul buco';
    }
    return '';
  });
}
const cardDentro = async (page: Page, n: number): Promise<void> => { expect(await scartoCard(page), 'passo ' + String(n)).toBe(''); };

/** CRITICA G1: a passo pronto lo scorrimento resta fermo (la testata non oscilla fra compatta e aperta). Tempo vero. */
async function fermo(page: Page): Promise<void> {
  const y: number[] = [];
  for (let k = 0; k < 10; k++) {
    y.push(await page.evaluate(() => window.scrollY));
    await page.waitForTimeout(20);
  }
  expect(new Set(y).size, 'scrollY ' + y.join(',')).toBe(1);
}

test('trainer.html#k=: parte da solo dopo 900 ms; 6 passi con Avanti e Indietro, tab e bersagli giusti; «Chiudi Tour» scrive solo le chiavi del trainer (D-T3)', async ({ page }) => {
  // l'orologio finto scorre anche da solo: l'istante della partenza si misura nella pagina, contro data-ih-avvio
  await page.addInitScript(() => {
    const w = window as unknown as { __avvio: number | null; __tour: number | null };
    w.__avvio = null;
    w.__tour = null;
    new MutationObserver(() => {
      if (w.__avvio === null && document.documentElement.dataset['ihAvvio'] === 'ok') w.__avvio = Date.now();
      if (w.__tour === null && document.querySelector('#tutHost .tut')) w.__tour = Date.now();
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
  await expect(page.locator('#sessList details.sess')).toHaveCount(2);
  await page.clock.runFor(1400);
  await passo(page, 1);
  const [avvio, partito] = await page.evaluate(() => {
    const w = window as unknown as { __avvio: number | null; __tour: number | null };
    return [w.__avvio ?? NaN, w.__tour ?? NaN];
  });
  expect(partito - avvio).toBeGreaterThanOrEqual(800);       // COSTANTI.tutorial.avvioMs = 900, armato poco prima di «ok»
  expect(partito - avvio).toBeLessThanOrEqual(1000);
  await expect(tut(page)).toHaveAttribute('data-percorso', 'trainer');
  const giro = async (n: number): Promise<void> => {
    const [vista, sel, titolo, testo] = PASSI[n - 1]!;
    await passo(page, n);
    await expect(tut(page).locator('.tut-titolo')).toHaveText(titolo);
    await expect(tut(page).locator('.tut-testo')).toHaveText(testo);
    await expect(page.locator('#' + vista)).toHaveClass(/\bon\b/);
    await sulBersaglio(page, sel);
    await cardDentro(page, n);
    await fermo(page);
    expect(await voci(page), 'passo ' + String(n)).toEqual([]);   // D-T3: nulla prima della chiusura
    await expect(avanti(page)).toHaveText(n === N ? 'Chiudi Tour' : 'Avanti');
  };
  await giro(1);
  await expect(tut(page).locator('[data-a="tut-indietro"]')).toBeDisabled();
  await avanti(page).click();
  await giro(2);
  await tut(page).locator('[data-a="tut-indietro"]').click();
  await giro(1);
  for (let n = 2; n <= N; n++) { await avanti(page).click(); await giro(n); }
  await tut(page).locator('[data-a="tut-indietro"]').click();       // dal Report si torna allo Storico
  await giro(N - 1);
  await avanti(page).click();
  await giro(N);
  await avanti(page).click();
  await expect(tut(page)).toHaveCount(0);
  expect(await voci(page)).toEqual(FINE);
  expect(await databasi(page)).toEqual([]);
  await expect(page.locator('#view-history')).toHaveClass(/\bon\b/);  // si torna dove si era
  await expect(page.locator('#toasts .toast')).toHaveCount(0);        // niente toast di fine per il trainer
  const v = (await registroPiattaforma(page)).vibrazioni.map((x) => JSON.stringify(x));
  expect(v.filter((x) => x === JSON.stringify(HAP.step)).length).toBeGreaterThanOrEqual(8);
  expect(v.filter((x) => x === JSON.stringify(HAP.obiettivo))).toHaveLength(1);
});

test('index.html?trainer=report#k=: il passo 1 porta allo Storico, Salta torna al Report; solo la chiave, IndexedDB vuoto', async ({ page }) => {
  await apri(page, 'index.html?trainer=report#k=' + CHIAVE_PROVA);
  await expect(page.locator('#view-report')).toHaveClass(/\bon\b/);
  await page.clock.runFor(1400);
  await passo(page, 1);
  await expect(page.locator('#view-history')).toHaveClass(/\bon\b/);
  await sulBersaglio(page, PASSI[0]![1]);
  await avanti(page).click();
  await passo(page, 2);
  expect(await voci(page)).toEqual([]);
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
  await expect(page.locator('#view-report')).toHaveClass(/\bon\b/);
  expect(await voci(page)).toEqual(FINE);
  expect(await databasi(page)).toEqual([]);
});

test('chiave errata: il tour parte lo stesso e spiega l\'errore; testi «senza dati»; hashchange alla chiave giusta rifà il passo coi dati (CRITICA M6)', async ({ page }) => {
  await apri(page, 'trainer.html#k=' + ALTRA);
  await expect(page.locator('[data-testid="errore-trainer"]')).toBeVisible();
  await page.clock.runFor(1400);
  await passo(page, 1);
  await sulBersaglio(page, PASSI[0]![1]);
  await expect(tut(page).locator('.tut-testo')).toHaveText(PASSI[0]![4]!);   // niente allenamenti promessi sull'errore
  await avanti(page).click();
  await passo(page, 2);
  await sulBersaglio(page, '[data-testid="errore-trainer"]');
  await cardDentro(page, 2);
  await fermo(page);
  await avanti(page).click();
  await passo(page, 3);
  await sulBersaglio(page, PASSI[2]![1]);
  await expect(tut(page).locator('.tut-testo')).toHaveText(PASSI[2]![4]!);
  await cardDentro(page, 3);
  await fermo(page);
  await page.evaluate((k) => { location.hash = 'k=' + k; }, CHIAVE_PROVA);
  await expect.poll(async () => {
    await page.clock.runFor(100);
    return tut(page).locator('.tut-testo').textContent();
  }, { timeout: 10_000 }).toBe(PASSI[2]![3]);
  await passo(page, 3);
  await sulBersaglio(page, PASSI[2]![1]);
  await cardDentro(page, 3);
  await fermo(page);
  expect(await voci(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(tut(page)).toHaveCount(0);
  expect(await voci(page)).toEqual(FINE);
  expect(await databasi(page)).toEqual([]);
});

test('archivio pubblicato ma vuoto: passi 3–6 coi testi «senza dati», sempre col buco', async ({ page, context }) => {
  await serviArchivio(context, await bustaDiProva(archivio(false)));
  await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
  await expect(page.locator('[data-testid="banner-trainer"]')).toContainText('Nessuno storico pubblicato per ora.');
  await page.clock.runFor(1400);
  for (let n = 1; n <= N; n++) {
    await passo(page, n);
    const [, , titolo, testo, senza] = PASSI[n - 1]!;
    await expect(tut(page).locator('.tut-titolo')).toHaveText(titolo);
    await expect(tut(page).locator('.tut-testo')).toHaveText(senza ?? testo);
    await sulBersaglio(page, PASSI[n - 1]![1]);
    await cardDentro(page, n);
    if (n < N) await avanti(page).click();
  }
  await avanti(page).click();
  await expect(tut(page)).toHaveCount(0);
  expect(await voci(page)).toEqual(FINE);
});

test('D-T5: il «?» si vede in vista trainer (44×44, «Tour guidato») e riapre il tour; dopo un reload non riparte da solo; Esc, frecce, Tab e fuoco', async ({ page }) => {
  await apri(page, 'index.html?trainer#k=' + CHIAVE_PROVA);
  const aiuto = page.locator('#btnHelp');
  await expect(aiuto).toBeVisible();
  await expect(aiuto).toHaveAttribute('aria-label', 'Tour guidato');   // D-T5b
  await expect(aiuto).toHaveClass(/\bnoshare\b/);                       // classe invariata (D-T5)
  const r = await aiuto.boundingBox();
  expect(r && r.width >= 44 && r.height >= 44).toBe(true);
  await page.clock.runFor(1400);
  await passo(page, 1);
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
  expect(await voci(page)).toEqual(FINE);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(2000);
  await expect(tut(page)).toHaveCount(0);
  await aiuto.click();
  await passo(page, 1);
  await expect(tut(page).locator('.tut-card')).toBeFocused();
  await expect(tut(page).locator('.tut-card')).toHaveAttribute('role', 'dialog');
  await page.keyboard.press('ArrowRight');
  await passo(page, 2);
  await page.keyboard.press('ArrowRight');
  await passo(page, 3);
  await page.keyboard.press('ArrowLeft');
  await passo(page, 2);
  await expect(tut(page).locator('.tut-annuncio')).toHaveText('Passo 2 di 6: La chiave è nel link');
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.tut-card') !== null)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(tut(page)).toHaveCount(0);
  await expect(aiuto).toBeFocused();
  expect(await voci(page)).toEqual(FINE);
  expect(await databasi(page)).toEqual([]);
});

test('tour già visto: parte una volta la novità in due passi (riepilogo, poi la card della scheda); «Chiudi» scrive la sua chiave e non riparte', async ({ page }) => {
  await page.addInitScript((k) => { if (!sessionStorage.getItem('giro')) { localStorage.setItem(k, '1'); sessionStorage.setItem('giro', '1'); } },
    CHIAVI_LS.tourTrainer);
  await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
  await page.clock.runFor(1400);
  const giro = async (n: number, [vista, sel, titolo, testo]: readonly [string, string, string, string, ...unknown[]]): Promise<void> => {
    await passo(page, n, 2);
    await expect(tut(page)).toHaveAttribute('data-percorso', 'novita-trainer');
    await expect(tut(page).locator('.tut-titolo')).toHaveText(titolo);
    await expect(tut(page).locator('.tut-testo')).toHaveText(testo);
    await expect(page.locator('#' + vista)).toHaveClass(/\bon\b/);
    await sulBersaglio(page, sel);
    await cardDentro(page, n);
    await fermo(page);
    expect(await voci(page), 'passo ' + String(n)).toEqual([[CHIAVI_LS.tourTrainer, '1']]);   // la novità non scrive prima della chiusura
    await expect(avanti(page)).toHaveText(n === 2 ? 'Chiudi' : 'Avanti');
  };
  await giro(1, RIEPILOGO);
  await expect(tut(page).locator('[data-a="tut-indietro"]')).toBeDisabled();
  await avanti(page).click();
  await giro(2, PASSI[3]!);
  await tut(page).locator('[data-a="tut-indietro"]').click();
  await giro(1, RIEPILOGO);
  await avanti(page).click();
  await giro(2, PASSI[3]!);
  await avanti(page).click();
  await expect(tut(page)).toHaveCount(0);
  expect(await voci(page)).toEqual(FINE);
  expect(await databasi(page)).toEqual([]);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(2000);
  await expect(tut(page)).toHaveCount(0);
});

test('D-T8: un tocco nel buco non fa partire nulla (con la chiave errata, «Riprova» sotto il buco non ricarica)', async ({ page }) => {
  let richieste = 0;
  page.on('request', (q) => { const u = new URL(q.url()); if (u.hostname !== 'api.github.com' && RE_ARCHIVIO.test(u.pathname)) richieste++; });
  await apri(page, 'trainer.html#k=' + ALTRA);
  await expect(page.locator('[data-a="trainer-riprova"]')).toBeVisible();
  await page.clock.runFor(1400);
  await passo(page, 1);
  await avanti(page).click();
  await passo(page, 2);
  await sulBersaglio(page, '[data-testid="errore-trainer"]');
  const prima = richieste;
  const b = await page.locator('[data-a="trainer-riprova"]').boundingBox();
  const a = await tut(page).locator('.tut-anello').boundingBox();
  if (!b || !a) throw new Error('manca Riprova o l\'anello');
  // «Riprova» sta appena sotto il riquadro d'errore: si tocca nel buco e poi sul bottone (coperto dal velo)
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.clock.runFor(1000);
  expect(prima).toBeGreaterThan(0);
  expect(richieste).toBe(prima);
  await expect(tut(page).locator('.tut-n')).toHaveText('2 / 6');
  expect(await voci(page)).toEqual([]);
  // controprova: a tour chiuso lo stesso tocco su «Riprova» ricarica davvero
  await page.keyboard.press('Escape');
  await expect(tut(page)).toHaveCount(0);
  await page.locator('[data-a="trainer-riprova"]').click();
  await expect.poll(() => richieste).toBe(prima + 1);
});

test('D-T8, CRITICA G3: ridimensionamento e orizzontale, il passo si riallinea e il buco resta', async ({ page }) => {
  await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
  await page.clock.runFor(1400);
  for (let n = 1; n <= 3; n++) { await passo(page, n); if (n < 3) await avanti(page).click(); }
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => window.innerWidth === 360);
  await sulBersaglio(page, PASSI[2]![1]);
  await expect.poll(async () => { await page.clock.runFor(150); return scartoCard(page); }).toBe('');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => window.innerWidth === 844);
  await sulBersaglio(page, PASSI[2]![1]);
  await expect.poll(async () => { await page.clock.runFor(150); return scartoCard(page); }).toBe('');
  await fermo(page);
});

/** Righe di testo e titolo della card, bottoni sotto i 44 px, «Avanti» che trabocca. */
const misura = (page: Page): Promise<{ testo: number; titolo: number; piccoli: number; trabocca: boolean }> => page.evaluate(() => {
  const righe = (sel: string): number => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight) : 99;
  };
  const b = Array.from(document.querySelectorAll('#tutHost .tut-card button')).map((x) => x.getBoundingClientRect());
  const av = document.querySelector('#tutHost [data-a="tut-avanti"]');
  return { testo: righe('#tutHost .tut-testo'), titolo: righe('#tutHost .tut-titolo'),
    piccoli: b.filter((r) => r.width < 44 || r.height < 44).length, trabocca: av ? av.scrollWidth > av.clientWidth : true };
});

test.describe('a 360×640', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('D-T6: testi in 3 righe al massimo, titoli in una, «Chiudi Tour» non va a capo; bottoni da 44 px; card dentro la zona', async ({ page }) => {
    await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
    await page.clock.runFor(1400);
    for (let n = 1; n <= N; n++) {
      await passo(page, n);
      const m = await misura(page);
      expect(m.testo, 'passo ' + String(n)).toBeLessThanOrEqual(3.05);
      expect(m.titolo, 'passo ' + String(n)).toBeLessThanOrEqual(1.05);
      expect(m.piccoli, 'passo ' + String(n)).toBe(0);
      expect(m.trabocca, 'passo ' + String(n)).toBe(false);
      await sulBersaglio(page, PASSI[n - 1]![1]);
      await cardDentro(page, n);
      await fermo(page);
      if (n < N) await avanti(page).click();
    }
    await expect(avanti(page)).toHaveText('Chiudi Tour');
  });

  test('D-T6: novità in 3 righe al massimo, titoli in una, «Chiudi» non va a capo; bottoni da 44 px; card dentro la zona', async ({ page }) => {
    await page.addInitScript((k) => { localStorage.setItem(k, '1'); }, CHIAVI_LS.tourTrainer);
    await apri(page, 'trainer.html#k=' + CHIAVE_PROVA);
    await page.clock.runFor(1400);
    for (const [i, [, sel]] of [RIEPILOGO, PASSI[3]!].entries()) {
      const n = i + 1;
      await passo(page, n, 2);
      const m = await misura(page);
      expect(m.testo, 'passo ' + String(n)).toBeLessThanOrEqual(3.05);
      expect(m.titolo, 'passo ' + String(n)).toBeLessThanOrEqual(1.05);
      expect(m.piccoli, 'passo ' + String(n)).toBe(0);
      expect(m.trabocca, 'passo ' + String(n)).toBe(false);
      await sulBersaglio(page, sel);
      await cardDentro(page, n);
      await fermo(page);
      if (n === 1) await avanti(page).click();
    }
    await expect(avanti(page)).toHaveText('Chiudi');
  });
});
