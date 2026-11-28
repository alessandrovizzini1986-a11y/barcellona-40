/* E2E di riscaldamento, stretching e PT della seduta (P08; INV-104…106, INV-108, INV-110). */
import { expect, test } from '@playwright/test';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { OGGI_S2, ORA_S2, apri, apriCard, card, sedute, toast } from './aiuti.ts';

test.describe('riscaldamento e stretching', () => {
  test('due tick → card ridotta «✓ Riscaldamento fatto · 15 min · tocca per riaprire»; il tick non imposta l\'inizio (INV-104, INV-105)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    const w = page.locator('#warmup');
    await expect(w.locator('.hd')).toContainText('🔥 Riscaldamento');
    await expect(w.locator('.hd .tot')).toHaveText('0/2 · 15 min');
    await w.locator('[data-a="warm"][data-i="0"]').click();
    await expect(w.locator('.hd .tot')).toHaveText('1/2 · 15 min');
    await w.locator('[data-a="warm"][data-i="1"]').click();
    await expect(w.locator('.warm.done')).toContainText('✓ Riscaldamento fatto');
    await expect(w.locator('.warm.done')).toContainText('15 min · tocca per riaprire');
    const [s] = await sedute(page);
    expect(s?.inizio).toBeNull();
    await expect(page.locator('#prossimo .nxt')).toBeVisible();
    await w.locator('[data-a="warmapri"]').click();
    await expect(w.locator('[data-a="warm"]')).toHaveCount(2);
  });

  test('«▶ 8\'» avvia il timer del riscaldamento; «▶ 10\'» quello dello stretching (INV-105, INV-106)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#warmup [data-a="warmgo"][data-i="0"]').click();
    await expect(toast(page, 'Timer riscaldamento avviato')).toBeVisible();
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('8:00');
    await page.locator('#stretch [data-a="stretchgo"]').click();
    await expect(toast(page, 'Timer stretching avviato')).toBeVisible();
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('10:00');
    expect(await sedute(page)).toEqual([]);
    await page.locator('#stretch [data-a="stretch"]').click();
    await expect(page.locator('#stretch li.ok')).toHaveCount(1);
  });
});

test.describe('personal trainer e RIR (INV-108, INV-110)', () => {
  test('interruttore dell\'hero: toast e stato nella seduta', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await page.locator('#hero [data-a="pt"]').click();
    await expect(toast(page, '🧑‍🏫 Sessione segnata: seguito dal trainer')).toBeVisible();
    await expect(page.locator('#hero .fx-pt.on')).toBeVisible();
    await page.locator('#hero [data-a="pt"]').click();
    await expect(toast(page, 'Sessione senza trainer')).toBeVisible();
  });

  test('RIR a esercizio finito: 0, 1, 2, 3+; il tocco imposta s.rir, il ri-tocco sullo stesso valore lo toglie', async ({ page }) => {
    const inizio = new Date('2026-11-16T17:30:00+01:00').getTime();
    const ses = { ...seduta({ data: OGGI_S2, giorno: 'A', scheda: 2, settimana: 6, chiusa: false, inizio, id: OGGI_S2 + '-rir',
      esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] } }), fine: null };
    await apri(page, { ora: ORA_S2, stato: statoV3([ses]) });
    await expect(card(page, 'chin-up').locator('.rirrow')).toHaveCount(0);       // non finito: niente RIR
    await apriCard(page, 'hack-squat');
    const rir = card(page, 'hack-squat').locator('.rirrow');
    await expect(rir.locator('[data-a="rir"]')).toHaveText(['0', '1', '2', '3+']);
    await rir.locator('[data-a="rir"][data-v="1"]').click();
    await expect(rir.locator('[data-a="rir"][data-v="1"]')).toHaveClass(/\bon\b/);
    await expect(rir.locator('[data-a="rir"].on')).toHaveCount(1);
    expect((await sedute(page))[0]?.['rir']).toEqual({ 'hack-squat': 1 });
    await rir.locator('[data-a="rir"][data-v="1"]').click();
    await expect(rir.locator('[data-a="rir"].on')).toHaveCount(0);
    expect((await sedute(page))[0]?.['rir']).toEqual({});
  });
});
