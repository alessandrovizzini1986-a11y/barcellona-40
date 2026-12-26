/* Pannello voce (INV-139, r.2787–2793) e pannello «☀ Schermo» (bp-2 §7.1, C-28) nell'hero: puri. Sotto le tre modalità
   dello schermo c'è sempre la riga schermo.limite (§5.5); nell'app Android, dove a telefono bloccato la fine del timer
   la segnala il guscio con una notifica, la riga dice ciò che succede davvero secondo il permesso (LIMITE_NATIVO) e a
   notifiche spente offre «Attiva le notifiche». «Tactical Dark Forge», decisione 7: il livello della voce regola
   anche i suoni (feedback/suono.ts), quindi il pannello c'è sempre, anche senza speechSynthesis, così i suoni si possono
   spegnere; senza sintesi vocale si chiama «Suoni» (titolo e nome del gruppo) e non ha il bottone di prova della voce. Con
   la voce il markup resta quello di oggi, titolo «🔊 Voce» compreso («Voce e suoni» a 360 px andrebbe a capo parola per
   parola). */
import type { LivelloVoce, ModalitaSchermo } from '../../types.ts';
import { esc } from '../dom.ts';
import { testo } from '../testi.ts';

const LIVELLI: readonly [LivelloVoce, string][] = [['off', 'Off'], ['bassa', 'Bassa'], ['media', 'Media']];
const MODALITA: readonly [ModalitaSchermo, string][] = [['seduta', 'Seduta'], ['timer', 'Timer'], ['mai', 'Off']];
/** Al posto di schermo.limite nell'app Android, secondo ciò che il guscio può fare a telefono bloccato: la notifica
 *  (permesso dato, o non ancora saputo), solo la frase a voce (notifiche spente), niente (spente, e voce su Off: `niente`;
 *  spente, e sul telefono il motore di sintesi non c'è: `muto`). Il guscio tiene solo i timer (recupero, tenuta): del
 *  cronometro EMOM/AMRAP, che conta nella pagina, a telefono bloccato non arriva nulla, e la riga lo dice. */
export const LIMITE_NATIVO = {
  notifica: 'A telefono bloccato ti avviso alla fine del recupero e della tenuta, non durante EMOM e AMRAP: tieni attive le notifiche di IronHorse.',
  voce: 'Le notifiche di IronHorse sono spente: a telefono bloccato la fine del recupero te la dico solo a voce.',
  niente: 'Le notifiche di IronHorse sono spente e la voce è su Off: a telefono bloccato a fine recupero non ti avviso.',
  muto: 'Le notifiche di IronHorse sono spente e sul telefono manca la voce: a telefono bloccato a fine recupero non ti avviso.',
} as const;
export const ATTIVA_NOTIFICHE = 'Attiva le notifiche';
/** Nell'app Android col motore di sintesi senza una voce italiana (voce-stato): la voce resta quella che c'è. */
export const SENZA_ITALIANO = 'Sul telefono manca la voce italiana: Impostazioni → Sintesi vocale → installa l\'italiano.';

export function pannelloVoce(disponibile: boolean, livello: LivelloVoce, senzaItaliano = false): string {
  return '<div class="voce"><span>' + (disponibile ? '🔊 Voce' : '🔊 Suoni') +
    '</span><div class="seg" role="group" aria-label="' + (disponibile ? 'Volume della voce' : 'Volume dei suoni') + '">' +
    LIVELLI.map(([l, t]) => '<button data-a="voce" data-v="' + l + '" class="' + (l === livello ? 'on' : '') + '" aria-pressed="' +
      String(l === livello) + '">' + t + '</button>').join('') +
    '</div>' + (disponibile ? '<button class="prova" data-a="voceprova" aria-label="Prova la voce">▶︎</button>' : '') + '</div>' +
    (senzaItaliano ? '<p class="limite">' + esc(SENZA_ITALIANO) + '</p>' : '');
}

/** `nativo`: nell'app Android, che cosa segnala la fine del timer a telefono bloccato (chiave di LIMITE_NATIVO). */
export function pannelloSchermo(modalita: ModalitaSchermo, nativo: keyof typeof LIMITE_NATIVO | null = null): string {
  return '<div class="schermo"><div class="voce"><span>☀ Schermo</span><div class="seg" role="group" aria-label="Schermo acceso">' +
    MODALITA.map(([m, t]) => '<button data-a="schermo" data-v="' + m + '" class="' + (m === modalita ? 'on' : '') + '" aria-pressed="' +
      String(m === modalita) + '">' + t + '</button>').join('') +
    '</div></div><p class="limite">' + esc(nativo ? LIMITE_NATIVO[nativo] : testo('schermo.limite')) + '</p>' +
    (nativo && nativo !== 'notifica' ? '<button type="button" class="attiva" data-a="notifiche">' + ATTIVA_NOTIFICHE + '</button>' : '') + '</div>';
}
