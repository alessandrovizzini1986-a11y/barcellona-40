// Suoni su Web Audio («Tactical Dark Forge», SPEC §6, decisione 7) con un AudioContext finto: sblocco solo da gesti che
// danno attivazione, volume dal livello della voce, silenzio da nascosta o col contesto fermo, raffica, precedenze entro
// 400 ms, conSuono (stesso booleano dell'aptica, 'tap' solo dal tastierino, Dati solo aptica).
import { describe, expect, it } from 'vitest';
import {
  ATTESA_RIPRESA_MS, FINESTRA_MS, GESTO_MS, PRIORITA, RAFFICA_TASTO_MS, SUONO_DI, VOLUME, ZONE_ALLENAMENTO, conSuono, creaMotoreSuono,
} from '../../src/feedback/suono.ts';
import type { MotoreSuono } from '../../src/feedback/suono.ts';
import type { Aptica, FirmaAptica, LivelloVoce } from '../../src/types.ts';

/* ───────── AudioContext finto: registra oscillatori (frequenza iniziale e tipo), bus e volume del master ───────── */

class Param {
  value = 0;
  readonly log: string[] = [];
  setValueAtTime(v: number, t: number): this { this.log.push('set ' + String(v) + '@' + t.toFixed(3)); return this; }
  exponentialRampToValueAtTime(v: number, t: number): this { this.log.push('exp ' + String(v) + '@' + t.toFixed(3)); return this; }
  setTargetAtTime(v: number, t: number, k: number): this { this.log.push('target ' + String(v) + '@' + t.toFixed(3) + '/' + String(k)); return this; }
}
class Nodo {
  readonly uscite: Nodo[] = [];
  connect<T extends Nodo>(n: T): T { this.uscite.push(n); return n; }
}
class Guadagno extends Nodo { readonly gain = new Param(); }
class Oscillatore extends Nodo {
  type = 'sine';
  readonly frequency = new Param();
  avviato: number | null = null;
  start(t: number): void { this.avviato = t; }
  stop(): void { /* niente */ }
}

function contestoFinto(o: { stato?: AudioContextState; riprende?: 'subito' | 'mai' | 'tardi' } = {}) {
  const oscillatori: Oscillatore[] = [];
  const guadagni: Guadagno[] = [];
  const sorgenti: { start: number | null }[] = [];
  let riprendi: (() => void) | null = null;
  const ctx = {
    state: o.stato ?? 'running',
    currentTime: 10,
    sampleRate: 48_000,
    destination: new Nodo(),
    resumeChiamate: 0,
    resume(): Promise<void> {
      ctx.resumeChiamate++;
      if (o.riprende === 'mai') return new Promise(() => undefined);
      return new Promise<void>((ok) => {
        riprendi = () => { ctx.state = 'running'; ok(); };
        if (o.riprende !== 'tardi') riprendi();
      });
    },
    createGain: () => { const g = new Guadagno(); guadagni.push(g); return g; },
    createOscillator: () => { const x = new Oscillatore(); oscillatori.push(x); return x; },
    createBiquadFilter: () => Object.assign(new Nodo(), { type: '', frequency: new Param(), Q: new Param() }),
    createDynamicsCompressor: () => Object.assign(new Nodo(), { threshold: new Param(), ratio: new Param(), attack: new Param(), release: new Param() }),
    createBuffer: (_c: number, n: number) => { const dati = new Float32Array(n); return { length: n, getChannelData: () => dati }; },
    createBufferSource: () => {
      const s = Object.assign(new Nodo(), { buffer: null, start(t: number) { s.avviato = t; }, stop() { /* niente */ }, avviato: null as number | null });
      sorgenti.push({ get start() { return s.avviato; } });
      return s;
    },
  };
  return { ctx, oscillatori, guadagni, sorgenti, riprendiOra: () => { riprendi?.(); } };
}

/* ───────── documento finto: ascoltatori in cattura, bersagli con closest(), visibilità comandabile ───────── */

