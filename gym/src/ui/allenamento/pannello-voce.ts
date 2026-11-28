/* Pannello voce (INV-139, r.2787–2793) e pannello «☀ Schermo» (bp-2 §7.1, C-28) nell'hero: puri. La voce si nasconde
   se il browser non ha speechSynthesis; sotto le tre modalità dello schermo c'è sempre la riga schermo.limite (§5.5). */
import type { LivelloVoce, ModalitaSchermo } from '../../types.ts';
import { esc } from '../dom.ts';
import { testo } from '../testi.ts';

const LIVELLI: readonly [LivelloVoce, string][] = [['off', 'Off'], ['bassa', 'Bassa'], ['media', 'Media']];
const MODALITA: readonly [ModalitaSchermo, string][] = [['seduta', 'Seduta'], ['timer', 'Timer'], ['mai', 'Off']];

export function pannelloVoce(disponibile: boolean, livello: LivelloVoce): string {
  if (!disponibile) return '';
  return '<div class="voce"><span>🔊 Voce</span><div class="seg" role="group" aria-label="Volume della voce">' +
    LIVELLI.map(([l, t]) => '<button data-a="voce" data-v="' + l + '" class="' + (l === livello ? 'on' : '') + '" aria-pressed="' +
      String(l === livello) + '">' + t + '</button>').join('') +
    '</div><button class="prova" data-a="voceprova" aria-label="Prova la voce">▶︎</button></div>';
}

export function pannelloSchermo(modalita: ModalitaSchermo): string {
  return '<div class="schermo"><div class="voce"><span>☀ Schermo</span><div class="seg" role="group" aria-label="Schermo acceso">' +
    MODALITA.map(([m, t]) => '<button data-a="schermo" data-v="' + m + '" class="' + (m === modalita ? 'on' : '') + '" aria-pressed="' +
      String(m === modalita) + '">' + t + '</button>').join('') +
    '</div></div><p class="limite">' + esc(testo('schermo.limite')) + '</p></div>';
}
