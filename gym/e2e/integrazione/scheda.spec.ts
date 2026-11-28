/* E-PQ-03 (P12; INV-027, INV-032, N-08; C-05; bp-1 §7): il cambio di scheda a mezzanotte con l'app aperta. L'ultimo
   giorno della Scheda 1 → dopo mezzanotte le card sono della Scheda 2; una seduta della Scheda 1 iniziata alle 23:50
   tiene la Scheda 1 oltre la mezzanotte e si chiude lì, poi le card sono della Scheda 2; dopo la fine dell'ultima scheda
   la tab Scheda dice «Periodo concluso» (r.2004). Le schede si leggono dai JSON (§7.4: nessun test assume che siano
   due). serviArchivio sempre attivo; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { aggiungiGiorni, apri, schede, scheda, sedute, spunta, tab } from './aiuti.ts';

const S1 = scheda(1), S2 = scheda(2);
const ids = (id: number): Set<string> => new Set(scheda(id).giorni.flatMap((g) => g.esercizi.map((e) => e.id)));
/** Le card mostrate sono tutte della scheda `id`. */
async function cardDi(page: Page, id: number): Promise<void> {
  await expect.poll(async () => {
    const mostrate = await page.locator('#workoutList article.ex').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset['ex'] ?? ''));
    return mostrate.length > 0 && mostrate.every((x) => ids(id).has(x));
  }).toBe(true);
}

test('E-PQ-03: l\'ultimo giorno della Scheda 1 alle 23:59:30 → dopo mezzanotte le card della Scheda 2', async ({ page }) => {
  expect(S1.fine).toBe('2026-10-11');
  expect(S2.inizio).toBe('2026-10-12');
  await apri(page, { ora: '2026-10-11T23:59:30+02:00' });
  await cardDi(page, 1);
  await page.clock.runFor(60_000);
  await cardDi(page, 2);
  await tab(page, 'plan');
  await expect(page.locator('#planHead')).toContainText(S2.nome);
  await expect(page.locator('#planHead')).toContainText('Settimana 1 di ' + String(S2.settimane));
  expect(await sedute(page)).toEqual([]);
});

test('E-PQ-03, C-05: seduta della Scheda 1 iniziata alle 23:50 dell\'11/10 → dopo mezzanotte si chiude ancora come S1', async ({ page }) => {
  await apri(page, { ora: '2026-10-11T23:50:00+02:00' });
  const primo = await page.locator('#workoutList article.ex.active').getAttribute('data-ex') ?? '';
  expect(ids(1).has(primo)).toBe(true);
  await spunta(page, primo, 0);
  await expect(page.locator('#view-workout .testata-seduta')).toHaveText(S1.nome + ' · settimana ' + String(S1.settimane) + ' · seduta in corso');
  await page.clock.runFor(11 * 60_000);                                         // 00:01 del 12/10
  await expect(page.locator('#whenText')).toContainText('Lun 12 ott');
  await cardDi(page, 1);
  await page.locator('#btnCloseSession').click();
  await expect.poll(async () => (await sedute(page))[0]?.chiusa).toBe(true);
  const [s] = await sedute(page);
  expect(s).toMatchObject({ scheda: 1, settimana: S1.settimane, data: '2026-10-11', chiusa: true });
  expect(s?.esercizi[primo]?.[0]?.fatta).toBe(true);
  await cardDi(page, 2);                                                        // chiusa la seduta, il calendario
  await expect(page.locator('#view-workout .testata-seduta')).toBeHidden();
});

test('INV-032: dopo la fine dell\'ultima scheda la tab Scheda dice «Periodo concluso»', async ({ page }) => {
  const ultima = schede().at(-1);
  if (!ultima) throw new Error('nessuna scheda');
  await apri(page, { ora: aggiungiGiorni(ultima.fine, 3) + 'T12:00:00Z' });
  await tab(page, 'plan');
  await expect(page.locator('#planHead')).toContainText('Periodo concluso: resta visibile la settimana ' + String(ultima.settimane));
  await expect(page.locator('#planHead')).toContainText(ultima.nome);
});