type Ascoltatore = (e: Event) => void;
function docFinto() {
  const ascolti = new Map<string, { f: Ascoltatore; o: unknown }[]>();
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (tipo: string, f: Ascoltatore, o: unknown) => { ascolti.set(tipo, [...(ascolti.get(tipo) ?? []), { f, o }]); },
  };
  /** Un bottone dentro `zona` (l'id di un antenato: '#cassetto', '#view-workout', '#view-history'…). */
  const el = (zona: string) => ({
    matches: () => false,
    parentElement: { matches: (sel: string) => sel.split(',').map((x) => x.trim()).includes(zona), parentElement: null },
  });
  const gesto = (tipo: string, zona = '#view-workout', extra: Record<string, unknown> = {}): void => {
    const e = { type: tipo, isTrusted: true, target: el(zona), ...extra } as unknown as Event;
    for (const a of ascolti.get(tipo) ?? []) a.f(e);
  };
  return { doc, ascolti, gesto, documento: doc as unknown as Document };
}

function banco(o: { livello?: LivelloVoce; stato?: AudioContextState; riprende?: 'subito' | 'mai' | 'tardi'; senza?: boolean } = {}) {
  const c = contestoFinto(o);
  const d = docFinto();
  let livello: LivelloVoce = o.livello ?? 'bassa';
  let adesso = 1000;
  let creati = 0;
  const motore = creaMotoreSuono({
    win: {} as Window, doc: d.documento, livello: () => livello, caso: () => 0.5, ora: () => adesso,
    creaContesto: () => { if (o.senza) return null; creati++; return c.ctx as unknown as AudioContext; },
  });
  const bus = (): Guadagno[] => c.guadagni.filter((g) => g.uscite[0] === c.guadagni[0]);
  return {
    ...c, ...d, motore, bus,
    creati: () => creati,
    master: () => c.guadagni[0]!,
    imposta: (l: LivelloVoce) => { livello = l; },
    avanti: (ms: number) => { adesso += ms; },
  };
}
const frequenze = (b: ReturnType<typeof banco>): number[] => b.oscillatori.map((o) => Number(/set ([\d.]+)@/.exec(o.frequency.log[0] ?? '')?.[1]));
const attesa = (): Promise<void> => new Promise((ok) => { setTimeout(ok, 0); });

describe('sblocco (SPEC §6.2): solo da gesti che danno attivazione', () => {
  it('niente contesto al caricamento né con un pointerdown da tocco o un pointerup da mouse', () => {
    const b = banco();
    expect(b.creati()).toBe(0);
    b.gesto('pointerdown', '#view-workout', { pointerType: 'touch' });
    b.gesto('pointerup', '#view-workout', { pointerType: 'mouse' });
    expect(b.creati()).toBe(0);
    b.motore.suona('serie');
    expect(b.oscillatori).toHaveLength(0);
  });

  it.each([
    ['click', {}], ['touchend', {}], ['keydown', {}], ['pointerup', { pointerType: 'touch' }], ['pointerdown', { pointerType: 'mouse' }],
  ] as const)('contesto creato e running dopo %s', (tipo, extra) => {
    const b = banco({ stato: 'suspended' });
    b.gesto(tipo, '#view-workout', extra);
    expect(b.creati()).toBe(1);
    expect(b.ctx.resumeChiamate).toBe(1);
    expect(b.ctx.state).toBe('running');
    b.gesto('click');
    expect(b.creati()).toBe(1);                                 // idempotente
    expect(b.ctx.resumeChiamate).toBe(1);                       // già running: nessun resume
  });

  it('ascoltatori su document in cattura e passivi; un campione muto suona allo sblocco; rumore di 50 ms creato una volta', () => {
    const b = banco();
    for (const t of ['click', 'touchend', 'keydown', 'pointerup', 'pointerdown']) {
      expect(b.ascolti.get(t)?.map((a) => a.o), t).toEqual([{ capture: true, passive: true }]);
    }
    b.gesto('click');
    expect(b.sorgenti.map((s) => s.start)).toEqual([0]);
    b.gesto('click');
    expect(b.sorgenti).toHaveLength(1);
  });

  it('ogni gesto dopo rifà resume() se iOS ha messo il contesto in «interrupted»; gli eventi sintetici non contano', () => {
    const b = banco();
    b.gesto('click');
    b.ctx.state = 'interrupted';
    const sintetico = { type: 'click', isTrusted: false, target: { matches: () => true, parentElement: null } } as unknown as Event;
    for (const a of b.ascolti.get('click') ?? []) a.f(sintetico);
    expect(b.ctx.resumeChiamate).toBe(0);
    b.gesto('touchend');
    expect(b.ctx.resumeChiamate).toBe(1);
    expect(b.ctx.state).toBe('running');
  });

  it('senza Web Audio (creaContesto null) niente errori e niente suoni', () => {
    const b = banco({ senza: true });
    expect(() => { b.gesto('click'); b.motore.suona('record'); }).not.toThrow();
    expect(b.oscillatori).toHaveLength(0);
    expect(creaMotoreSuono({ win: {} as Window, doc: docFinto().documento, livello: () => 'bassa' }).disponibile()).toBe(false);
    expect(b.motore.disponibile()).toBe(true);
  });
});

