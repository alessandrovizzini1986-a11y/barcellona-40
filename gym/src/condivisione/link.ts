/* «🔗 Link per Stefano» (bp-5 §6.2, INV-200, INV-201): …/gym/trainer.html#k=<chiave>. Web Share se c'è; AbortError
   (foglio chiuso) → niente, né prompt né toast (corregge INV-201); share assente o rifiutato → appunti + toast; appunti
   negati → mostraLink (foglio col link selezionabile, niente prompt()). condivisione/ non importa ui/testi.ts (§3.0):
   i tre testi sono quelli di ui/testi.ts (link.titolo, link.testo, link.copiato), ripetuti qui alla lettera. */
import type { StileToast } from '../types.ts';
import { linkTrainer } from '../crypto/chiave.ts';
import { annota } from '../errori/diagnostica.ts';

const TITOLO = 'Alessandro Vizzini · report allenamenti';
const TESTO = 'Ciao! Qui trovi i miei allenamenti sempre aggiornati: storico, target vs eseguito e report da salvare in PDF.';
const COPIATO = 'Link copiato: mandalo a Stefano';

const nome = (e: unknown): string =>
  typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string' ? (e as { name: string }).name : '';

/** `share` va passato legato (navigator.share.bind(navigator)). */
export async function condividiLink(d: { base: URL; chiave: string; vista?: 'report'; share?: Navigator['share'];
  clipboard?: Pick<Clipboard, 'writeText'>; mostraLink: (url: string) => void; toast: (t: string, s?: StileToast) => void }): Promise<void> {
  const url = linkTrainer(d.base, d.chiave, d.vista);
  if (d.share) {
    try {
      await d.share({ title: TITOLO, text: TESTO, url });
      return;
    } catch (e) {
      if (nome(e) === 'AbortError') return;
      annota('info', 'link', e);                     // NotAllowedError o altro: si prova con gli appunti
    }
  }
  if (d.clipboard) {
    try {
      await d.clipboard.writeText(url);
      d.toast(COPIATO, 'good');
      return;
    } catch (e) {
      annota('info', 'link', e);
    }
  }
  d.mostraLink(url);
}
