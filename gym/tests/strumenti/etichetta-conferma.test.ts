// «✓ Conferma & Recupera»: i 7 casi di bp-3 §7.7 (INV-094, INV-096, INV-097), nell'ordine di esitoSpunta.
import { describe, expect, it } from 'vitest';
import { etichettaConferma } from '../../src/ui/strumenti/tastierino-logica.ts';
import { TESTI } from '../../src/ui/testi.ts';
import { cella, es } from './aiuti.ts';

describe('etichettaConferma (bp-3 §7.7)', () => {
  it('1. serie non fatta, rec > 0, non superset → «✓ Conferma & Recupera · {recTxt}»', () => {
    expect(etichettaConferma(cella(es('hack-squat'), 0))).toBe('✓ Conferma & Recupera · 2\'–3\'');
  });
  it('2. superset posizione 1 → «✓ Conferma · poi {partner}» (nessun timer, INV-096)', () => {
    expect(etichettaConferma(cella(es('curl-ez'), 0, { partner: es('french-press-ez') }))).toBe('✓ Conferma · poi French press con asta EZ');
  });
  it('3. superset posizione 2 con rec > 0 → «✓ Conferma & Recupera · {recTxt}» (INV-097)', () => {
    expect(etichettaConferma(cella(es('french-press-ez'), 0, { partner: es('curl-ez') }))).toBe('✓ Conferma & Recupera · 1\'30" tra i giri');
  });
  it('4. rec = 0 → «✓ Conferma»', () => {
    expect(etichettaConferma(cella({ ...es('leg-press'), rec: 0 }, 0))).toBe('✓ Conferma');
  });
  it('5. ultima serie del giorno → «✓ Conferma · fine allenamento» (vince sul superset, INV-094)', () => {
    expect(etichettaConferma(cella(es('hack-squat'), 3, { chiude: true }))).toBe('✓ Conferma · fine allenamento');
    expect(etichettaConferma(cella(es('curl-ez'), 2, { chiude: true, partner: es('french-press-ez') }))).toBe('✓ Conferma · fine allenamento');
  });
  it('6. serie già fatta → «✓ Salva modifiche» (vince su tutto: niente doppie celebrazioni)', () => {
    expect(etichettaConferma(cella(es('hack-squat'), 0, { fatta: true, chiude: true }))).toBe('✓ Salva modifiche');
  });
  it('7. campo RT fatte → «✓ Salva RT»', () => {
    expect(etichettaConferma({ rt: true })).toBe('✓ Salva RT');
  });
  it('i testi vengono dal catalogo (bp-3 §15)', () => {
    expect(TESTI['cassetto.conferma']).toBe('✓ Conferma & Recupera · {recTxt}');
    expect(TESTI['cassetto.salvaRT']).toBe('✓ Salva RT');
  });
});