describe('suona: livello, visibilità, contesto fermo', () => {
  it('volume dal livello della voce: bassa 0,35, media 0,70; off → silenzio', () => {
    expect(VOLUME).toEqual({ off: 0, bassa: 0.35, media: 0.7 });
    const b = banco();
    b.gesto('click');
    b.motore.suona('serie');
    expect(b.master().gain.value).toBe(0.35);
    expect(b.oscillatori).toHaveLength(4);
    b.imposta('media');
    b.avanti(FINESTRA_MS);
    b.motore.suona('record');
    expect(b.master().gain.value).toBe(0.7);
    b.imposta('off');
    b.avanti(FINESTRA_MS);
    const prima = b.oscillatori.length;
    b.motore.suona('fine-seduta');
    expect(b.oscillatori).toHaveLength(prima);
  });

  it('pagina nascosta → silenzio (niente suoni a telefono bloccato)', () => {
    const b = banco();
    b.gesto('click');
    b.doc.visibilityState = 'hidden';
    b.motore.suona('fine-recupero');
    expect(b.oscillatori).toHaveLength(0);
  });

  it('contesto non running: resume() e suono solo se riparte entro 150 ms, altrimenti si scarta', async () => {
    const b = banco({ riprende: 'tardi' });
    b.gesto('click');
    b.riprendiOra();
    b.ctx.state = 'suspended';
    b.motore.suona('serie');
    b.avanti(ATTESA_RIPRESA_MS + 1);
    b.riprendiOra();
    await attesa();
    expect(b.oscillatori).toHaveLength(0);                      // ripartito troppo tardi
    b.ctx.state = 'suspended';
    b.motore.suona('serie');
    b.avanti(ATTESA_RIPRESA_MS);
    b.riprendiOra();
    await attesa();
    expect(b.oscillatori).toHaveLength(4);                      // entro 150 ms: suona
    const fermo = banco({ riprende: 'mai', stato: 'suspended' });
    fermo.gesto('click');
    fermo.motore.suona('record');
    await attesa();
    expect(fermo.oscillatori).toHaveLength(0);
  });
});

