/* Suoni dell'app su Web Audio, zero file audio («Tactical Dark Forge», SPEC §6, decisione 7): click morbido sui tasti del
   tastierino, «check» a serie chiusa, doppio ping a fine recupero, accordo su record e fine seduta.
   - Sblocco: niente AudioContext finché non arriva un gesto che dà attivazione (click, touchend, keydown, pointerup non
     da mouse, pointerdown solo da mouse); WebKit su iOS sblocca il Web Audio solo da touchend o click, e un pointerdown da
     tocco lascerebbe il contesto sospeso. Ogni gesto dopo rifà resume() se il contesto non è 'running' (iOS lo mette
     'interrupted' dopo il background o una chiamata). Gli eventi sintetici (isTrusted false, come il click della label
     di aptica.ts) non contano.
   - Volume dalla preferenza della voce (gym_voce, per seduta): off → silenzio, bassa 0,35, media 0,70. Nessuna modifica a
     navigator.audioSession (come voce.ts: 'playback' fermerebbe la musica in cuffia). Per i suoni nati da un tocco vale il
     livello letto al gesto, prima che il gesto cambi lo stato: «✅ Chiudi e salva sessione» chiude la seduta prima delle
     feste, e a seduta chiusa livelloVoce torna 'bassa' (INV-135) anche se la seduta era su «Off».
   - Pagina nascosta: nessun suono (un suono tardivo è peggio del silenzio); se il contesto non torna 'running' entro
     150 ms il suono si scarta.
   - Decisione 7: suonano solo allenamento, timer e feste. La sezione Dati (Storico e fogli) resta solo aptica.
   feedback/ importa solo costanti, diagnostica, messaggi e la sua zona (contratto §3.0); i tipi da types.ts. */
import { annota } from '../errori/diagnostica.ts';
import type { Aptica, FirmaAptica, LivelloVoce, OrigineAptica } from '../types.ts';

export type EventoSuono = 'tasto' | 'serie' | 'fine-recupero' | 'record' | 'fine-seduta';

export interface MotoreSuono {
  /** Crea o riprende l'AudioContext; va chiamata dentro un gesto che dà attivazione. Idempotente. */
  sblocca(): void;
  /** Niente se livello 'off', pagina nascosta, contesto assente o non 'running' entro 150 ms. Con origine 'tocco' e un
   *  gesto da meno di 1 s il livello è quello del gesto; altrimenti quello di adesso. */
  suona(e: EventoSuono, origine?: OrigineAptica): void;
  disponibile(): boolean;
  /** true se l'ultimo gesto (click, touchend, pointerup, keydown) è avvenuto dentro `selettore` da meno di 1 s. */
  ultimoGestoIn(selettore: string): boolean;
}

/** Firma aptica → suono: nessuna modifica a types.ts né ai chiamanti. 'annulla': nessun suono; 'tap': vedi conSuono. */
export const SUONO_DI: Readonly<Partial<Record<FirmaAptica, EventoSuono>>> = {
  step: 'tasto', serie: 'serie', esercizio: 'serie', pr: 'record', volume: 'record', obiettivo: 'record',
  sessione: 'fine-seduta', recupero: 'fine-recupero', galoppo: 'fine-recupero',
};

export const VOLUME: Readonly<Record<LivelloVoce, number>> = { off: 0, bassa: 0.35, media: 0.7 };
/** Due suoni (non 'tasto') entro FINESTRA_MS: vince il più importante. */
export const PRIORITA: Readonly<Record<EventoSuono, number>> = { tasto: 0, serie: 1, 'fine-recupero': 2, record: 3, 'fine-seduta': 4 };
export const FINESTRA_MS = 400;
export const RAFFICA_TASTO_MS = 30;
export const ATTESA_RIPRESA_MS = 150;
export const GESTO_MS = 1000;
/** Dove nasce un gesto dell'allenamento (vista, modalità trainer, tastierino, Focus Bar) e del tour (D-T10): decisione 7. */
export const ZONE_ALLENAMENTO = '#view-workout, #focusHost, #cassetto, #focus-bar, #tutHost';
/** Firme che arrivano dal timer senza tocco (fine recupero, cavallo, plank finito). */
const DAL_TIMER: readonly FirmaAptica[] = ['recupero', 'galoppo', 'esercizio'];

type Contesto = Pick<AudioContext, 'state' | 'currentTime' | 'sampleRate' | 'destination' | 'resume' | 'createGain' |
  'createOscillator' | 'createBiquadFilter' | 'createDynamicsCompressor' | 'createBuffer' | 'createBufferSource'>;

interface Nota {
  f: number; tipo?: OscillatorType; da?: number; att?: number; dec?: number; picco: number;
  /** frequenza d'arrivo in 40 ms (il «tasto») */ a?: number;
  /** centesimi sotto la nota da cui sale nei primi 15 ms */ gliss?: number;
  /** tenuta dopo l'attacco, in s */ tieni?: number;
  /** passa-basso in Hz */ taglio?: number;
}

