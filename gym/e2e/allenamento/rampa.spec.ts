/* E2E della rampa di riscaldamento (P08; bp-4 §7.5–7.6, C-18, N-13): spuntare un passo non cambia l'hero, non fa
   festa né cavallo, avvia un timer di 60 s che annuncia il passo dopo; dopo l'ultimo, il recupero dell'esercizio.
   Hack squat della Scheda 2, settimana 6: lavoro 10+10 × 6 → rampa 5×6 · 7,5×4. */
import { expect, test } from '@playwright/test';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { ORA_S2, apri, sedute } from './aiuti.ts';

const rampa = '[data-testid="rampa-hack-squat"]';

test.describe('rampa dell\'hack squat', () => {
  test('aperta da sola sul primo esercizio pesante, con «da verificare» e «non conta nel volume né nei record»', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    const r = page.locator(rampa);
    await expect(r).toContainText('🔥 Rampa · proposta dell\'app');
    await expect(r.locator('.badge-dv')).toHaveText('da verificare');
    await expect(r).toContainText('non conta nel volume né nei record');
    await expect(r.locator('li .tx')).toHaveText(['5 kg × 6', '7,5 kg × 4']);
  });

  test('passo 1: hero invariato, niente festa, timer 1:00 che annuncia il passo 2; alla scadenza voce, niente cavallo', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator(rampa + ' [data-a="rampa-ck"][data-k="0"]').click();
    await expect(page.locator(rampa + ' li.ok')).toHaveCount(1);
    await expect(page.locator('[data-testid="hero-serie"]')).toHaveText('0/27');
    await expect(page.locator('[data-testid="hero-volume"]')).toHaveText('0');
    await expect(page.locator('#party')).toHaveCount(0);
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('1:00');
    await expect(page.locator('#focus-bar [data-testid="fb-prossima"]')).toContainText('Rampa · passo 2/2 · 7,5 kg × 4');
    await page.clock.runFor(61_000);
    expect((await registroPiattaforma(page)).parlato.at(-1)).toBe('Vai! Passo di rampa: 7 e mezzo per 4');
    await expect(page.locator('#cavallata')).toHaveCount(0);
    const [s] = await sedute(page);
    expect(s?.inizio).toBeNull();
    expect(s?.['rampa']).toEqual({ 'hack-squat': [{ kg: 5, rip: 6, fatta: true }, { kg: 7.5, rip: 4, fatta: false }] });
  });

  test('ultimo passo: recupero dell\'esercizio (2:30) «Rampa finita · si parte», poi la prima serie di lavoro', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator(rampa + ' [data-a="rampa-ck"][data-k="0"]').click();
    await page.locator(rampa + ' [data-a="rampa-ck"][data-k="1"]').click();
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('2:30');
    await expect(page.locator('#focus-bar [data-testid="fb-titolo"]')).toContainText('Rampa finita · si parte');
    await page.clock.runFor(151_000);
    expect((await registroPiattaforma(page)).parlato.at(-1)).toBe('Vai! Hack squat, serie 1, 10 per lato, 6 ripetizioni');
    await expect(page.locator('#cavallata')).toHaveCount(0);
  });
});

test('Scheda 3: il passo di rampa annunciato dopo un altro timer porta il nome dell\'esercizio, e nella riga della Focus Bar ci sta intero', async ({ page }) => {
  await apri(page, { ora: '2026-12-28T18:00:00+01:00' });
  await page.locator('#dayChips button[data-g="A"]').click();
  await page.locator('[data-a="warm"][data-i="0"]').click();       // aerobico già fatto
  await page.locator('[data-a="warmgo"][data-i="1"]').click();     // il timer della mobilità: dopo viene l'avvicinamento alla leg press
  await expect(page.locator('#focus-bar [data-testid="fb-titolo"]')).toContainText('Mobilità');
  const riga = page.locator('#focus-bar [data-testid="fb-prossima"]');
  // sotto il titolo di un altro passo, senza il nome la rampa sembrava sua; in forma corta, come la dice la voce
  await expect(riga).toHaveText('Prossima: rampa 75 × 6 · Vertical leg press');
  await page.evaluate(() => document.fonts.ready);
  expect(await riga.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);   // niente puntini (390 e 412 px)
});
