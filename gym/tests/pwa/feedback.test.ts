// Aptica, voce e frasi (bp-2 §10–11, T-FB-01…06; INV-114, INV-135, INV-136, INV-140, N-03).
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS, HAP } from '../../src/costanti.ts';
import { APTICA_SWITCH_IOS, creaAptica } from '../../src/feedback/aptica.ts';
import { FRASI } from '../../src/feedback/frasi.ts';
import { creaVoce, livelloVoce, scegliVoce } from '../../src/feedback/voce.ts';
import type { FirmaAptica } from '../../src/types.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

function docFinto(vis: 'visible' | 'hidden' = 'visible', conSwitch = false) {
  const clic: number[] = [];
  const body = { appendChild: () => undefined };
  const doc = {
    visibilityState: vis, body,
    createElement: (tag: string) => {
      const el: Record<string, unknown> = { tag, setAttribute: () => undefined, appendChild: () => undefined, click: () => { clic.push(1); } };
      if (tag === 'input' && conSwitch) el.switch = false;
      return el;
    },
  };
  return { doc: doc as unknown as Document, clic, imposta: (v: 'visible' | 'hidden') => { doc.visibilityState = v; } };
}

describe('T-FB-01 aptica (INV-114)', () => {
  it('passa il pattern esatto di HAP, galoppo compreso; restituisce l\'esito di vibrate', () => {
    const chiamate: unknown[] = [];
    const nav = { vibrate: (p: number[]) => { chiamate.push(p); return true; } } as unknown as Navigator;
    const a = creaAptica({ nav, doc: docFinto().doc });
    expect(a.tipo).toBe('vibrate');
    for (const f of Object.keys(HAP) as FirmaAptica[]) expect(a.vibra(f, 'tocco')).toBe(true);
    expect(chiamate).toEqual(Object.values(HAP));
    expect(chiamate.at(-1)).toEqual([70, 60, 40, 50, 180, 90, 230]);
  });
  it('da nascosta non chiama; API assente o che lancia → false senza eccezioni', () => {
    let n = 0;
    const d = docFinto('hidden');
    const a = creaAptica({ nav: { vibrate: () => { n++; return true; } } as unknown as Navigator, doc: d.doc });
    expect(a.vibra('recupero', 'sistema')).toBe(false);
    expect(n).toBe(0);
    const senza = creaAptica({ nav: {} as Navigator, doc: docFinto().doc });
    expect(senza.tipo).toBe('nessuna');
    expect(senza.vibra('pr', 'tocco')).toBe(false);
    const rotta = creaAptica({ nav: { vibrate: () => { throw new Error('no'); } } as unknown as Navigator, doc: docFinto().doc });
    expect(rotta.vibra('tap', 'tocco')).toBe(false);
  });
  it('switch di iOS: spento per default; acceso solo per i tocchi', () => {
    expect(APTICA_SWITCH_IOS).toBe(false);
    const d = docFinto('visible', true);
    expect(creaAptica({ nav: {} as Navigator, doc: d.doc }).tipo).toBe('nessuna');
    const s = creaAptica({ nav: {} as Navigator, doc: d.doc, switchIos: true });
    expect(s.tipo).toBe('switch-ios');
    expect(s.vibra('recupero', 'sistema')).toBe(false);
    expect(s.vibra('serie', 'tocco')).toBe(true);
    expect(d.clic).toHaveLength(1);
    expect(creaAptica({ nav: {} as Navigator, doc: docFinto('visible', false).doc, switchIos: true }).tipo).toBe('nessuna');
  });
});

class Enunciato {
  lang = ''; voice: unknown = null; volume = 1; rate = 1; readonly text: string;
  constructor(text: string) { this.text = text; }
}

function finestraFinta(o: { voci?: { lang: string; localService: boolean; name: string }[]; senza?: boolean } = {}) {
  const log: string[] = [];
  const detti: Enunciato[] = [];
  const ascolti: (() => void)[] = [];
  let voci = o.voci ?? [];
  const ss = {
    paused: false,
    cancel: () => { log.push('cancel'); },
    resume: () => { log.push('resume'); },
    speak: (u: Enunciato) => { log.push('speak'); detti.push(u); },
    getVoices: () => voci,
    addEventListener: (_: string, f: () => void) => { ascolti.push(f); },
  };
  const win = (o.senza ? { SpeechSynthesisUtterance: Enunciato } : { speechSynthesis: ss, SpeechSynthesisUtterance: Enunciato }) as unknown as Window;
  return { win, log, detti, ss, cambiaVoci: (v: typeof voci) => { voci = v; for (const f of ascolti) f(); } };
}