export function creaMotoreSuono(d: {
  win: Window; doc: Document; livello: () => LivelloVoce;
  creaContesto?: () => AudioContext | null; caso?: () => number; ora?: () => number;
}): MotoreSuono {
  const { win, doc, caso = Math.random } = d;
  const ora = d.ora ?? ((): number => performance.now());
  const Costruttore = (win as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (win as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const creaContesto = d.creaContesto
    ?? ((): AudioContext | null => (Costruttore ? new Costruttore({ latencyHint: 'interactive' }) : null));
  let ctx: Contesto | null = null;
  let master: GainNode | null = null;
  let rumore: AudioBuffer | null = null;
  /** L'ultimo gesto con gli antenati del bersaglio fissati in quel momento: la vista si ridisegna (innerHTML) prima che
   *  arrivi l'aptica della spunta, e il bottone toccato a quel punto non sta più dentro #view-workout o #cassetto. */
  let gesto: { percorso: readonly Element[]; t: number; livello: LivelloVoce } = { percorso: [], t: -Infinity, livello: 'bassa' };
  let ultimo: { t: number; e: EventoSuono; bus: GainNode } | null = null;
  let ultimoTasto = -Infinity;

  const sblocca = (): void => {
    try {
      if (!ctx) {
        const c = creaContesto();
        if (!c) return;
        ctx = c;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        comp.attack.value = 0.003;
        comp.release.value = 0.12;
        master = c.createGain();
        master.connect(comp).connect(c.destination);
        // un campione muto: su iOS sblocca l'uscita dentro il gesto
        const muto = c.createBufferSource();
        muto.buffer = c.createBuffer(1, 1, c.sampleRate);
        muto.connect(c.destination);
        muto.start(0);
        rumore = c.createBuffer(1, Math.ceil(c.sampleRate * 0.05), c.sampleRate);
        const dati = rumore.getChannelData(0);
        for (let i = 0; i < dati.length; i++) dati[i] = caso() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch((e: unknown) => { annota('debug', 'suono', e); });
    } catch (e) {
      annota('debug', 'suono', e);
    }
  };

  const suGesto = (e: Event): void => {
    if (!e.isTrusted) return;
    const percorso: Element[] = [];
    for (let n = e.target as Element | null; n && typeof n.matches === 'function'; n = n.parentElement) percorso.push(n);
    gesto = { percorso, t: ora(), livello: d.livello() };
    sblocca();
  };
  const opz: AddEventListenerOptions = { capture: true, passive: true };
  for (const tipo of ['click', 'touchend', 'keydown'] as const) doc.addEventListener(tipo, suGesto, opz);
  doc.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') suGesto(e); }, opz);
  doc.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') suGesto(e); }, opz);

  /** Una nota: oscillatore → inviluppo esponenziale (mai a 0) → passa-basso facoltativo → bus dell'evento. */
  const nota = (c: Contesto, bus: GainNode, v: Nota): void => {
    const t = c.currentTime + 0.005 + (v.da ?? 0), att = v.att ?? 0.003, tieni = v.tieni ?? 0, dec = v.dec ?? 0.1;
    const o = c.createOscillator(), g = c.createGain();
    o.type = v.tipo ?? 'sine';
    if (v.gliss) {
      o.frequency.setValueAtTime(v.f * 2 ** (-v.gliss / 1200), t);
      o.frequency.exponentialRampToValueAtTime(v.f, t + 0.015);
    } else o.frequency.setValueAtTime(v.f, t);
    if (v.a) o.frequency.exponentialRampToValueAtTime(v.a, t + 0.04);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v.picco, t + att);
    if (tieni) g.gain.setValueAtTime(v.picco, t + att + tieni);
    g.gain.exponentialRampToValueAtTime(0.0001, t + att + tieni + dec);
    let uscita: AudioNode = o.connect(g);
    if (v.taglio) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = v.taglio;
      uscita = uscita.connect(lp);
    }
    uscita.connect(bus);
    o.start(t);
    o.stop(t + att + tieni + dec + 0.05);
  };

  /** SPEC §6.3: tempi da currentTime + 5 ms. */
  const SINTESI: Readonly<Record<EventoSuono, (c: Contesto, bus: GainNode) => void>> = {
    tasto(c, bus) {
      nota(c, bus, { f: 180, a: 90, att: 0.002, dec: 0.06, picco: 0.22 });
      if (!rumore) return;
      const t = c.currentTime + 0.005, s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = rumore;
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      bp.Q.value = 0.8;
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);
      s.connect(bp).connect(g).connect(bus);
      s.start(t);
      s.stop(t + 0.01);
    },
    serie(c, bus) {
      nota(c, bus, { f: 987.8, dec: 0.09, picco: 0.28 });
      nota(c, bus, { f: 987.8 * 2, dec: 0.07, picco: 0.07 });
      nota(c, bus, { f: 1318.5, da: 0.055, gliss: 15, dec: 0.24, picco: 0.28 });
      nota(c, bus, { f: 1318.5 * 2, da: 0.055, dec: 0.12, picco: 0.07 });
    },
    'fine-recupero'(c, bus) {
      for (const [da, f] of [[0, 880], [0.16, 968]] as const) {
        nota(c, bus, { f, tipo: 'triangle', da, att: 0.002, dec: 0.14, picco: 0.32, taglio: 5000 });
        nota(c, bus, { f: f * 2, da, att: 0.002, dec: 0.1, picco: 0.1, taglio: 5000 });
      }
    },
    record(c, bus) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
        nota(c, bus, { f, da: k * 0.07, att: 0.008, dec: 0.6, picco: 0.14, taglio: 6000 });
        nota(c, bus, { f: f * 2 ** (4 / 1200), tipo: 'triangle', da: k * 0.07, att: 0.008, dec: 0.6, picco: 0.05, taglio: 6000 });
      });
    },
    /** «come record + sub sine F3»: ogni nota sine più triangle a +4 cent, nello stesso rapporto del record (0,05 su 0,14). */
    'fine-seduta'(c, bus) {
      nota(c, bus, { f: 174.6, att: 0.01, tieni: 1.1, dec: 0.5, picco: 0.1 });
      [349.23, 440, 523.25, 698.46].forEach((f, k) => {
        const tempi = { da: k * 0.09, att: 0.01, tieni: 1.1 - k * 0.09, dec: 0.5, taglio: 6000 };
        nota(c, bus, { f, ...tempi, picco: 0.12 });
        nota(c, bus, { f: f * 2 ** (4 / 1200), tipo: 'triangle', ...tempi, picco: 0.043 });
      });
    },
  };

  /** Raffica e precedenze (SPEC §6.2), poi la sintesi su un GainNode proprio dell'evento. */
  const esegui = (c: Contesto, e: EventoSuono, livello: LivelloVoce): void => {
    const adesso = ora();
    if (e === 'tasto') {
      if (adesso - ultimoTasto < RAFFICA_TASTO_MS) return;
      ultimoTasto = adesso;
    } else if (ultimo && adesso - ultimo.t < FINESTRA_MS) {
      if (PRIORITA[e] <= PRIORITA[ultimo.e]) return;                          // il meno importante si scarta
      ultimo.bus.gain.setTargetAtTime(0.0001, c.currentTime, 0.005);          // il precedente si spegne in ≈ 15 ms
    }
    if (!master) return;
    master.gain.value = VOLUME[livello];
    const bus = c.createGain();
    bus.connect(master);
    if (e !== 'tasto') ultimo = { t: adesso, e, bus };
    SINTESI[e](c, bus);
  };

  const livello = (o?: OrigineAptica): LivelloVoce => (o === 'tocco' && ora() - gesto.t < GESTO_MS ? gesto.livello : d.livello());
  const puoSuonare = (l: LivelloVoce): boolean => l !== 'off' && doc.visibilityState === 'visible';

  return {
    sblocca,
    suona(e, o) {
      const c = ctx, l = livello(o);
      if (!c || !puoSuonare(l)) return;
      try {
        if (c.state === 'running') { esegui(c, e, l); return; }
        const t0 = ora();
        c.resume().then(() => {
          if (c.state === 'running' && ora() - t0 <= ATTESA_RIPRESA_MS && puoSuonare(l)) esegui(c, e, l);
        }, (err: unknown) => { annota('debug', 'suono', err); });
      } catch (err) {
        annota('debug', 'suono', err);
      }
    },
    disponibile: () => ctx !== null || d.creaContesto !== undefined || Costruttore !== undefined,
    ultimoGestoIn(selettore) {
      return ora() - gesto.t < GESTO_MS && gesto.percorso.some((n) => n.matches(selettore));
    },
  };
}

