/* L'ultima scheda del catalogo, letta dai JSON con node:fs come fa oro-report.mjs (C-12, §7.6). I casi «dopo» degli
   E2E della Scheda e del Report seguono lei: una Scheda 3 aggiunta come solo dati non li rompe. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SchedaDef } from '../../src/types.ts';

const DATI = fileURLToPath(new URL('../../src/data/', import.meta.url));

/** La scheda con l'id più alto fra i file scheda-<id>.json: il catalogo le ordina per id. */
export const ULTIMA: SchedaDef = readdirSync(DATI).filter((f) => /^scheda-\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(DATI + f, 'utf8')) as SchedaDef)
  .reduce((a, b) => (b.id > a.id ? b : a));

/** Il giorno dopo la sua fine, a mezzogiorno UTC (a Roma è lo stesso giorno, con l'ora legale e senza): «dopo». */
export const DOPO_ULTIMA = new Date(Date.parse(ULTIMA.fine + 'T12:00:00Z') + 86_400_000).toISOString();

/** gg/mm/aa, come le date della testata e della riga di stampa. */
export const dataBreve = (iso: string): string => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4);
