/* Spotlight Tour lato atleta (D-T1: il tour sostituisce INV-227…229 e questo file prende il posto di tutorial.spec.ts).
   Parte da solo una volta, 900 ms dopo l'avvio (D-T4), mai con una seduta aperta con serie spuntate; otto passi, ognuno
   sulla tab giusta e col buco esatto sul bersaglio vero (CRITICA G2: anche quando è un'unione), la card mai fuori dalla
   zona utile né sopra il buco, nav o Focus Bar; Indietro, Salta, Esc, frecce e Tab (D-T9); «Inizia a spingere» scrive
   tour_athlete_v2_done e gym_tut_v1 (D-T2) col toast; il «?» lo riapre (D-T5); il tour non scrive mai dati (D-T8), anche
   toccando nel buco o col cassetto aperto prima (CRITICA M7); ridimensionamento e rotazione (D-T8, CRITICA G3); testi
   in 3 righe a 360 px (D-T6); niente oscillazioni della testata (CRITICA G1). serviArchivio sempre attivo; dati
   sintetici. Gli E2E non importano src/app: i testi del percorso sono copiati qui. */
import { expect, test, type Page } from '@playwright/test';
import { CHIAVI_LS, HAP } from '../../src/costanti.ts';
import { databasi, leggiIDB } from '../aiuti/dati.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { apri, riga, toast } from './aiuti.ts';

const ORA = '2026-11-16T18:00:00+01:00';
const APERTA = '#workoutList article.ex:not(.chiuso)';
/** I passi come li vede chi usa l'app: vista (id della <main>), bersaglio atteso con dati(), titolo, testo. */
const PASSI: readonly (readonly [vista: string, bersaglio: string, titolo: string, testo: string])[] = [
  ['view-workout', '#oggi .og-titolo', 'Benvenuto in IronHorse 2.0',
    'L\'anello si riempie a ogni serie spuntata, con serie, volume e durata. Scheda e settimana le calcola l\'app dalla data.'],
  ['view-workout', '#oggi [data-a="inizia"]', 'Avvio seduta, zero fantasmi',
    'Guardare non salva niente: la seduta nasce con «▶\u00a0Inizia l\'allenamento» o al primo tocco che segna qualcosa.'],
  ['view-workout', APERTA + ' .serie.next', 'Il tastierino da sala',
    'Tocca il carico: virgola, rapidi come +1,25 / +2,5 e «±\u00a0Assist.» sugli assistiti. «Conferma & Recupera» spunta e avvia il recupero.'],
  ['view-workout', APERTA + ' [data-testid^="rampa-"]', 'Rampa e dischi',
    'La rampa propone serie di avvicinamento fuori da volume e record. Sugli attrezzi a dischi, 🧮\u00a0Dischi dice cosa caricare per lato.'],
  ['view-workout', '', 'Focus Bar e schermo acceso',
    'In recupero la barra in basso conta il tempo: −15, +15, ✕ e prossima serie. ☀\u00a0Schermo decide se resta acceso (se il telefono può).'],
  ['view-workout', APERTA + ' .serie.next .sotto', 'Live PR e la volta scorsa',
    '«prima\u00a0…» è la volta scorsa. Batti un record: ★\u00a0NEW\u00a0PR, anche sull\'1RM stimato. Il record di carico spuntato fa festa.'],
  ['view-history', '#storicoHub [data-p="muscoli"]', 'Storico e mappa dei muscoli',
    'Lo Storico è un riepilogo: tocca una card per il dettaglio. In «Muscoli» la sagoma con le serie a settimana per muscolo.'],
  ['view-history', '#storicoHub [data-p="dati"]', 'Backup blindato e Briefing AI',
    'Backup cifrato AES-256 e 5\u00a0copie automatiche in «Dati e backup»; il 🤖\u00a0Briefing AI in «Ultima seduta».'],
];

const dati = (): object => stato([
  seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 9)] } }),
  seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6)] } }),
]);
/** dati() più la seduta di oggi, aperta da 15′, con le serie date (come fantasmi.spec.ts). */
const conSeduta = (serie: ReturnType<typeof S>[]): object => stato([
  seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 9)] } }),
  seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6)] } }),
  seduta({ id: '2026-11-16-c', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'A', chiusa: false,
    inizio: new Date(ORA).getTime() - 15 * 60_000, esercizi: { 'hack-squat': serie } }),
]);

