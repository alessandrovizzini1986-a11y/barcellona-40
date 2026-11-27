// StatoUi (bp-3 §4.2): valori iniziali, mai salvati.
import { describe, expect, it } from 'vitest';
import { creaStatoUi } from '../../src/ui/stato-ui.ts';

describe('creaStatoUi', () => {
  it('parte dalla tab data, senza giorno, fisarmonica vuota, periodo del report 56 (INV-174)', () => {
    const ui = creaStatoUi('proprietario', 'allenamento');
    expect(ui).toEqual({
      modo: 'proprietario', tab: 'allenamento', giorno: null, aperti: new Set(), chiusi: new Set(), attivoPrima: null,
      focus: { aperto: false, idx: 0 }, cassetto: null, mappa: { finestra: '7g', muscolo: null }, sedutaEspansa: new Set(),
      graficoEx: null, periodoReport: '56', luogoAttuale: null,
    });
    expect(creaStatoUi('trainer', 'storico')).toMatchObject({ modo: 'trainer', tab: 'storico' });
  });
  it('ogni chiamata ha i suoi insiemi', () => {
    const a = creaStatoUi('proprietario', 'allenamento'), b = creaStatoUi('proprietario', 'allenamento');
    a.aperti.add('x');
    expect(b.aperti.size).toBe(0);
  });
});
