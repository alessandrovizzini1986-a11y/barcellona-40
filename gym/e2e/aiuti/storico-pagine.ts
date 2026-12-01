/* Navigazione fra riepilogo e pagine di dettaglio dello Storico (vista.ts, riepilogo.ts): il riepilogo #storicoHub
   con le card `button.hcard[data-a="pag"]`, il dettaglio #storicoPag con «‹ Storico» e una `section.spag` per pagina. */
import { expect, type Page } from '@playwright/test';

export type PaginaStorico = 'seduta' | 'scheda' | 'muscoli' | 'progressi' | 'sedute' | 'dati';

export const cardStorico = (page: Page, p: PaginaStorico) => page.locator('#storicoHub button.hcard[data-a="pag"][data-p="' + p + '"]');
export const sezioneStorico = (page: Page, p: PaginaStorico) => page.locator('#storicoPag section.spag[data-p="' + p + '"]');

/** Torna al riepilogo con «‹ Storico» (se è aperta una pagina) e aspetta che sia di nuovo visibile. */
export async function tornaAlRiepilogo(page: Page): Promise<void> {
  if (await page.locator('#storicoPag').isVisible()) await page.locator('#storicoPag [data-a="pag-indietro"]').click();
  await expect(page.locator('#storicoHub')).toBeVisible();
}

/** Apre una pagina di dettaglio dal riepilogo (tornandoci prima se serve) e aspetta che sia visibile. */
export async function apriPaginaStorico(page: Page, p: PaginaStorico): Promise<void> {
  if (await sezioneStorico(page, p).isVisible()) return;
  await tornaAlRiepilogo(page);
  await cardStorico(page, p).click();
  await expect(sezioneStorico(page, p)).toBeVisible();
}
