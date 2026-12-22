/* E-PQ-02 (P12; INV-028, N-08, N-12; C-04, C-05; contratto §4.4): la settimana cambia a mezzanotte con l'app aperta,
   anche senza cambio di visibilità (contesto vivo), e i target vengono dal dominio sulla fixture: i valori attesi sono
   quelli che tests/integrazione/contesto-vivo.test.ts ricalcola col dominio vero in oro/settimana-e2e.json (un E2E non
   può importare il dominio). Poi: `focus` senza cambio di visibilità ricalcola (C-04); una seduta iniziata domenica
   alle 23:50 tiene target e seduta anche lunedì alle 00:10 (C-05). Infine INV-208: dopo «Azzera lo storico» la card
   mostra, senza ricaricare, gli stessi target che mostra l'app riaperta da zero. serviArchivio sempre attivo; dati
   sintetici. */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { leggiIDB } from '../aiuti/dati.ts';
import { impostaVisibilita } from '../aiuti/piattaforma.ts';
import { S, seduta, stato } from '../aiuti/fixture.ts';
import { apri, card, giorno, kgTxt, riga, sedute, spunta, tab, toast } from './aiuti.ts';
import { apriPaginaStorico } from '../aiuti/storico-pagine.ts';

interface Oro { esercizio: string; ora: { domenica: string; lunedi: string }; fixture: object[];
  attesi: Record<'1' | '2', { kg: number; targetTxt: string }> }
const oro = JSON.parse(readFileSync(new URL('../../tests/integrazione/oro/settimana-e2e.json', import.meta.url), 'utf8')) as Oro;
const EX = oro.esercizio;
const dati = (): object => stato(oro.fixture as Parameters<typeof stato>[0]);

/** La card dell'esercizio (giorno A) con la sua riga «Target settimana N · …» e il carico della prima serie. */
async function settimanaMostrata(page: Page, w: '1' | '2'): Promise<void> {
  await expect(card(page, EX).locator('.tgline')).toHaveText('Target settimana ' + w + ' · ' + oro.attesi[w].targetTxt.replace(/(\d)\.(\d)/g, '$1,$2'));
  await expect(riga(page, EX, 0).locator('[data-f="kg"]')).toHaveText(kgTxt(oro.attesi[w].kg));
}

test('E-PQ-02: domenica 23:59 → lunedì, la card e la Scheda passano alla settimana 2 senza cambio di visibilità', async ({ page }) => {
  await apri(page, { ora: oro.ora.domenica, idb: { stato: dati() } });
  await giorno(page, 'A');
  await settimanaMostrata(page, '1');
  await page.clock.runFor(2 * 60_000);                                          // mezzanotte + 1 s, pagina sempre visibile
  await settimanaMostrata(page, '2');
  await page.locator('nav.tabs button[data-v="plan"]').click();
  await expect(page.locator('#planHead')).toContainText('Settimana 2 di 6');
  // nascosta e di nuovo visibile: resta la settimana 2 (A2, INV-028)
  await page.locator('nav.tabs button[data-v="workout"]').click();
  await impostaVisibilita(page, 'hidden');
  await impostaVisibilita(page, 'visible');
  await settimanaMostrata(page, '2');
  expect(((await leggiIDB(page)).stato as { sessioni: unknown[] }).sessioni).toHaveLength(1);   // nessuna seduta nuova
});

test('N-12, C-04: `focus` senza cambio di visibilità ricalcola il Contesto (orologio saltato, nessun timer scattato)', async ({ page }) => {
  await apri(page, { ora: '2026-10-18T23:58:00+02:00', idb: { stato: dati() } });
  await giorno(page, 'A');
  await settimanaMostrata(page, '1');
  await page.clock.pauseAt(new Date('2026-10-18T23:58:05+02:00'));
  await page.clock.setSystemTime(new Date(oro.ora.lunedi));                     // il telefono ha dormito: niente timeout
  await page.clock.runFor(200);
  await settimanaMostrata(page, '1');                                           // senza un rientro nessuno se ne accorge
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await page.clock.runFor(200);                                                 // il frame del ridisegno
  await settimanaMostrata(page, '2');
});

test('C-05: spunta domenica alle 23:50, lunedì alle 00:10 stessi target e stessa seduta', async ({ page }) => {
  await apri(page, { ora: '2026-10-18T23:50:00+02:00', idb: { stato: dati() } });
  await giorno(page, 'A');
  await settimanaMostrata(page, '1');
  await spunta(page, EX, 0);
  await expect(page.locator('#view-workout .testata-seduta')).toHaveText('Scheda 2 · settimana 1 · seduta in corso');
  const [, nuova] = await sedute(page);
  expect(nuova).toMatchObject({ data: '2026-10-18', settimana: 1, chiusa: false });
  await page.clock.runFor(20 * 60_000);                                         // lunedì 00:10
  await expect(page.locator('#whenText')).toContainText('Lun 19 ott');
  await expect(card(page, EX).locator('.tgline')).toHaveText('Target settimana 1 · ' + oro.attesi['1'].targetTxt);
  await expect(riga(page, EX, 1).locator('[data-f="kg"]')).toHaveText(kgTxt(oro.attesi['1'].kg));
  await expect(page.locator('#view-workout .testata-seduta')).toHaveText('Scheda 2 · settimana 1 · seduta in corso');
  await spunta(page, EX, 1);
  await expect(riga(page, EX, 1)).toHaveClass(/fatta/);
  const tutte = await sedute(page);
  expect(tutte).toHaveLength(2);
  expect(tutte[1]?.id).toBe(nuova?.id);
  expect(tutte[1]).toMatchObject({ data: '2026-10-18', settimana: 1 });
  expect(tutte[1]?.esercizi[EX]?.slice(0, 2).map((x) => [x.kg, x.fatta])).toEqual([[oro.attesi['1'].kg, true], [oro.attesi['1'].kg, true]]);
});

test('INV-208: «Azzera lo storico» → la card torna ai target di base senza ricaricare (quelli dell\'app riaperta)', async ({ page }) => {
  page.on('dialog', (d) => { void d.accept(); });
  // settimana 5 della Scheda 2 con hack squat al massimo delle ripetizioni: in settimana 6 il target sale
  await apri(page, { idb: { stato: stato([
    seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A',
      esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 8)] } }),
    seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
  ]) } });
  await giorno(page, 'A');
  const tg = card(page, 'hack-squat').locator('.tgline');
  const conStoria = await tg.textContent();
  await page.evaluate(() => { (window as Window & { ihStessaPagina?: boolean }).ihStessaPagina = true; });

  await tab(page, 'history');
  await apriPaginaStorico(page, 'dati');
  const scaricato = page.waitForEvent('download');
  await page.locator('#btnWipeSess').click();
  await scaricato;
  await expect(toast(page, 'Storico azzerato · backup scaricato')).toBeVisible();
  await tab(page, 'workout');
  await giorno(page, 'A');
  await expect(tg).not.toHaveText(conStoria ?? '');
  const dopo = await tg.textContent();
  expect(await page.evaluate(() => (window as Window & { ihStessaPagina?: boolean }).ihStessaPagina)).toBe(true);

  // riferimento: la stessa app riaperta sullo storico vuoto
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ihAvvio === 'ok');
  await giorno(page, 'A');
  await expect(tg).toHaveText(dopo ?? '');
});