describe('livello al gesto (cancello finale P14, giro 2): «Off» vale anche per le feste di chiusura', () => {
  // «✅ Chiudi e salva sessione» chiude la seduta (modifica('chiusura')) e solo dopo applica le feste: a quel punto
  // livelloVoce non trova più la seduta e torna 'bassa' (INV-135). Il gesto in cattura ha letto il livello prima.
  it('origine tocco: vale il livello letto al gesto, anche se nel gestore la seduta si chiude', () => {
    const b = banco({ livello: 'off' });
    b.gesto('click');
    b.imposta('bassa');                                         // seduta chiusa: gym_voce non è più della seduta corrente
    b.motore.suona('record', 'tocco');
    b.avanti(FINESTRA_MS);
    b.motore.suona('fine-seduta', 'tocco');
    expect(b.oscillatori).toHaveLength(0);
    const m = banco({ livello: 'media' });
    m.gesto('touchend');
    m.imposta('bassa');
    m.motore.suona('fine-seduta', 'tocco');
    expect(m.master().gain.value).toBe(0.7);
    expect(m.oscillatori.length).toBeGreaterThan(0);
  });

  it('origine sistema, nessuna origine o gesto vecchio di 1 s: vale il livello di adesso', () => {
    const b = banco({ livello: 'bassa' });
    b.gesto('click');
    b.imposta('off');                                           // il tocco su «Off» stesso: il gesto ha letto 'bassa'
    b.motore.suona('fine-recupero', 'sistema');
    b.motore.suona('fine-recupero');
    expect(b.oscillatori).toHaveLength(0);
    const v = banco({ livello: 'off' });
    v.gesto('click');
    v.imposta('bassa');
    v.avanti(GESTO_MS);
    v.motore.suona('serie', 'tocco');
    expect(v.master().gain.value).toBe(0.35);
    expect(v.oscillatori).toHaveLength(4);
  });

  it('conSuono passa al motore l\'origine dell\'aptica', () => {
    const chiamate: [string, string | undefined][] = [];
    const m: MotoreSuono = {
      sblocca: () => undefined, disponibile: () => true, suona: (e, o) => { chiamate.push([e, o]); },
      ultimoGestoIn: () => true,
    };
    const s = conSuono(apticaFinta(true).a, m);
    s.vibra('sessione', 'tocco');
    s.vibra('recupero', 'sistema');
    expect(chiamate).toEqual([['fine-seduta', 'tocco'], ['fine-recupero', 'sistema']]);
  });
});

describe('sintesi (SPEC §6.3)', () => {
  it('note e forme d\'onda di ogni evento; tempi da currentTime + 5 ms; mai a 0', () => {
    const casi: [Parameters<MotoreSuono['suona']>[0], number[]][] = [
      ['tasto', [180]],
      ['serie', [987.8, 1975.6, 1318.5 * 2 ** (-15 / 1200), 2637]],
      ['fine-recupero', [880, 1760, 968, 1936]],
      ['record', [523.25, 523.25 * 2 ** (4 / 1200), 659.25, 659.25 * 2 ** (4 / 1200), 783.99, 783.99 * 2 ** (4 / 1200), 1046.5, 1046.5 * 2 ** (4 / 1200)]],
      ['fine-seduta', [174.6, 349.23, 349.23 * 2 ** (4 / 1200), 440, 440 * 2 ** (4 / 1200), 523.25, 523.25 * 2 ** (4 / 1200), 698.46, 698.46 * 2 ** (4 / 1200)]],
    ];
    for (const [e, attese] of casi) {
      const b = banco();
      b.gesto('click');
      b.motore.suona(e);
      expect(frequenze(b).map((f) => Math.round(f * 100) / 100), e).toEqual(attese.map((f) => Math.round(f * 100) / 100));
      expect(b.oscillatori[0]!.avviato, e).toBeCloseTo(10.005, 6);
      for (const g of b.guadagni.slice(1)) for (const r of g.gain.log) expect(r, e).not.toMatch(/^exp 0@/);
    }
    const r = banco();
    r.gesto('click');
    r.motore.suona('fine-recupero');
    expect(r.oscillatori.map((o) => o.type)).toEqual(['triangle', 'sine', 'triangle', 'sine']);
    expect(r.oscillatori[2]!.avviato).toBeCloseTo(10.165, 6);   // secondo ping a 160 ms
    const s = banco();
    s.gesto('click');
    s.motore.suona('fine-seduta');                                 // come record (sine + triangle per nota) + sub sine F3
    expect(s.oscillatori.map((o) => o.type)).toEqual(['sine', ...Array<string[]>(4).fill(['sine', 'triangle']).flat()]);
    const t = banco();
    t.gesto('click');
    t.motore.suona('tasto');
    expect(t.oscillatori[0]!.frequency.log).toEqual(['set 180@10.005', 'exp 90@10.045']);
    expect(t.sorgenti).toHaveLength(2);                           // campione muto + rumore
  });
});