const tut = (page: Page) => page.locator('#tutHost .tut');
const avanti = (page: Page) => tut(page).locator('[data-a="tut-avanti"]');
const chiavi = (page: Page): Promise<[string | null, string | null]> => page.evaluate(([a, b]) =>
  [localStorage.getItem(a), localStorage.getItem(b)] as [string | null, string | null], [CHIAVI_LS.tourAtleta, CHIAVI_LS.tutorial] as const);

// senza «riduci movimento» lo scorrimento è dolce (in tempo vero, non dell'orologio finto): qui si prova la posizione
// calcolata dal tour; lo scorrimento dolce ha il suo test in fondo
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

/** Fa scorrere l'orologio finto finché la card del passo n è pronta (l'attesa del bersaglio conta i frame). */
async function passo(page: Page, n: number, tot = 8): Promise<void> {
  const atteso = String(n) + ' / ' + String(tot);
  await expect.poll(async () => {
    const t = await page.evaluate(() => (document.querySelector('#tutHost .tut.pronto') ? document.querySelector('#tutHost .tut-n')?.textContent ?? '' : ''));
    if (t !== atteso) await page.clock.runFor(100);
    return t;
  }, { timeout: 10_000 }).toBe(atteso);
}

/** '' se l'anello è una fetta verticale del bersaglio gonfiato di 8 px (stretto a [6, larghezza − 6]); altrimenti perché no.
 *  Con data-unione il bersaglio è l'unione dei due elementi (CRITICA G2). */
