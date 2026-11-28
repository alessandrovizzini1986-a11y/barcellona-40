/* E2E del superset (P08; INV-073, INV-082, INV-096, INV-097; bp-3 §14.2 punto 6). Scheda 2 giorno A: finiti i primi
   quattro esercizi tocca alla coppia A5 (Australian pull up → Push up alla sbarra, 3 giri, recupero 1'30" tra i giri). */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { S, seduta, statoV3 } from '../aiuti/fixture.ts';
import { OGGI_S2, ORA_S2, apri, card, riga, spunta, toast } from './aiuti.ts';

/** I primi quattro esercizi del giorno A tutti fatti (hack squat, chin up, leg curl, distensioni). */
function primiQuattro(): object {
  const inizio = new Date('2026-11-16T17:10:00+01:00').getTime();
  const quattro = (n: number) => Array.from({ length: n }, () => S(10, 8));
  return statoV3([{ ...seduta({ data: OGGI_S2, giorno: 'A', scheda: 2, settimana: 6, chiusa: false, inizio, id: OGGI_S2 + '-ss',
    esercizi: { 'hack-squat': quattro(4), 'chin-up': quattro(4), 'leg-curl-mono': quattro(3), 'distensioni-manubri': quattro(4) } }), fine: null }]);
}

const recupero = (page: Page) => page.locator('#focus-bar .fb--recupero');

test.describe('superset A5', () => {
  test('il gruppo viola «⇄ Superset · 3 giri» con le due card aperte (INV-082)', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: primiQuattro() });
    const g = page.locator('#workoutList .ssgroup[data-ss="A5"]');
    await expect(g.locator('.sshead')).toContainText('⇄ Superset · 3 giri');
    await expect(g.locator('.sshead')).toContainText('nessuna pausa tra i due · rec 1\'30" tra i giri');
    await expect(g.locator('article.ex:not(.chiuso)')).toHaveCount(2);
    await expect(card(page, 'australian-pull-up')).toHaveClass(/active/);
  });

  test('pos. 1 → «⇄ Subito …» senza timer; pos. 2 → «Giro 1 fatto · recupero»; l\'attivo alterna A, B, A (INV-073, 096, 097)', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: primiQuattro() });
    await spunta(page, 'australian-pull-up', 0);
    await expect(toast(page, '⇄ Subito Push up alla sbarra · giro 1 di 3')).toBeVisible();
    await expect(recupero(page)).toHaveCount(0);
    await expect(card(page, 'push-up-sbarra')).toHaveClass(/active/);
    await spunta(page, 'push-up-sbarra', 0);
    await expect(recupero(page)).toBeVisible();
    await expect(page.locator('#focus-bar [data-testid="fb-tempo"]')).toHaveText('1:30');
    await expect(card(page, 'australian-pull-up')).toHaveClass(/active/);
    await expect(riga(page, 'australian-pull-up', 1)).toHaveClass(/next/);
  });

  test('ultimo giro: il recupero porta il cavallo solo a fine coppia (INV-097, INV-118)', async ({ page }) => {
    await apri(page, { ora: ORA_S2, stato: primiQuattro() });
    for (let i = 0; i < 3; i++) {
      await spunta(page, 'australian-pull-up', i);
      await spunta(page, 'push-up-sbarra', i);
      if (i < 2) await page.locator('#focus-bar [data-a="fb-stop"]').click();
    }
    await page.clock.runFor(90_000);
    await expect(page.locator('#cavallata')).toHaveCount(1);
  });
});