describe('raffica e precedenze (SPEC §6.2)', () => {
  it('tasto al massimo uno ogni 30 ms', () => {
    const b = banco();
    b.gesto('click', '#cassetto');
    b.motore.suona('tasto');
    b.avanti(RAFFICA_TASTO_MS - 1);
    b.motore.suona('tasto');
    expect(b.oscillatori).toHaveLength(1);
    b.avanti(1);
    b.motore.suona('tasto');
    expect(b.oscillatori).toHaveLength(2);
  });

  it('serie poi fine-recupero entro 400 ms: il primo si spegne in ≈ 15 ms e suona il secondo (ultimo plank)', () => {
    expect(PRIORITA['fine-seduta']).toBeGreaterThan(PRIORITA.record);
    expect(PRIORITA.record).toBeGreaterThan(PRIORITA['fine-recupero']);
    expect(PRIORITA['fine-recupero']).toBeGreaterThan(PRIORITA.serie);
    const b = banco();
    b.gesto('click');
    b.motore.suona('serie');
    const [primo] = b.bus();
    b.avanti(100);
    b.motore.suona('fine-recupero');
    expect(primo!.gain.log).toEqual(['target 0.0001@10.000/0.005']);
    expect(b.bus()).toHaveLength(2);
    expect(frequenze(b).slice(4)).toEqual([880, 1760, 968, 1936]);
  });

  it('fine-recupero poi serie entro 400 ms: il secondo si scarta; dopo 400 ms suona', () => {
    const b = banco();
    b.gesto('click');
    b.motore.suona('fine-recupero');
    b.avanti(FINESTRA_MS - 1);
    b.motore.suona('serie');
    expect(b.bus()).toHaveLength(1);
    expect(b.bus()[0]!.gain.log).toEqual([]);
    b.avanti(1);
    b.motore.suona('serie');
    expect(b.bus()).toHaveLength(2);
  });

  it('il tasto non entra nelle precedenze', () => {
    const b = banco();
    b.gesto('click', '#cassetto');
    b.motore.suona('record');
    b.motore.suona('tasto');
    expect(b.bus()).toHaveLength(2);
    expect(b.bus()[0]!.gain.log).toEqual([]);
  });
});

/* ───────── conSuono ───────── */

function apticaFinta(esito: boolean) {
  const chiamate: [FirmaAptica, string][] = [];
  const a: Aptica = { tipo: 'vibrate', vibra: (f, o) => { chiamate.push([f, o]); return esito; } };
  return { a, chiamate };
}
function motoreFinto(zona: string | null) {
  const suonati: string[] = [];
  const m: MotoreSuono = {
    sblocca: () => undefined, disponibile: () => true, suona: (e) => { suonati.push(e); },
    ultimoGestoIn: (sel) => zona !== null && sel.split(',').map((x) => x.trim()).includes(zona),
  };
  return { m, suonati };
}

