/* E2E del plank e dei push up a tempo (P08; INV-126…131, C-13, N-06). Scheda 1, settimana 2: giorno A col plank
   (3 × 35″, recupero 60 s), giorno B coi push up a tempo (30 RT, limite 8′). */
import { expect, test } from '@playwright/test';
import { registroPiattaforma } from '../aiuti/piattaforma.ts';
import { ORA_S1, apri, apriCard, card, riga, sedute, toast } from './aiuti.ts';

test.describe('plank (INV-126…129)', () => {
  test('«▶ Avvia serie 1 · 35"»: countdown, seduta assicurata, poi «■ Ferma il plank» che annulla', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await apriCard(page, 'plank');
    const bottone = card(page, 'plank').locator('[data-a="plank"]');
    await expect(bottone).toHaveText('▶ Avvia serie 1 · 35"');
    await expect(card(page, 'plank').locator('.plankrow .muted')).toHaveText('Parte il countdown: a fine tempo vibra e segna la serie da sola. Lo schermo resta acceso.');
    await bottone.click();
    await expect(toast(page, 'Vai! 35" di tenuta')).toBeVisible();
    await expect(page.locator('#focus-bar .fb--plank')).toBeVisible();
    await expect(bottone).toHaveText('■ Ferma il plank');
    const [s] = await sedute(page);
    expect(s?.id).toBeTruthy();
    await bottone.click();
    await expect(toast(page, 'Plank annullato')).toBeVisible();
    await expect(page.locator('#focus-bar .fb--plank')).toHaveCount(0);
    await expect(bottone).toHaveText('▶ Avvia serie 1 · 35"');            // l'annullo non scrive ma ridisegna
    // seduta già aperta (il caso normale: il plank arriva dopo altri esercizi): nessuna scrittura, il bottone cambia
    await bottone.click();
    await expect(page.locator('#focus-bar .fb--plank')).toBeVisible();
    await expect(bottone).toHaveText('■ Ferma il plank');
    expect((await sedute(page)).map((x) => x.id)).toEqual([s?.id]);
  });

  test('a fine tempo la serie si segna da sola (reps = secondi, kg 0) e parte il recupero senza cavallo (INV-128)', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await apriCard(page, 'plank');
    await card(page, 'plank').locator('[data-a="plank"]').click();
    await page.clock.runFor(36_000);
    await expect(riga(page, 'plank', 0)).toHaveClass(/fatta/);
    await expect(toast(page, 'Plank 35" completato · ne restano 2')).toBeVisible();
    await expect(page.locator('#focus-bar .fb--recupero')).toBeVisible();
    await expect(page.locator('#cavallata')).toHaveCount(0);
    const [s] = await sedute(page);
    expect(s?.esercizi['plank']?.[0]).toEqual({ kg: 0, reps: 35, fatta: true });
    expect((await registroPiattaforma(page)).parlato).toContain('Stop. Serie fatta.');
  });

  test('il plank non ha la colonna dei kg (INV-083, default 2.0)', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await apriCard(page, 'plank');
    await expect(card(page, 'plank').locator('[data-f="kg"]')).toHaveCount(0);
    await expect(card(page, 'plank').locator('.sethead')).toHaveText('#SecondiFatta');
  });
});

test.describe('push up a tempo (INV-130, INV-131)', () => {
  test('Parti → il cronometro corre; Pausa; Chiudi e salva → «30 RT in 0\' 20"» e il riepilogo sotto gli 8 minuti', async ({ page }) => {
    await apri(page, { ora: ORA_S1, fermo: true });                                     // Parti a ORA_S1 al millisecondo
    await page.locator('#dayChips [data-g="B"]').click();
    const rt = card(page, 'push-up-ginocchia');
    await expect(rt.locator('.big')).toContainText('30');
    await expect(rt.locator('.big')).toContainText('ripetizioni totali');
    await rt.locator('[data-a="rtplay"]').click();
    await expect(rt.locator('.crono')).toHaveClass(/run/);         // Parti eseguito: start e inizio scritti a ORA_S1
    await page.clock.setSystemTime(new Date(ORA_S1));             // da qui il tempo riparte da ORA_S1 e corre: il cronometro conta
    await page.clock.runFor(12_000);
    await expect(rt.locator('.crono')).toHaveText(/^0:1[12]$/);
    await expect(rt.locator('.crono')).toHaveClass(/run/);
    await rt.locator('[data-a="rtpausa"]').click();
    await expect(rt.locator('[data-a="rtplay"]')).toHaveText('▶ Riprendi');
    await rt.locator('[data-a="rtplay"]').click();
    await page.clock.runFor(8_000);
    await rt.locator('[data-a="rtchiudi"]').click();
    await expect(toast(page, /^30 RT in 0' (19|20|21)"$/)).toBeVisible();
    await expect(rt.locator('.rtdone')).toContainText('sotto gli 8 minuti: settimana prossima +5 RT 💪');
    await expect(page.locator('#party')).toHaveCount(1);
    const [s] = await sedute(page);
    expect(s?.inizio).toBe(new Date(ORA_S1).getTime());
  });

  test('il campo «RT fatte» apre il cassetto (bp-3 §7.3)', async ({ page }) => {
    await apri(page, { ora: ORA_S1 });
    await page.locator('#dayChips [data-g="B"]').click();
    await card(page, 'push-up-ginocchia').locator('[data-a="rtnum"]').click();
    await expect(page.locator('#cassetto.aperto')).toBeVisible();
  });
});