function scartoBersaglio(page: Page, sel: string): Promise<string> {
  return page.evaluate((sel) => {
    const r = document.querySelector<HTMLElement>('#tutHost .tut');
    if (!r?.classList.contains('pronto')) return 'tour non pronto';
    if (r.dataset['bersaglio'] !== sel) return 'bersaglio «' + (r.dataset['bersaglio'] ?? '') + '»';
    const an = r.querySelector<HTMLElement>('.tut-anello');
    const el = document.querySelector(sel);
    if (!an || an.hidden || !el) return 'anello nascosto o bersaglio assente';
    const b = el.getBoundingClientRect();
    let { top, bottom, left, right } = b;
    const u = r.dataset['unione'] ? document.querySelector(r.dataset['unione']) : null;
    if (u) {
      const q = u.getBoundingClientRect();
      top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); left = Math.min(left, q.left); right = Math.max(right, q.right);
    }
    const a = an.getBoundingClientRect(), vw = r.getBoundingClientRect().width;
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

/** '' se la card sta nello schermo, sopra la nav, fuori dalla Focus Bar (salvo al passo 5) e mai sopra il buco. */
function scartoCard(page: Page, n: number): Promise<string> {
  return page.evaluate((n) => {
    const card = document.querySelector('#tutHost .tut-card');
    if (!card) return 'nessuna card';
    const c = card.getBoundingClientRect();
    if (c.top < -0.5 || c.bottom > window.innerHeight + 0.5) return `fuori dallo schermo ${String(c.top)}–${String(c.bottom)}`;
    const nav = document.querySelector('nav.tabs')?.getBoundingClientRect();
    if (nav && nav.height > 0 && c.bottom > nav.top + 0.5) return 'sulla nav';
    const fb = document.getElementById('focus-bar');
    if (fb && !fb.hidden && n !== 5) {
      const f = fb.getBoundingClientRect();
      if (f.height > 0 && c.bottom > f.top + 0.5 && c.top < f.bottom - 0.5) return 'sulla Focus Bar';
    }
    const an = document.querySelector<HTMLElement>('#tutHost .tut-anello');
    if (an && !an.hidden) {
      const a = an.getBoundingClientRect();
      if (c.top < a.bottom - 0.5 && a.top < c.bottom - 0.5) return 'card sul buco';
    }
    return '';
  }, n);
}
const cardDentro = async (page: Page, n: number): Promise<void> => { expect(await scartoCard(page, n), 'passo ' + String(n)).toBe(''); };

/** CRITICA G1: a passo pronto lo scorrimento resta fermo (la testata non oscilla fra compatta e aperta). Tempo vero. */
async function fermo(page: Page): Promise<void> {
  const y: number[] = [];
  for (let k = 0; k < 10; k++) {
    y.push(await page.evaluate(() => window.scrollY));
    await page.waitForTimeout(20);
  }
  expect(new Set(y).size, 'scrollY ' + y.join(',')).toBe(1);
}

async function impronta(page: Page): Promise<{ rev: unknown; mirror: string | null; stato: unknown }> {
  const { meta, stato: st } = await leggiIDB(page);
  return {
    rev: (meta as { rev?: unknown } | null)?.rev,
    mirror: await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.dati),
    stato: st,
  };
}

test('D-T4: parte da solo dopo 900 ms; 8 passi, tab e bersagli giusti; «Inizia a spingere» → chiavi, toast, Allenamento in cima', async ({ page }) => {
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
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  await passo(page, 1);
  const [avvio, partito] = await page.evaluate(() => {
    const w = window as unknown as { __avvio: number | null; __tour: number | null };
    return [w.__avvio ?? NaN, w.__tour ?? NaN];
  });
  expect(partito - avvio).toBeGreaterThanOrEqual(800);       // COSTANTI.tutorial.avvioMs = 900, armato poco prima di «ok»
  expect(partito - avvio).toBeLessThanOrEqual(1000);
  const prima = await leggiIDB(page);
  for (const [i, [vista, sel, titolo, testo]] of PASSI.entries()) {
    await passo(page, i + 1);
    await expect(tut(page).locator('.tut-titolo')).toHaveText(titolo);
    await expect(tut(page).locator('.tut-testo')).toHaveText(testo);
    await expect(page.locator('#' + vista)).toHaveClass(/\bon\b/);
    if (sel) {
      await sulBersaglio(page, sel);
    } else {
      // D-T8: senza Focus Bar (nessun recupero) la card resta al centro, senza buco
      await expect(tut(page)).toHaveAttribute('data-lato', 'centro');
      await expect(tut(page).locator('.tut-anello')).toBeHidden();
    }
    await cardDentro(page, i + 1);
    await fermo(page);
    if (i === 0) {
      await expect(tut(page)).toHaveAttribute('data-unione', '#oggi .og-sotto');
      await expect(tut(page).locator('[data-a="tut-indietro"]')).toBeDisabled();
    }
    await expect(avanti(page)).toHaveText(i === PASSI.length - 1 ? 'Inizia a spingere' : 'Avanti');
    await avanti(page).click();
  }
  await expect(tut(page)).toHaveCount(0);
  await expect(toast(page, 'Pronto: buon allenamento 💪')).toBeVisible();
  expect(await chiavi(page)).toEqual(['1', '1']);
  await expect(page.locator('#view-workout')).toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const v = (await registroPiattaforma(page)).vibrazioni.map((x) => JSON.stringify(x));
  expect(v.filter((x) => x === JSON.stringify(HAP.step)).length).toBeGreaterThanOrEqual(7);
  expect(v.filter((x) => x === JSON.stringify(HAP.obiettivo))).toHaveLength(1);
  const dopo = await leggiIDB(page);
  expect((dopo.meta as { rev: number }).rev).toBe((prima.meta as { rev: number }).rev);
  expect(dopo.stato).toEqual(prima.stato);
});

test('Indietro, Salta senza toast con le chiavi, ritorno al punto di partenza; dopo un reload non riparte, «?» sì; Esc e fuoco', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  await passo(page, 1);
  await avanti(page).click();
  await passo(page, 2);
  await tut(page).locator('[data-a="tut-indietro"]').click();
  await passo(page, 1);
  await expect(page.locator('#view-workout')).toHaveClass(/\bon\b/);
  for (let n = 2; n <= 7; n++) { await avanti(page).click(); await passo(page, n); }
  await expect(page.locator('#view-history')).toHaveClass(/\bon\b/);
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
  await expect(toast(page, 'Pronto: buon allenamento 💪')).toHaveCount(0);
  expect(await chiavi(page)).toEqual(['1', '1']);
  await expect(page.locator('#view-workout')).toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await page.clock.runFor(2000);
  await expect(tut(page)).toHaveCount(0);
  await expect(page.locator('#btnHelp')).toHaveAttribute('aria-label', 'Tour guidato');   // D-T5b
  await page.locator('#btnHelp').click();
  await passo(page, 1);
  await page.keyboard.press('Escape');
  await expect(tut(page)).toHaveCount(0);
  await expect(page.locator('#btnHelp')).toBeFocused();
});

