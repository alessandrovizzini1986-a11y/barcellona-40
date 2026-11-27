/* E-PQ-10c (bp-5 §8.4, §9.8; C-22): il modulo non arriva (asset .js bloccati) → dopo 10 s il riquadro della sentinella
   con «Ricarica» e «Scarica i dati»; il file scaricato contiene solo le chiavi gym_* di CHIAVI_SALVAGENTE.
   serviArchivio sempre attivo (C-11). Dati solo sintetici. Si esegue per la prima volta in P12. */
import { expect, test } from '@playwright/test';
import { serviArchivio } from '../aiuti/busta-node.ts';
import { scaricato } from '../aiuti/scaricato.ts';

test('E-PQ-10c: bundle bloccato → riquadro dopo 10 s; «Scarica i dati» solo con le chiavi gym_*', async ({ page, context }) => {
  await serviArchivio(context, { status: 404 });
  await context.route('**/assets/*.js', (r) => r.abort());
  await page.clock.install({ time: new Date('2026-11-20T18:00:00') });
  await page.addInitScript(() => {
    localStorage.setItem('gym_v1', '{"v":3,"sessioni":[]}');
    localStorage.setItem('gym_noauto', '1');
    localStorage.setItem('londra_preferiti', 'di un\'altra app');
  });
  await page.goto('./');
  const riquadro = page.locator('#ih-sentinella');
  await page.clock.runFor(9_000);
  await expect(riquadro).toBeHidden();
  await page.clock.runFor(2_000);
  await expect(riquadro).toBeVisible();
  await expect(riquadro).toContainText('IronHorse non riesce a partire');
  await expect(riquadro.locator('button')).toHaveText(['Ricarica', 'Scarica i dati']);
  const f = await scaricato(page, () => riquadro.locator('[data-sentinella="scarica"]').click());
  expect(f.nome).toMatch(/^ironhorse-salvagente-2026-11-20\.json$/);
  const x = JSON.parse(f.testo) as { formato: string; localStorage: Record<string, string | null> };
  expect(x.formato).toBe('ironhorse-salvagente');
  expect(Object.keys(x.localStorage).every((k) => k.startsWith('gym_') || k === 'palestra_dati_v1')).toBe(true);
  expect(x.localStorage.gym_v1).toBe('{"v":3,"sessioni":[]}');
  expect(f.testo).not.toContain('londra');
});
