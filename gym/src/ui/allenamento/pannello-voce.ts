/* Pannello voce (INV-139, r.2787–2793) e pannello «☀ Schermo» (bp-2 §7.1, C-28) nell'hero: puri. Sotto le tre modalità
   dello schermo c'è sempre la riga schermo.limite (§5.5); nell'app Android, dove a telefono bloccato la fine del timer
   la segnala il guscio, la riga dice quello (LIMITE_NATIVO). «Tactical Dark Forge», decisione 7: il livello della voce regola
   anche i suoni (feedback/suono.ts), quindi il pannello c'è sempre, anche senza speechSynthesis, così i suoni si possono
   spegnere; senza sintesi vocale si chiama «Suoni» (titolo e nome del gruppo) e non ha il bottone di prova della voce. Con
   la voce il markup resta quello di oggi, titolo «🔊 Voce» compreso («Voce e suoni» a 360 px andrebbe a capo parola per
   parola). */
import type { LivelloVoce, ModalitaSchermo } from '../../types.ts';
import { esc } from '../dom.ts';
import { testo } from '../testi.ts';

const LIVELLI: readonly [LivelloVoce, string][] = [['off', 'Off'], ['bassa', 'Bassa'], ['media', 'Media']];
const MODALITA: readonly [ModalitaSchermo, string][] = [['seduta', 'Seduta'], ['timer', 'Timer'], ['mai', 'Off']];
/** Al posto di schermo.limite nell'app Android: dice da cosa dipende, così resta vera anche a notifiche negate. */
export const LIMITE_NATIVO = 'Anche a telefono bloccato ti avviso a fine recupero: tieni attive le notifiche di IronHorse.';

export function pannelloVoce(disponibile: boolean, livello: LivelloVoce): string {
  return '<div class="voce"><span>' + (disponibile ? '🔊 Voce' : '🔊 Suoni') +
    '</span><div class="seg" role="group" aria-label="' + (disponibile ? 'Volume della voce' : 'Volume dei suoni') + '">' +
    LIVELLI.map(([l, t]) => '<button data-a="voce" data-v="' + l + '" class="' + (l === livello ? 'on' : '') + '" aria-pressed="' +
      String(l === livello) + '">' + t + '</button>').join('') +
    '</div>' + (disponibile ? '<button class="prova" data-a="voceprova" aria-label="Prova la voce">▶︎</button>' : '') + '</div>';
}

export function pannelloSchermo(modalita: ModalitaSchermo, timerNativo = false): string {
  return '<div class="schermo"><div class="voce"><span>☀ Schermo</span><div class="seg" role="group" aria-label="Schermo acceso">' +
    MODALITA.map(([m, t]) => '<button data-a="schermo" data-v="' + m + '" class="' + (m === modalita ? 'on' : '') + '" aria-pressed="' +
      String(m === modalita) + '">' + t + '</button>').join('') +
    '</div></div><p class="limite">' + esc(timerNativo ? LIMITE_NATIVO : testo('schermo.limite')) + '</p></div>';
}
