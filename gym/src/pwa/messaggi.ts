/* Messaggi pagina ↔ service worker (bp-2 §5.6). Nessun tipo DOM: il file è compilato sia con lib DOM (pagina) sia con
   lib WebWorker (src/sw/), ed è l'unico file fuori da src/sw/ che il SW può importare (C-02). */

/** Dalla pagina al SW: attivazione della versione in attesa o richiesta della versione. */
export type MessaggioAlSW = { tipo: 'SKIP_WAITING' } | { tipo: 'versione' };

/** Risposta del SW a { tipo: 'versione' }. */
export interface InfoVersione { tipo: 'versione'; versione: string; firmaShell: readonly string[]; file: number }
