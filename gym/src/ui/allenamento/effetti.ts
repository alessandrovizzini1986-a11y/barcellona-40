/* Esecutore degli effetti del dominio (contratto §3.10, §4.3; inventario §8.8): esitoSpunta, esitoMaxSenzaReps,
   esitoChiusura producono una lista; qui si applica IN ORDINE, senza deciderne nessuno. Una sola vibrazione per
   spunta l'ha già scelta il dominio (INV-095). */
import type { EffettoSpunta, Servizi } from '../../types.ts';

export function applicaEffetti(s: Servizi, effetti: readonly EffettoSpunta[]): void {
  for (const e of effetti) {
    switch (e.tipo) {
      case 'toast':
        if (e.stile) s.toast(e.testo, e.stile);
        else s.toast(e.testo);
        break;
      case 'vibra': s.aptica.vibra(e.firma, 'tocco'); break;
      case 'festa': s.celebra.festa(e.icona, e.testo, e.firma, e.n); break;
      case 'timer': s.motore.avvia({ sec: e.sec, label: e.label, tipo: e.timer, cavallo: e.cavallo }); break;
      case 'stopTimer': s.motore.ferma(); break;
      // INV-096/097: in modalità trainer il superset sposta la pagina sul partner (la vista la ridisegna)
      case 'focusIdx': s.ui.focus.idx = e.idx; break;
      // INV-090: GPS silenzioso, che non scrive (C-35)
      case 'gps': s.luogo.rileva(false); break;
      // INV-089: il cassetto passa al campo delle ripetizioni
      case 'chiediReps': s.cassetto.apri({ exId: e.exId, i: e.i, campo: 'reps' }); break;
    }
  }
}
