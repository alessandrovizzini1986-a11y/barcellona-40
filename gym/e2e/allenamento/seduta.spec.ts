/* E2E della seduta (P08; INV-066, 068, 070, 071, 074, 075, 078, 080, 088, 089, 090, 099, 100, 107; C-30, bp-3 §14.2
   punti 1, 3, 7, 8). Eseguiti da P12 sulla build reale (progetti iphone e pixel). */
import { expect, test } from '@playwright/test';
import { leggiIDB } from '../aiuti/dati.ts';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { OGGI_S2, ORA_S2, apri, card, riga, sedute, spunta, toast } from './aiuti.ts';

const ANNULLA = [10, 40, 10];

test.describe('vista Allenamento senza sedute', () => {
  test('«Prossimo allenamento», hero a 0 %, chip A consigliato, nessuna seduta creata dal disegno (INV-015, INV-070)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await expect(page.locator('#prossimo .nxt h3')).toHaveText('Giorno A');
    await expect(page.locator('[data-testid="prossimo-meta"]')).toContainText('8 esercizi · 27 serie · ~60 min');
    await expect(page.locator('[data-testid="prossimo-meta"]')).toContainText('ultima volta: mai fatto prima');
    await expect(page.locator('[data-testid="hero-pct"]')).toHaveText('0%');
    await expect(page.locator('[data-testid="hero-serie"]')).toHaveText('0/27');
    await expect(page.locator('#dayChips button.on.sugg')).toHaveAttribute('data-g', 'A');
    await expect(page.locator('#workoutList article.ex.active')).toHaveAttribute('data-ex', 'hack-squat');
    await expect(page.locator('#workoutList article.ex:not(.chiuso)')).toHaveCount(1);
    await expect(page.locator('input[type=number]')).toHaveCount(0);
    expect(await sedute(page)).toEqual([]);
  });

  test('cambiare giorno non scrive nulla (INV-066)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#dayChips [data-g="B"]').click();
    await expect(page.locator('#dayChips button.on')).toHaveAttribute('data-g', 'B');
    await expect(card(page, 'stacchi-rumeni')).toHaveClass(/active/);
    expect(await sedute(page)).toEqual([]);
  });
});

test.describe('spunta di una serie', () => {
  test('la prima spunta crea la seduta: inizio, toast, riga fatta, prossima serie evidenziata, recupero (INV-088, 090, 100)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await spunta(page, 'hack-squat', 0);
    await expect(toast(page, 'Sessione iniziata alle 18:00 ⏱️')).toBeVisible();
    await expect(riga(page, 'hack-squat', 0)).toHaveClass(/fatta/);
    await expect(riga(page, 'hack-squat', 1)).toHaveClass(/next/);
    await expect(page.locator('[data-testid="hero-serie"]')).toHaveText('1/27');
    await expect(page.locator('#prossimo .nxt')).toHaveCount(0);
    await expect(page.locator('#hero .sub')).toContainText('▶ iniziato alle 18:00');
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('2:30');
    const [s] = await sedute(page);
    expect(s?.esercizi['hack-squat']?.[0]).toEqual({ kg: 10, reps: 6, fatta: true });
    expect(s?.chiusa).toBe(false);
  });

  test('il ✓ di una serie fatta la toglie: valori che restano, vibrazione annulla, timer fermo (INV-099)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await spunta(page, 'hack-squat', 0);
    await spunta(page, 'hack-squat', 0);
    await expect(riga(page, 'hack-squat', 0)).not.toHaveClass(/fatta/);
    expect((await registroPiattaforma(page)).vibrazioni).toContainEqual(ANNULLA);
    await expect(page.locator('#focus-bar .fb--recupero')).toHaveCount(0);
    const [s] = await sedute(page);
    expect(s?.esercizi['hack-squat']?.[0]).toEqual({ kg: 10, reps: 6, fatta: false });
  });

  test('serie MAX senza ripetizioni: non vale, cassetto sulle ripetizioni, toast verbatim (INV-089)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await expect(riga(page, 'hack-squat', 3)).toHaveClass(/maxset/);
    await expect(riga(page, 'hack-squat', 3).locator('[data-f="reps"]')).toHaveText('max');
    await spunta(page, 'hack-squat', 3);
    await expect(toast(page, 'Serie MAX: scrivi quante ripetizioni hai fatto')).toBeVisible();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    await expect(riga(page, 'hack-squat', 3)).not.toHaveClass(/fatta/);
    expect(await sedute(page)).toEqual([]);
  });

  test('un bottone-valore apre il cassetto e nessun campo di testo prende il fuoco (bp-3 §14.2 punto 1)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await riga(page, 'hack-squat', 0).locator('[data-f="kg"]').click();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.tagName ?? '')).not.toBe('INPUT');
    expect(await sedute(page)).toEqual([]);
  });

  test('«▶ Inizia l\'allenamento»: «Si parte · 18:00 ⏱️», card «Prossimo» via, hero iniziato (INV-071)', async ({ page }) => {
    await apri(page, { ora: ORA_S2, fermo: true });                                     // inizio = ORA_S2 al millisecondo
    await page.locator('#prossimo [data-a="inizia"]').click();
    await expect(toast(page, 'Si parte · 18:00 ⏱️')).toBeVisible();
    await expect(page.locator('#prossimo .nxt')).toHaveCount(0);
    await expect(page.locator('#hero .sub')).toContainText('▶ iniziato alle 18:00');
    const [s] = await sedute(page);
    expect(s?.inizio).toBe(new Date(ORA_S2).getTime());
  });

  test('finito un esercizio la card si chiude col sommario e si apre la successiva (INV-074, INV-075, INV-076)', async ({ page }) => {
    const inizio = new Date('2026-11-16T17:30:00+01:00').getTime();
    const ses = { ...seduta({ data: OGGI_S2, giorno: 'A', scheda: 2, settimana: 6, chiusa: false, inizio, id: OGGI_S2 + '-e2e',
      esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8, false)] } }), fine: null };
    await apri(page, { ora: ORA_S2, stato: statoV3([ses]) });
    await expect(card(page, 'hack-squat')).toHaveClass(/active/);
    await spunta(page, 'hack-squat', 3);
    await expect(card(page, 'hack-squat')).toHaveClass(/exdone/);
    await expect(card(page, 'hack-squat')).toHaveClass(/chiuso/);
    await expect(card(page, 'hack-squat').locator('.sum')).toHaveText('✓ 3× 10+10×6 · 10+10×8');
    await expect(card(page, 'chin-up')).toHaveClass(/active/);
    await expect(card(page, 'chin-up').locator('.serie')).toHaveCount(4);
    await expect(toast(page, '✔ Hack squat completato')).toBeVisible();
  });
});

test.describe('note della seduta (INV-107)', () => {
  test('la nota si salva digitando e resta dopo la ricarica', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#noteSeduta').fill('Panca occupata, fatto prima il curl');
    await page.clock.runFor(1000);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
    await expect(page.locator('#noteSeduta')).toHaveValue('Panca occupata, fatto prima il curl');
    const { stato } = await leggiIDB(page);
    expect(JSON.stringify(stato)).toContain('Panca occupata');
  });
});