/** Aptica che suona: vibra come prima (stesso booleano) e in più suona l'evento della firma. 'tap' suona 'tasto' solo
 *  se il gesto viene dal tastierino (#cassetto): tutti i tasti del numpad fanno lo stesso click, il resto dell'app no.
 *  Decisione 7: dal timer suonano solo fine recupero, cavallo e plank finito; dai tocchi solo quelli nati
 *  nell'allenamento (la sezione Dati e l'import restano solo aptica). La decisione si prende PRIMA di vibrare: il click
 *  sintetico della label di iOS non deve passare per l'ultimo gesto. */
export function conSuono(a: Aptica, s: MotoreSuono): Aptica {
  const evento = (f: FirmaAptica, o: OrigineAptica): EventoSuono | null => {
    if (f === 'tap') return s.ultimoGestoIn('#cassetto') ? 'tasto' : null;
    const e = SUONO_DI[f];
    if (!e) return null;
    if (o === 'sistema') return DAL_TIMER.includes(f) ? e : null;
    return e === 'tasto' || s.ultimoGestoIn(ZONE_ALLENAMENTO) ? e : null;
  };
  return {
    tipo: a.tipo,
    vibra(f, o) {
      const e = evento(f, o);
      const esito = a.vibra(f, o);
      if (e) s.suona(e, o);
      return esito;
    },
  };
}