test('D-T9: → e ← come Avanti e Indietro, Tab resta nella card, ↓ non fa scorrere la pagina, Esc chiude', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  await passo(page, 1);
  await expect(tut(page).locator('.tut-card')).toBeFocused();
  await expect(tut(page).locator('.tut-card')).toHaveAttribute('role', 'dialog');
  await expect(tut(page).locator('.tut-card')).toHaveAttribute('aria-modal', 'true');
  await page.keyboard.press('ArrowRight');
  await passo(page, 2);
  await page.keyboard.press('ArrowRight');
  await passo(page, 3);
  await page.keyboard.press('ArrowLeft');
  await passo(page, 2);
  await expect(tut(page).locator('.tut-annuncio')).toHaveText('Passo 2 di 8: Avvio seduta, zero fantasmi');
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.tut-card') !== null)).toBe(true);
  }
  const y = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('PageDown');
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await page.keyboard.press('Escape');
  await expect(tut(page)).toHaveCount(0);
  expect(await chiavi(page)).toEqual(['1', '1']);
});

test('D-T4: con una seduta aperta con serie spuntate non parte da solo; col «?» il passo 5 è sulla Focus Bar, card sopra', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: conSeduta([S(20, 6), S(null, null, false), S(null, null, false)]) } });
  await page.clock.runFor(2000);
  await expect(tut(page)).toHaveCount(0);
  expect(await chiavi(page)).toEqual([null, null]);
  await expect(page.locator('#focus-bar')).toBeVisible();
  await page.locator('#btnHelp').click();
  for (let n = 1; n <= 5; n++) {
    await passo(page, n);
    await cardDentro(page, n);
    await fermo(page);
    if (n === 5) {
      await sulBersaglio(page, '#focus-bar .fb');
      await expect(tut(page)).toHaveAttribute('data-lato', 'sopra');
    } else {
      await avanti(page).click();
    }
  }
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
});

test('D-T4: una seduta avviata senza spunte non blocca la partenza', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: conSeduta([S(null, null, false), S(null, null, false), S(null, null, false)]) } });
  await page.clock.runFor(1400);
  await passo(page, 1);
});

test('D-T8: il tour non scrive; un tocco nel buco non fa partire nulla; solo le due chiavi alla fine', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  await passo(page, 1);
  const prima = await impronta(page);
  const db = await databasi(page);
  const chiaviPrima = await page.evaluate(() => Object.keys(localStorage));
  const nelBuco = async (n: number): Promise<void> => {
    const a = await tut(page).locator('.tut-anello').boundingBox();
    if (!a) throw new Error('anello assente al passo ' + String(n));
    await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
    await page.clock.runFor(500);
    await expect(tut(page).locator('.tut-n')).toHaveText(String(n) + ' / 8');
    await expect(toast(page, /Si parte|Sessione iniziata/)).toHaveCount(0);
    await expect(page.locator('#cassetto')).toBeHidden();
  };
  await avanti(page).click();
  await passo(page, 2);
  await nelBuco(2);                                          // sopra «▶\u00a0Inizia l'allenamento»
  await avanti(page).click();
  await passo(page, 3);
  await nelBuco(3);                                          // sopra la riga della serie
  await avanti(page).click();
  await passo(page, 4);
  await tut(page).locator('[data-a="tut-indietro"]').click();
  await passo(page, 3);
  for (let n = 4; n <= 8; n++) { await avanti(page).click(); await passo(page, n); }
  await avanti(page).click();
  await expect(tut(page)).toHaveCount(0);
  expect(await impronta(page)).toEqual(prima);
  expect(prima.mirror).toBeNull();
  const nuove = (await page.evaluate(() => Object.keys(localStorage))).filter((k) => !chiaviPrima.includes(k)).sort();
  expect(nuove).toEqual([CHIAVI_LS.tutorial, CHIAVI_LS.tourAtleta].sort());
  expect(await chiavi(page)).toEqual(['1', '1']);
  expect(await page.evaluate((k) => localStorage.getItem(k), CHIAVI_LS.timer)).toBeNull();
  await expect(page.locator('#focus-bar')).toBeHidden();
  expect(await databasi(page)).toEqual(db);
});

