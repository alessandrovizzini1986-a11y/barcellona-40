/* Voce astratta (contratto §3.7, bp-2 §11, INV-135/136): livelli off · bassa · media per seduta, sintesi italiana.
   Niente frasi da nascosta (una frase tardiva è peggio del silenzio). Nessuna modifica a navigator.audioSession:
   'playback' fermerebbe la musica in cuffia. */
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import type { LivelloVoce, Voce } from '../types.ts';

const LIVELLI: readonly LivelloVoce[] = ['off', 'bassa', 'media'];

/** gym_voce leggibile: { lvl, sess } con un livello valido; null se assente o rotto. */
function leggiScelta(raw: string | null): { lvl: LivelloVoce; sess: unknown } | null {
  if (raw === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null) return null;
  const { lvl, sess } = v as { lvl?: unknown; sess?: unknown };
  return LIVELLI.includes(lvl as LivelloVoce) ? { lvl: lvl as LivelloVoce, sess: sess ?? null } : null;
}

/** INV-135: il livello vale solo per la seduta in cui è stato scelto; un'altra seduta (o nessuna) → 'bassa'.
 *  N-03: scegliere senza seduta non la crea e scrive sess null. Nella 1.0 la scelta creava la seduta (r.2749) e valeva
 *  per quella: qui sess null vale anche per la seduta che nasce dopo, finché creaVoce non la lega a lei (lega()). */
export function livelloVoce(sessIdCorrente: string | null, raw: string | null): LivelloVoce {
  const s = leggiScelta(raw);
  if (!s) return 'bassa';
  return s.sess === null || s.sess === sessIdCorrente ? s.lvl : 'bassa';
}

/** r.2752–2758: prima it-IT/it_IT locale, poi qualsiasi it*. */
export function scegliVoce(voci: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return voci.find((v) => /^it[-_]IT/i.test(v.lang) && v.localService) ?? voci.find((v) => /^it/i.test(v.lang)) ?? null;
}

export function creaVoce(d: {
  win: Window; doc: Document; storage: Pick<Storage, 'getItem' | 'setItem'> | null; sessioneCorrente: () => string | null;
}): Voce {
  const ss: SpeechSynthesis | null = 'speechSynthesis' in d.win ? d.win.speechSynthesis : null;
  const enunciato = (testo: string): SpeechSynthesisUtterance =>
    new (d.win as Window & typeof globalThis).SpeechSynthesisUtterance(testo);
  let voceIt: SpeechSynthesisVoice | null = null;
  let cercata = false;
  let sbloccata = false;
  ss?.addEventListener('voiceschanged', () => { voceIt = null; cercata = false; });

  const scelta = (): SpeechSynthesisVoice | null => {
    if (!cercata && ss) {
      voceIt = scegliVoce(ss.getVoices());
      cercata = voceIt !== null;
    }
    return voceIt;
  };
  const leggi = (): string | null => {
    try {
      return d.storage?.getItem(CHIAVI_LS.voce) ?? null;
    } catch (e) {
      annota('debug', 'voce', e);
      return null;
    }
  };
  const scrivi = (l: LivelloVoce, sessId: string | null): void => {
    try {
      d.storage?.setItem(CHIAVI_LS.voce, JSON.stringify({ lvl: l, sess: sessId }));
    } catch (e) {
      annota('avviso', 'voce', e);
    }
  };
  /** Una scelta fatta senza seduta passa alla prima seduta in corso, così quella dopo torna 'bassa' (INV-135). Solo da
   *  parla() e sblocca(), mai da livello(): il disegno non scrive localStorage (§4.3). */
  const lega = (): void => {
    const s = leggiScelta(leggi());
    if (!s || s.sess !== null) return;
    const id = d.sessioneCorrente();
    if (id !== null) scrivi(s.lvl, id);
  };

  const voce: Voce = {
    disponibile: () => ss !== null,
    sblocca(): void {
      lega();
      if (!ss || sbloccata) return;
      sbloccata = true;
      try {
        const u = enunciato('');
        u.volume = 0;
        ss.speak(u);
      } catch (e) {
        annota('debug', 'voce', e);
      }
    },
    parla(testo: string, livello?: LivelloVoce): void {
      lega();
      if (!ss || d.doc.visibilityState !== 'visible') return;
      const lvl = livello ?? voce.livello();
      if (lvl === 'off') return;
      try {
        ss.cancel();
        if (ss.paused) ss.resume();
        const u = enunciato(testo);
        u.lang = 'it-IT';
        const v = scelta();
        if (v) u.voice = v;
        u.volume = COSTANTI.voce[lvl];
        u.rate = COSTANTI.voce.rate;
        ss.speak(u);
      } catch (e) {
        annota('debug', 'voce', e);
      }
    },
    zitta(): void {
      try {
        ss?.cancel();
      } catch (e) {
        annota('debug', 'voce', e);
      }
    },
    livello: () => livelloVoce(d.sessioneCorrente(), leggi()),
    impostaLivello: scrivi,
  };
  return voce;
}
