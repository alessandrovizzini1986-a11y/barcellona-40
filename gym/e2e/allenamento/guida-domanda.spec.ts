/* E2E di «Quante ne avevi ancora?» nella guida, dove un recupero col nome dell'esercizio non c'è: dopo il cronometro
   (AMRAP), per l'ultimo esercizio del giorno (nella fine, prima dello stretching, sempre col nome; e se l'ultimo finito
   è un esercizio saltato e ripreso in fondo, la domanda è la sua) e per il superset (una domanda per esercizio, nel
   recupero dopo l'ultimo giro). Il caso di tutti i giorni, il recupero di fine esercizio, sta in guida.spec.ts. In
   coda, ciò che si sente a fine recupero quando l'esercizio dopo comincia dall'avvicinamento. Sedute seminate, dati
   sintetici. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { ORA_S2, apri, apriCard, card, tocchiAlmeno44 } from '../strumenti/sala.ts';
import { sedute } from './aiuti.ts';

const ORA_S3 = '2026-12-28T18:00:00+01:00';
const n = (quante: number, kg: number | null, rip: number) => Array.from({ length: quante }, () => S(kg, rip));

/** La guida aperta su una seduta di oggi già avanti (giorno A). */
async function guidaSu(page: Page, o: { ora: string; scheda: number; esercizi: Record<string, ReturnType<typeof S>[]>; extra?: Record<string, unknown> }): Promise<Locator> {
  const data = o.ora.slice(0, 10);
  const ses = { ...seduta({ data, giorno: 'A', scheda: o.scheda, settimana: 6, chiusa: false, inizio: new Date(o.ora).getTime() - 40 * 60_000, id: 'oggi', esercizi: o.esercizi }), fine: null, ...o.extra };
  await apri(page, o.ora, statoV3([ses]));
  await page.evaluate(() => { localStorage.removeItem('gym_elenco'); });
  await page.locator('#dayChips button[data-g="A"]').click();
  await page.locator('#oggi [data-a="guida"]').click();
  const g = page.locator('#guidaHost .guida');
  await expect(g).toBeVisible();
  return g;
}

async function accessibile(page: Page): Promise<void> {
  await tocchiAlmeno44(page.locator('#guidaHost'));
  const v = (await new AxeBuilder({ page }).include('#guidaHost').analyze()).violations;
  expect(v.map((x) => x.id + ' ' + x.nodes.map((k) => k.target.join(' ')).join(' | '))).toEqual([]);
}

/** true se `sopra` finisce prima che cominci `sotto` (niente sovrapposizioni). */
const staSopra = async (sopra: Locator, sotto: Locator): Promise<boolean> => {
  const a = await sopra.boundingBox(), b = await sotto.boundingBox();
  return a !== null && b !== null && a.y + a.height <= b.y + 0.5;
};

const A_S3 = { 'vertical-leg-press': n(5, 150, 6), 'chin-up-fronte-amrap': [S(0, 14), S(0, 12)], hyperextension: n(3, 20, 12),
  'push-up-sbarra-emom': n(8, null, 6), 'rematore-bilanciere': n(4, 50, 8) };

test('dopo l\'AMRAP non c\'è recupero: la domanda sta sotto l\'esercizio dopo, col nome, e sparisce quando lo si comincia', async ({ page }) => {
  const AMRAP = 'chin-up-fronte-amrap';
  page.on('dialog', (d) => { void d.accept(); });
  const g = await guidaSu(page, { ora: ORA_S3, scheda: 3, esercizi: { 'vertical-leg-press': n(5, 150, 6), [AMRAP]: [S(0, 14), S(0, null, false)] } });
  await expect(g.locator('.gd-nome')).toContainText('Chin up');
  await expect(g.locator('.gd-rir')).toHaveCount(0);
  await g.locator('[data-a="gd-blocco"]').click();                // il cronometro di sempre
  await page.locator('#sheetHost [data-a="bl-round"]').click();
  await page.locator('#sheetHost [data-a="bl-termina"]').click();
  await expect(page.locator('#sheetHost .sheet')).toHaveCount(0);

  await expect(g.locator('.gd-nome')).toHaveText('Hyperextension');
  await expect(g).not.toHaveAttribute('data-stato', 'recupero');
  const rir = g.locator('.gd-rir');
  await expect(rir.locator('p')).toHaveText('Quante ne avevi ancora?Chin up alla fronte (AMRAP) · 0 = cedimento');
  await accessibile(page);
  await rir.locator('[data-v="1"]').click();
  await expect(rir.locator('[aria-pressed="true"]')).toHaveText('1');
  expect((await sedute(page))[0]?.['rir']).toEqual({ [AMRAP]: 1 });
  if (await g.getAttribute('data-stato') === 'rampa') await g.locator('[data-a="gd-rampa-salta"]').click();
  await expect(rir).toHaveCount(1);                                // saltare l'avvicinamento non è cominciare
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await expect(rir).toHaveCount(0);
});

