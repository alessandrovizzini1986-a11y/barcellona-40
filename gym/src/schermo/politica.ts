/* Politica dello schermo acceso (contratto §3.7, bp-2 §7.1, D-11): pura. Modalità 'seduta' predefinita: acceso dalla
   prima spunta alla chiusura, spento dopo 20 minuti senza tocchi né timer; timer e RT lo tengono sempre acceso (A1,
   INV-134); mai in vista trainer. N-06: Parti/Pausa dell'RT passano di qui e non scavalcano un plank in corso. */
import { COSTANTI } from '../costanti.ts';
import type { ModalitaSchermo } from '../types.ts';

export interface IngressoPolitica {
  modalita: ModalitaSchermo; trainer: boolean;
  /** timer in corso o scaduto da ≤ 10 s (barra ancora su) */
  timerAttivo: boolean;
  rtInCorsa: boolean;
  /** sessioneInCorso (C-16): mai una seduta «dimenticata» né una fantasma */
  sedutaInCorso: boolean;
  msDaUltimoTocco: number;
}

export function serveSchermo(i: IngressoPolitica): boolean {
  if (i.trainer || i.modalita === 'mai') return false;
  if (i.timerAttivo || i.rtInCorsa) return true;
  return i.modalita === 'seduta' && i.sedutaInCorso && i.msDaUltimoTocco < COSTANTI.inattivitaSchermoMs;
}

/** gym_schermo_v1 contiene il nome della modalità; qualunque altra cosa → 'seduta'. */
export function leggiModalitaSchermo(raw: string | null): ModalitaSchermo {
  return raw === 'timer' || raw === 'mai' || raw === 'seduta' ? raw : 'seduta';
}