describe('T-FB-02 voce: parla', () => {
  it('cancel prima di speak, it-IT, rate 1,05, volume 0,35 / 0,8 (INV-136)', () => {
    const f = finestraFinta();
    const d = docFinto();
    const storage = creaStorageFinto();
    const v = creaVoce({ win: f.win, doc: d.doc, storage, sessioneCorrente: () => 's1' });
    v.parla('Dieci secondi');
    expect(f.log).toEqual(['cancel', 'speak']);
    expect(f.detti[0]).toMatchObject({ text: 'Dieci secondi', lang: 'it-IT', rate: 1.05, volume: 0.35 });
    v.impostaLivello('media', 's1');
    v.parla('x');
    expect(f.detti[1]?.volume).toBe(0.8);
    v.parla('forzata', 'bassa');
    expect(f.detti[2]?.volume).toBe(0.35);
  });
  it('niente da nascosta, niente a livello off (salvo livello forzato), niente senza speechSynthesis', () => {
    const f = finestraFinta();
    const d = docFinto();
    const storage = creaStorageFinto();
    const v = creaVoce({ win: f.win, doc: d.doc, storage, sessioneCorrente: () => 's1' });
    v.impostaLivello('off', 's1');
    v.parla('x');
    expect(f.detti).toHaveLength(0);
    v.parla('prova', 'bassa');
    expect(f.detti).toHaveLength(1);
    d.imposta('hidden');
    v.parla('tardiva', 'media');
    expect(f.detti).toHaveLength(1);
    const senza = creaVoce({ win: finestraFinta({ senza: true }).win, doc: d.doc, storage, sessioneCorrente: () => null });
    expect(senza.disponibile()).toBe(false);
    expect(() => { senza.parla('x'); senza.zitta(); senza.sblocca(); }).not.toThrow();
  });
  it('voce italiana scelta; resume se in pausa; sblocca una sola volta a volume 0', () => {
    const f = finestraFinta({ voci: [{ lang: 'en-US', localService: true, name: 'en' }, { lang: 'it-IT', localService: true, name: 'Alice' }] });
    f.ss.paused = true;
    const v = creaVoce({ win: f.win, doc: docFinto().doc, storage: null, sessioneCorrente: () => null });
    v.parla('ciao');
    expect(f.log).toEqual(['cancel', 'resume', 'speak']);
    expect((f.detti[0]?.voice as { name: string }).name).toBe('Alice');
    v.sblocca();
    v.sblocca();
    expect(f.detti.filter((u) => u.text === '' && u.volume === 0)).toHaveLength(1);
  });
});