test('CRITICA M7: col cassetto aperto il «?» lo chiude; tasti e frecce sotto il tour non scrivono nulla', async ({ page }) => {
  await apri(page, { ora: ORA, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  const prima = await impronta(page);
  await riga(page, 'hack-squat', 0).locator('button.val[data-a="num"][data-f="kg"]').click();
  await expect(page.locator('#cassetto.aperto')).toBeVisible();
  // col cassetto aperto la testata si ritira (audit del 01/12) e il «?» non si tocca: il clic arriva diretto, la garanzia
  // da provare resta la stessa (il tour chiude il cassetto e sotto di lui non si scrive nulla)
  await page.locator('#btnHelp').dispatchEvent('click');
  await passo(page, 1);
  await expect(page.locator('#cassetto')).toBeHidden();
  await page.keyboard.press('7');
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(500);
  await expect(page.locator('.serie.in-modifica')).toHaveCount(0);
  await expect(tut(page).locator('.tut-n')).toHaveText('1 / 8');
  await tut(page).locator('[data-a="tut-salta"]').click();
  await expect(tut(page)).toHaveCount(0);
  expect(await impronta(page)).toEqual(prima);
});

test('D-T8: al ridimensionamento e alla rotazione il passo si riallinea; in orizzontale il buco resta (CRITICA G3)', async ({ page }) => {
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  await passo(page, 1);
  await avanti(page).click();
  await passo(page, 2);
  await avanti(page).click();
  await passo(page, 3);
  const sel = PASSI[2]![1];
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => window.innerWidth === 360);
  await sulBersaglio(page, sel);
  await expect.poll(async () => { await page.clock.runFor(150); return scartoCard(page, 3); }).toBe('');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => window.innerWidth === 844);
  await sulBersaglio(page, sel);
  await expect.poll(async () => { await page.clock.runFor(150); return scartoCard(page, 3); }).toBe('');
  const { card, zona } = await page.evaluate(() => ({
    card: document.querySelector('#tutHost .tut-card')?.getBoundingClientRect().height ?? 0,
    zona: document.querySelector('#tutHost .tut-zona')?.getBoundingClientRect().height ?? 0,
  }));
  expect(card).toBeLessThanOrEqual(zona);
  await fermo(page);
});

test.describe('a 360×640', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('D-T6: testi in 3 righe al massimo, titoli in una; «Inizia a spingere» non va a capo; bottoni da 44 px', async ({ page }) => {
    await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
    await page.clock.runFor(1400);
    for (let n = 1; n <= 8; n++) {
      await passo(page, n);
      const m = await page.evaluate(() => {
        const righe = (sel: string): number => {
          const el = document.querySelector(sel);
          return el ? el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight) : 99;
        };
        const b = Array.from(document.querySelectorAll('#tutHost .tut-card button')).map((x) => x.getBoundingClientRect());
        const av = document.querySelector('#tutHost [data-a="tut-avanti"]');
        return { testo: righe('#tutHost .tut-testo'), titolo: righe('#tutHost .tut-titolo'),
          piccoli: b.filter((r) => r.width < 44 || r.height < 44).length, trabocca: av ? av.scrollWidth > av.clientWidth : true };
      });
      expect(m.testo, 'passo ' + String(n)).toBeLessThanOrEqual(3.05);
      expect(m.titolo, 'passo ' + String(n)).toBeLessThanOrEqual(1.05);
      expect(m.piccoli, 'passo ' + String(n)).toBe(0);
      expect(m.trabocca, 'passo ' + String(n)).toBe(false);
      await cardDentro(page, n);
      if (n < 8) await avanti(page).click();
    }
    await expect(avanti(page)).toHaveText('Inizia a spingere');
  });
});

test('senza «riduci movimento»: scorrimento dolce, il buco arriva sulla card «Muscoli» del riepilogo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await apri(page, { ora: ORA, tutorialVisto: false, idb: { stato: dati() } });
  await page.clock.runFor(1400);
  for (let n = 1; n <= 6; n++) { await passo(page, n); await avanti(page).click(); }
  await passo(page, 7);
  await sulBersaglio(page, PASSI[6]![1]);
  await cardDentro(page, 7);
});
