/* Schermo acceso nell'app Android (capacità «schermo» del ponte): al posto del wake lock, che nella WebView non è
   affidabile, il guscio tiene acceso lo schermo finché glielo si chiede. Nessun gesto richiesto e nessun rilascio a
   pagina nascosta: lo stato è solo 'attivo' o 'libero', e cambia quando il guscio conferma. Il messaggio parte solo
   quando la richiesta cambia (il gestore chiama imposta() a ogni tocco); un rifiuto si ritenta alla chiamata dopo. */
import type { Ponte } from '../nativo/ponte.ts';
import type { StatoSchermo } from '../types.ts';
import type { ControlloSchermo } from './wakelock.ts';

export function creaControlloSchermoNativo(ponte: Ponte): ControlloSchermo {
  let attivo = false;
  const ascolti = new Set<(s: StatoSchermo) => void>();
  const stato = (): StatoSchermo => (attivo ? 'attivo' : 'libero');

  function imposta(serve: boolean): void {
    if (serve === attivo || !ponte.invia({ tipo: 'schermo', acceso: serve })) return;
    attivo = serve;
    for (const cb of ascolti) cb(stato());
  }

  return {
    imposta,
    stato,
    suCambio(cb: (s: StatoSchermo) => void): () => void {
      ascolti.add(cb);
      return () => { ascolti.delete(cb); };
    },
    distruggi(): void {
      imposta(false);
      ascolti.clear();
    },
  };
}
