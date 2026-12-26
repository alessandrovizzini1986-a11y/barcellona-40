/* Suggerimento di installazione (contratto §3.7, bp-2 §13.2): su iPhone l'app installata protegge i dati dalla
   cancellazione dopo 7 giorni senza visite (WebKit, bp-2 §2.5) e tiene il wake lock da iOS 18.4. Dentro l'app Android
   (window.IronHorseNativo) l'app è installata per definizione: nessun invito. */
import { creaPonte } from '../nativo/ponte.ts';

export function eInstallata(win: Window): boolean {
  if (creaPonte(win).presente) return true;
  if ((win.navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  try {
    return win.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;                                  // matchMedia assente (WebView molto vecchie)
  }
}

/** 'ios' su WebKit mobile (navigator.standalone esiste solo lì) quando l'app non è installata. */
export function suggerisciInstallazione(win: Window): 'ios' | 'nessuno' {
  return 'standalone' in win.navigator && !eInstallata(win) ? 'ios' : 'nessuno';
}
