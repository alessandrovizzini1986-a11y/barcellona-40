/* E2E della modalità trainer (P08; INV-072, INV-141…145; bp-3 §6.2: stessa riga della lista). */
import { expect, test } from '@playwright/test';
import { ORA_S2, apri, apriCard, card, sedute } from './aiuti.ts';

const focus = '#focusHost .focus';

test.describe('modalità trainer', () => {
  test('«🔍 Inizia in modalità trainer»: inizio, primo esercizio, pagina bloccata, niente toast (INV-072, INV-141)', async ({ page }) => {
    await apri(page, { ora: ORA_S2, fermo: true });                                     // inizio = ORA_S2 al millisecondo
    await page.locator('#prossimo [data-a="inizia-focus"]').click();
    await expect(page.locator(focus)).toHaveAttribute('data-ex', 'hack-squat');
    await expect(page.locator('body')).toHaveClass(/locked/);
    await expect(page.locator(focus + ' .cnt')).toHaveText('1/8');
    await expect(page.locator('#toasts .toast', { hasText: 'Si parte' })).toHaveCount(0);
    const [s] = await sedute(page);
    expect(s?.inizio).toBe(new Date(ORA_S2).getTime());
  });

  test('frecce agli estremi, pallini, spunta con la stessa logica della lista, ✕ chiude (INV-142, INV-145)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await card(page, 'hack-squat').locator('[data-a="focus"]').click();
    const f = page.locator(focus);
    await expect(f.locator('[data-a="fx-prec"]')).toBeDisabled();
    await expect(f.locator('.fx-dots i.on')).toHaveCount(1);
    await expect(f.locator('input[type=number]')).toHaveCount(0);
    await expect(f.locator('.serie[data-i] button.val[data-a="num"]')).toHaveCount(8);
    await f.locator('.serie[data-i="0"] [data-a="ck"]').click();
    await expect(f.locator('.serie[data-i="0"]')).toHaveClass(/fatta/);
    await expect(page.locator('#toasts .toast', { hasText: 'Sessione iniziata alle 18:00 ⏱️' })).toBeVisible();
    await f.locator('[data-a="fx-succ"]').click();
    await expect(f).toHaveAttribute('data-ex', 'chin-up');
    await expect(f.locator('.cnt')).toHaveText('2/8');
    await f.locator('[data-a="fx-chiudi"]').click();
    await expect(page.locator(focus)).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveClass(/locked/);
    await expect(card(page, 'hack-squat').locator('.serie[data-i="0"]')).toHaveClass(/fatta/);
  });

  test('superset: la spunta della pos. 1 sposta la pagina sul partner (INV-096, INV-145)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await apriCard(page, 'australian-pull-up');               // il 🔍 di una card chiusa è nascosto, come nella 1.0 (r.735)
    await card(page, 'australian-pull-up').locator('[data-a="focus"]').click();
    const f = page.locator(focus);
    await expect(f).toHaveAttribute('data-ex', 'australian-pull-up');
    await f.locator('.serie[data-i="0"] [data-a="ck"]').click();
    await expect(f).toHaveAttribute('data-ex', 'push-up-sbarra');
  });

  test('«🧑‍🏫 Eseguito col personal trainer» → badge PT sulla card (INV-109)', async ({ page }) => {
    await apri(page, { ora: ORA_S2 });
    await card(page, 'hack-squat').locator('[data-a="focus"]').click();
    await page.locator(focus + ' [data-a="ptex"]').click();
    await expect(page.locator(focus + ' .fx-pt.on')).toBeVisible();
    await page.locator(focus + ' [data-a="fx-chiudi"]').click();
    await expect(card(page, 'hack-squat').locator('.ptbadge')).toHaveText('PT');
  });
});
