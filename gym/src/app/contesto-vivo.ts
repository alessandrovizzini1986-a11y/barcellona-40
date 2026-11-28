/* Contesto vivo (contratto §3.14, §4.4; INV-028, N-08, C-04, C-05): oggi, scheda, settimana e scheda piatta sempre
   giusti mentre l'app resta aperta. Si ricalcola a ogni evento dei dati (lo chiama app/servizi.ts), al rientro
   (visibilità, pageshow, focus: un solo ascoltatore in pwa/ciclo-vita.ts), ogni 30 s e alla mezzanotte locale più 1 s.
   «La seduta in corso vince sul calendario» (C-05): inCorso() = sessioneInCorso dello stato, e calcolaContesto (P03)
   tiene scheda e settimana della seduta finché non si chiude o si annulla. Nessuna scrittura, mai. */
import type { Contesto, Dominio, EpochMs, Sessione } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { prossimaMezzanotte } from '../catalogo/calendario.ts';
import { calcolaContesto } from '../dominio/contesto.ts';
import { tenta } from '../errori/diagnostica.ts';

export interface ContestoVivo {
  contesto(): Contesto;
  /** true se oggi/settimana/scheda/daSeduta sono cambiati (e allora ha già chiamato suCambio); idempotente, senza scritture. */
  ricalcola(): boolean;
  /** Ricalcola e (ri)pianifica il tick di 30 s e la mezzanotte. Idempotente: al rientro si richiama senza doppioni. */
  avvia(): void;
  /** Pagina nascosta: nessun timeout pendente (INV-230). */
  sospendi(): void;
}

/** Le quattro cose che, se cambiano, chiedono un ridisegno delle viste (§4.4). */
const chiave = (c: Contesto): string => c.oggi + '|' + String(c.scheda.id) + '|' + String(c.settimana) + '|' + (c.daSeduta ?? '');

/**
 * `suTick` (in più rispetto alla firma di §3.14, facoltativo): ogni 30 s e a ogni avvia(), anche se il Contesto non è
 * cambiato. Serve all'intestazione (ora, «N′ in corso») e alla Focus Bar in stato «seduta» (bp-3 §13.2), che vanno
 * aggiornate senza invalidare le viste.
 */
export function creaContestoVivo(d: {
  dominio: Dominio; adesso: () => EpochMs; inCorso: () => Sessione | null;
  pianifica: (f: () => void, ms: number) => number; annulla: (h: number) => void; suCambio: () => void;
  suTick?: () => void;
}): ContestoVivo {
  const calcola = (): Contesto => calcolaContesto(d.dominio, d.adesso(), d.inCorso());
  let ctx = calcola();
  let hTick: number | null = null;
  let hMezzanotte: number | null = null;

  const ferma = (): void => {
    if (hTick !== null) d.annulla(hTick);
    if (hMezzanotte !== null) d.annulla(hMezzanotte);
    hTick = null;
    hMezzanotte = null;
  };

  const vivo: ContestoVivo = {
    contesto() {
      // dopo un dominio.invalida() la scheda piatta va riletta dalla cache nuova (rev), anche senza un ricalcola()
      if (ctx.rev !== d.dominio.rev) ctx = calcola();
      return ctx;
    },
    ricalcola() {
      const prima = chiave(ctx);
      ctx = calcola();
      const cambiato = chiave(ctx) !== prima;
      if (cambiato) tenta('contesto', d.suCambio, 'errore');
      return cambiato;
    },
    avvia() {
      ferma();
      vivo.ricalcola();
      if (d.suTick) tenta('contesto', d.suTick, 'errore');
      pianificaTick();
      pianificaMezzanotte();
    },
    sospendi: ferma,
  };

  function pianificaTick(): void {
    hTick = d.pianifica(() => {
      hTick = null;
      vivo.ricalcola();
      if (d.suTick) tenta('contesto', d.suTick, 'errore');
      pianificaTick();
    }, COSTANTI.contestoMs);
  }

  /** setTimeout a prossimaMezzanotte + 1000 ms (§4.4): un secondo di margine contro gli orologi che scattano presto. */
  function pianificaMezzanotte(): void {
    const ora = d.adesso();
    hMezzanotte = d.pianifica(() => {
      hMezzanotte = null;
      vivo.ricalcola();
      pianificaMezzanotte();
    }, prossimaMezzanotte(ora) + 1000 - ora);
  }

  return vivo;
}