describe('conSuono (SPEC §6.1, §6.4, decisione 7)', () => {
  it('SUONO_DI: la firma aptica sceglie il suono; annulla e tap fuori', () => {
    expect(SUONO_DI).toEqual({
      step: 'tasto', serie: 'serie', esercizio: 'serie', pr: 'record', volume: 'record', obiettivo: 'record',
      sessione: 'fine-seduta', recupero: 'fine-recupero', galoppo: 'fine-recupero',
    });
    expect(ZONE_ALLENAMENTO).toBe('#view-workout, #focusHost, #cassetto, #focus-bar, #tutHost');   // D-T10: anche il tour
  });

  it('vibra come prima e restituisce lo stesso booleano; tipo invariato', () => {
    for (const esito of [true, false]) {
      const { a, chiamate } = apticaFinta(esito);
      const { m, suonati } = motoreFinto('#view-workout');
      const s = conSuono(a, m);
      expect(s.tipo).toBe('vibrate');
      expect(s.vibra('serie', 'tocco')).toBe(esito);
      expect(chiamate).toEqual([['serie', 'tocco']]);
      expect(suonati).toEqual(['serie']);
    }
  });

  it('tap suona il tasto solo dopo un gesto dentro #cassetto; step sempre (cifre e passi del tastierino)', () => {
    const dal = motoreFinto('#cassetto');
    const s = conSuono(apticaFinta(true).a, dal.m);
    s.vibra('tap', 'tocco');
    s.vibra('step', 'tocco');
    s.vibra('annulla', 'tocco');
    expect(dal.suonati).toEqual(['tasto', 'tasto']);
    for (const zona of ['#view-workout', '#focus-bar', '#view-history', null]) {
      const fuori = motoreFinto(zona);
      conSuono(apticaFinta(true).a, fuori.m).vibra('tap', 'tocco');
      expect(fuori.suonati, String(zona)).toEqual([]);
    }
  });

  it('dai tocchi solo l\'allenamento (vista, modalità trainer, tastierino, Focus Bar) e il tour (D-T10); la sezione Dati resta solo aptica', () => {
    for (const zona of ['#view-workout', '#focusHost', '#cassetto', '#focus-bar', '#tutHost']) {
      const { m, suonati } = motoreFinto(zona);
      const s = conSuono(apticaFinta(true).a, m);
      for (const f of ['serie', 'esercizio', 'pr', 'volume', 'obiettivo', 'sessione'] as const) s.vibra(f, 'tocco');
      expect(suonati, zona).toEqual(['serie', 'serie', 'record', 'record', 'record', 'fine-seduta']);
    }
    for (const zona of ['#view-history', '#sheetHost', '#view-plan', null]) {
      const { a, chiamate } = apticaFinta(true);
      const { m, suonati } = motoreFinto(zona);
      const s = conSuono(a, m);
      s.vibra('obiettivo', 'tocco');                 // ripristino fatto
      s.vibra('serie', 'tocco');                     // storico pronto
      expect(suonati, String(zona)).toEqual([]);
      expect(chiamate, String(zona)).toHaveLength(2); // l'aptica resta
    }
  });

  it('dal timer (origine sistema) solo fine recupero, cavallo e plank finito; il ripristino automatico all\'avvio tace', () => {
    const { m, suonati } = motoreFinto(null);
    const s = conSuono(apticaFinta(false).a, m);
    for (const f of ['recupero', 'galoppo', 'esercizio', 'obiettivo'] as const) s.vibra(f, 'sistema');
    expect(suonati).toEqual(['fine-recupero', 'fine-recupero', 'serie']);
  });

  it('decide prima di vibrare: il click sintetico della label di iOS non cambia l\'ultimo gesto', () => {
    let zona = '#cassetto';
    const m: MotoreSuono = {
      sblocca: () => undefined, disponibile: () => true, suona: (e) => { suonati.push(e); },
      ultimoGestoIn: (sel) => sel.includes(zona),
    };
    const suonati: string[] = [];
    const a: Aptica = { tipo: 'switch-ios', vibra: () => { zona = 'body'; return true; } };
    expect(conSuono(a, m).vibra('tap', 'tocco')).toBe(true);
    expect(suonati).toEqual(['tasto']);
  });
});

describe('ultimoGestoIn', () => {
  it('vero per un gesto dentro il selettore da meno di 1 s', () => {
    const b = banco();
    expect(b.motore.ultimoGestoIn('#cassetto')).toBe(false);
    b.gesto('touchend', '#cassetto');
    expect(b.motore.ultimoGestoIn('#cassetto')).toBe(true);
    expect(b.motore.ultimoGestoIn('#view-history')).toBe(false);
    b.avanti(999);
    expect(b.motore.ultimoGestoIn('#cassetto')).toBe(true);
    b.avanti(1);
    expect(b.motore.ultimoGestoIn('#cassetto')).toBe(false);
    b.gesto('keydown', '#view-history');
    expect(b.motore.ultimoGestoIn('#cassetto')).toBe(false);
  });

  it('la zona si fissa al gesto: se la vista si ridisegna e il bottone esce dal DOM, il gesto resta dentro la zona', () => {
    const b = banco();
    const vista = { matches: (sel: string) => sel.includes('#view-workout'), parentElement: null };
    const bottone = { matches: () => false, parentElement: vista as unknown };
    for (const a of b.ascolti.get('click') ?? []) a.f({ type: 'click', isTrusted: true, target: bottone } as unknown as Event);
    bottone.parentElement = null;                                 // innerHTML della vista dopo il commit della spunta
    expect(b.motore.ultimoGestoIn(ZONE_ALLENAMENTO)).toBe(true);
  });
});
