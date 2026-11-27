/* Stato della UI (bp-3 §4.2, contratto §2 StatoUi): solo in memoria, mai salvato (bp-1 §16). */
import type { IdVista, ModoApp, StatoUi } from '../types.ts';

export function creaStatoUi(modo: ModoApp, tab: IdVista): StatoUi {
  return {
    modo,
    tab,
    giorno: null,
    aperti: new Set(),
    chiusi: new Set(),
    attivoPrima: null,
    focus: { aperto: false, idx: 0 },
    cassetto: null,
    mappa: { finestra: '7g', muscolo: null },
    sedutaEspansa: new Set(),
    graficoEx: null,
    periodoReport: '56',
    luogoAttuale: null,
  };
}
