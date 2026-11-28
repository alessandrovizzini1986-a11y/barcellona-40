// applicaEffetti con servizi finti (P08; contratto §3.10, §4.3): gli effetti del dominio si applicano IN ORDINE,
// senza aggiungerne né toglierne.
import { describe, expect, it } from 'vitest';
import type { EffettoSpunta } from '../../src/types.ts';
import { applicaEffetti } from '../../src/ui/allenamento/effetti.ts';
import { banco } from './aiuti.ts';

describe('applicaEffetti', () => {
  it('ogni tipo di effetto, nell\'ordine dato', () => {
    const b = banco();
    const effetti: EffettoSpunta[] = [
      { tipo: 'toast', testo: 'Sessione iniziata alle 18:00 ⏱️', stile: 'good' },
      { tipo: 'gps' },
      { tipo: 'festa', icona: '🏆', testo: 'RECORD · Hack squat 12.5 kg', firma: 'pr', n: 44 },
      { tipo: 'toast', testo: 'senza stile', stile: null },
      { tipo: 'vibra', firma: 'serie' },
      { tipo: 'timer', sec: 150, label: 'Hack squat', cavallo: true, timer: 'recupero' },
      { tipo: 'focusIdx', idx: 3 },
      { tipo: 'stopTimer' },
      { tipo: 'chiediReps', exId: 'hack-squat', i: 3 },
    ];
    applicaEffetti(b.s, effetti);
    expect(b.registro).toEqual([
      'toast:Sessione iniziata alle 18:00 ⏱️', 'luogo.rileva:false', 'festa', 'toast:senza stile', 'vibra:serie', 'motore.avvia',
      'motore.ferma', 'cassetto.apri:hack-squat:3:reps',
    ]);
    expect(b.toast).toEqual([{ testo: 'Sessione iniziata alle 18:00 ⏱️', stile: 'good' }, { testo: 'senza stile', stile: undefined }]);
    expect(b.feste).toEqual([{ icona: '🏆', testo: 'RECORD · Hack squat 12.5 kg', firma: 'pr', n: 44 }]);
    expect(b.avvii).toEqual([{ sec: 150, label: 'Hack squat', tipo: 'recupero', cavallo: true }]);
    expect(b.s.ui.focus.idx).toBe(3);
  });

  it('festa senza firma: nessuna vibrazione in più (INV-095)', () => {
    const b = banco();
    applicaEffetti(b.s, [{ tipo: 'festa', icona: '🎉', testo: 'ALLENAMENTO COMPLETATO', firma: null, n: 60 }]);
    expect(b.vibra).toEqual([]);
    expect(b.feste[0]?.firma).toBeNull();
  });

  it('lista vuota: niente', () => {
    const b = banco();
    applicaEffetti(b.s, []);
    expect(b.registro).toEqual([]);
  });
});
