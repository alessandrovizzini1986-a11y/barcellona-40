/* Cattura di un download (contratto §7.4, bp-5 §9.6). */
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';

/** Esegue `azione` e restituisce nome e contenuto (UTF-8) del file scaricato. */
export async function scaricato(page: Page, azione: () => Promise<void>): Promise<{ nome: string; testo: string }> {
  const [d] = await Promise.all([page.waitForEvent('download'), azione()]);
  const errore = await d.failure();
  if (errore !== null) throw new Error('Download fallito: ' + errore);
  return { nome: d.suggestedFilename(), testo: await readFile(await d.path(), 'utf8') };
}