describe('T-FB-03 livelloVoce (INV-135) e N-03', () => {
  const raw = (lvl: string, sess: string | null): string => JSON.stringify({ lvl, sess });
  it('nessuna seduta → bassa; seduta diversa → bassa; stessa → salvato', () => {
    expect(livelloVoce(null, raw('media', 's1'))).toBe('bassa');
    expect(livelloVoce('s2', raw('media', 's1'))).toBe('bassa');
    expect(livelloVoce('s1', raw('media', 's1'))).toBe('media');
    expect(livelloVoce('s1', raw('off', 's1'))).toBe('off');
  });
  it('scelta senza seduta (sess null): vale senza seduta e per la seduta che nasce dopo, finché non si lega', () => {
    expect(livelloVoce(null, raw('off', null))).toBe('off');
    expect(livelloVoce('nuova', raw('off', null))).toBe('off');
    expect(livelloVoce('nuova', JSON.stringify({ lvl: 'media' }))).toBe('media');
  });
  it('valori rotti → bassa', () => {
    for (const r of [null, '{', 'null', '"media"', raw('alta', 's1'), '{"sess":"s1"}']) expect(livelloVoce('s1', r)).toBe('bassa');
    expect(livelloVoce('s1', JSON.stringify({ lvl: 'media', sess: 7 }))).toBe('bassa');
  });
  it('N-03: impostaLivello scrive solo gym_voce e non crea sedute', () => {
    const storage = creaStorageFinto();
    const v = creaVoce({ win: finestraFinta().win, doc: docFinto().doc, storage, sessioneCorrente: () => null });
    v.impostaLivello('media', null);
    expect(storage.dati()).toEqual({ [CHIAVI_LS.voce]: raw('media', null) });
    expect(storage.chiamate.filter((c) => c.metodo === 'setItem').map((c) => c.chiave)).toEqual([CHIAVI_LS.voce]);
    expect(v.livello()).toBe('media');
  });
  it('INV-135 (r.2749): Off scelto prima della seduta resta Off nella seduta che nasce con la prima spunta, non in quella dopo', () => {
    const f = finestraFinta();
    const storage = creaStorageFinto();
    let sess: string | null = null;
    const v = creaVoce({ win: f.win, doc: docFinto().doc, storage, sessioneCorrente: () => sess });
    v.impostaLivello('off', null);                 // pannello nell'hero, nessuna seduta
    sess = 'x';                                     // la prima spunta crea la seduta
    const scritture = storage.chiamate.filter((c) => c.metodo === 'setItem').length;
    expect(v.livello()).toBe('off');
    expect(storage.chiamate.filter((c) => c.metodo === 'setItem')).toHaveLength(scritture);   // livello() non scrive
    v.parla('Vai! Hack squat, serie 2');           // fine recupero
    expect(f.detti).toHaveLength(0);
    expect(storage.dati()[CHIAVI_LS.voce]).toBe(raw('off', 'x'));                             // legata alla seduta x
    expect(v.livello()).toBe('off');
    sess = null;                                    // seduta chiusa
    expect(v.livello()).toBe('bassa');
    sess = 'y';                                     // la seduta dopo riparte da bassa
    expect(v.livello()).toBe('bassa');
    v.parla('Dieci secondi');
    expect(f.detti.at(-1)?.volume).toBe(0.35);
  });
  it('anche sblocca() (primo tocco della seduta) lega la scelta; senza seduta non lega nulla', () => {
    const storage = creaStorageFinto();
    let sess: string | null = null;
    const v = creaVoce({ win: finestraFinta().win, doc: docFinto().doc, storage, sessioneCorrente: () => sess });
    v.impostaLivello('media', null);
    v.sblocca();
    expect(storage.dati()[CHIAVI_LS.voce]).toBe(raw('media', null));
    sess = 'x';
    v.sblocca();
    expect(storage.dati()[CHIAVI_LS.voce]).toBe(raw('media', 'x'));
    v.impostaLivello('off', 'x');
    v.sblocca();
    expect(storage.dati()[CHIAVI_LS.voce]).toBe(raw('off', 'x'));
  });
});

describe('T-FB-05 scegliVoce', () => {
  const v = (lang: string, localService: boolean, name = lang) => ({ lang, localService, name }) as SpeechSynthesisVoice;
  it('it-IT locale > it qualsiasi > null', () => {
    expect(scegliVoce([v('it-IT', false, 'rete'), v('it_IT', true, 'locale')])?.name).toBe('locale');
    expect(scegliVoce([v('en-GB', true), v('it-CH', false, 'ch')])?.name).toBe('ch');
    expect(scegliVoce([v('en-GB', true)])).toBeNull();
    expect(scegliVoce([])).toBeNull();
  });
});

describe('T-FB-06 catalogo delle frasi (INV-140)', () => {
  it('verbatim dalla 1.0', () => {
    expect(FRASI).toEqual({
      dieci: 'Dieci secondi', dieciPlank: 'Dieci secondi, tieni', stopPlank: 'Stop. Serie fatta.',
      esercizioFinito: 'Esercizio finito. Ora: ', fine: 'Allenamento finito, grande!', vai: 'Vai! ',
      voceBassa: 'Voce bassa', voceMedia: 'Voce media', prova: 'Vai! Hack squat, serie 1, 10 per lato, 6',
    });
  });
});