test('l\'ultimo esercizio del giorno: la domanda è nella fine, prima dello stretching, e sta nello schermo anche basso', async ({ page }) => {
  const ULTIMO = 'push-down-mono';
  const g = await guidaSu(page, { ora: ORA_S3, scheda: 3, esercizi: { ...A_S3, [ULTIMO]: [S(10, 12), S(10, 12), S(10, 11, false)] } });
  await expect(g.locator('.gd-nome')).toContainText('Push down');
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await page.clock.runFor(9000);                                   // coriandoli e messaggi se ne vanno
  const rir = g.locator('.gd-piede .gd-rir');
  await expect(rir.locator('p')).toHaveText('Quante ne avevi ancora?Push down monobraccio al cavo · 0 = cedimento');   // nella fine dice sempre di chi parla
  expect(await staSopra(rir, g.locator('.gd-dopo'))).toBe(true);
  expect(await staSopra(g.locator('.gd-cifre'), rir)).toBe(true);
  await accessibile(page);
  await page.setViewportSize({ width: 390, height: 664 });
  expect(await staSopra(g.locator('.gd-cifre'), rir)).toBe(true);
  expect(await staSopra(g.locator('.gd-alta'), g.locator('.gd-eyebrow'))).toBe(true);
  expect(await staSopra(g.locator('.gd-notina'), g.locator('[data-a="gd-chiudi"]'))).toBe(true);

  await rir.locator('[data-v="0"]').click();
  await expect(rir.locator('[aria-pressed="true"]')).toHaveText('0');
  expect((await sedute(page))[0]?.['rir']).toEqual({ [ULTIMO]: 0 });
  await expect(g).toHaveAttribute('data-stato', 'fine');           // rispondere non chiude nulla
  await g.locator('[data-a="gd-chiudi"]').click();
  await expect(page.locator('#guidaHost')).toHaveCount(0);
  // «Oggi» a seduta chiusa: il giorno mostrato è ancora A, ma la prossima volta tocca al B
  const oggi = page.locator('[data-testid="oggi"]');
  await expect(oggi.locator('.og-titolo')).toHaveText('Per oggi hai finito.');
  await expect(oggi.locator('.og-sotto')).toHaveText(/ · la prossima volta: giorno B$/);
});

test('un esercizio saltato, ripreso in fondo e finito per ultimo: nella fine la domanda è la sua, non dell\'ultimo in elenco', async ({ page }) => {
  const LP = 'vertical-leg-press', ULTIMO = 'push-down-mono';
  // tutto fatto tranne la leg press, saltata all'inizio; al push-down si è già risposto 2
  const resto = Object.fromEntries(Object.entries(A_S3).filter(([id]) => id !== LP));
  const g = await guidaSu(page, { ora: ORA_S3, scheda: 3, esercizi: { ...resto, [ULTIMO]: n(3, 10, 12) }, extra: { saltati: { [LP]: true }, rir: { [ULTIMO]: 2 } } });
  await expect(g).toHaveAttribute('data-stato', 'fine');
  await expect(g.locator('.gd-rir p')).toHaveText('Quante ne avevi ancora?Push down monobraccio al cavo · 0 = cedimento');
  await expect(g.locator('.gd-rir [aria-pressed="true"]')).toHaveText('2');

  await g.locator('[data-a="gd-elenco"]').click();                // dall'elenco si rimette in lista la leg press
  await apriCard(page, LP);
  await card(page, LP).locator('[data-a="salta"]').click();       // «↩ Lo faccio comunque»
  await page.locator('#oggi [data-a="guida"]').click();
  await expect(g.locator('.gd-nome')).toHaveText('Vertical leg press');
  if (await g.getAttribute('data-stato') === 'rampa') await g.locator('[data-a="gd-rampa-salta"]').click();
  for (let i = 0; i < 5; i++) {
    await expect(g.locator('.gd-quale')).toHaveText('serie ' + String(i + 1) + ' di 5');
    await g.locator('[data-a="gd-fatta"]').click();
    if (i === 4) break;
    await expect(g).toHaveAttribute('data-stato', 'recupero');
    await g.locator('[data-a="gd-pronto"]').click();
  }
  await expect(g).toHaveAttribute('data-stato', 'fine');           // l'ultima serie chiude il giorno: nessun recupero
  await page.clock.runFor(9000);                                   // coriandoli e messaggi se ne vanno
  const rir = g.locator('.gd-piede .gd-rir');
  await expect(rir.locator('p')).toHaveText('Quante ne avevi ancora?Vertical leg press · 0 = cedimento');
  await expect(rir.locator('[aria-pressed="true"]')).toHaveCount(0);   // non il 2 del push-down
  await rir.locator('[data-v="1"]').click();
  await expect(rir.locator('[aria-pressed="true"]')).toHaveText('1');
  expect((await sedute(page))[0]?.['rir']).toEqual({ [ULTIMO]: 2, [LP]: 1 });
});

test('a fine recupero, se l\'esercizio dopo comincia dall\'avvicinamento: la voce annuncia quello che la guida mostra, col nome', async ({ page }) => {
  const REM = 'rematore-bilanciere';
  const g = await guidaSu(page, { ora: ORA_S3, scheda: 3, esercizi: { ...A_S3, [REM]: [...n(3, 50, 8), S(50, 8, false)] } });
  await expect(g.locator('.gd-nome')).toHaveText('Rematore con bilanciere presa prona');
  await g.locator('[data-a="gd-fatta"]').click();                 // l'ultima serie del rematore: recupero di fine esercizio
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await expect(g.locator('.gd-poi')).toContainText('si cambia: Push down monobraccio al cavo');
  await page.clock.runFor(110_000);
  await expect(g).toHaveAttribute('data-stato', 'rampa');
  await expect(g.locator('.gd-eyebrow')).toHaveText('Avvicinamento · 1 di 2');
  await expect(g.locator('.gd-nome')).toHaveText('Push down monobraccio al cavo');
  const kg = (await g.locator('.gd-grande').innerText()).replace(/\D+$/, ''), rip = (await g.locator('.gd-per').innerText()).replace(/\D/g, '');
  expect((await registroPiattaforma(page)).parlato.at(-1))
    .toBe('Esercizio finito. Ora: Push down monobraccio al cavo. Passo di rampa: ' + kg + ' per ' + rip);
});

test('superset: nel recupero dopo l\'ultimo giro una domanda per esercizio, ognuna col suo nome', async ({ page }) => {
  const A = 'australian-pull-up', B = 'push-up-sbarra';
  const prima = { 'hack-squat': n(4, 40, 6), 'chin-up': n(4, null, 5), 'leg-curl-mono': n(6, 15, 10), 'distensioni-manubri': n(4, 16, 8) };
  const g = await guidaSu(page, { ora: ORA_S2, scheda: 2, esercizi: { ...prima, [A]: n(3, null, 8), [B]: [S(null, 10), S(null, 10), S(null, 10, false)] } });
  await expect(g.locator('.gd-nome')).toHaveText('Push up alla sbarra');
  await expect(g.locator('.gd-quale')).toContainText('giro 3 di 3');
  await g.locator('[data-a="gd-fatta"]').click();
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  const righe = g.locator('.gd-rir.gd-piu [role="group"]');
  await expect(righe.locator('b')).toHaveText(['Australian pull up', 'Push up alla sbarra']);
  await expect(g.locator('.gd-rir [data-a="gd-rir"]')).toHaveCount(8);
  await accessibile(page);
  await page.setViewportSize({ width: 390, height: 664 });         // su uno schermo basso l'anello si stringe: nulla si sovrappone
  expect(await staSopra(g.locator('.gd-cerchio'), g.locator('.gd-rir'))).toBe(true);
  expect(await staSopra(g.locator('.gd-rir'), g.locator('.gd-tempi'))).toBe(true);

  await righe.nth(0).locator('[data-v="2"]').click();
  await righe.nth(1).locator('[data-v="0"]').click();
  expect((await sedute(page))[0]?.['rir']).toEqual({ [A]: 2, [B]: 0 });
  await expect(g).toHaveAttribute('data-stato', 'recupero');
  await g.locator('[data-a="gd-pronto"]').click();
  await expect(g.locator('.gd-nome')).toHaveText('Curl con asta EZ');
  await expect(g.locator('.gd-rir')).toHaveCount(0);
});
