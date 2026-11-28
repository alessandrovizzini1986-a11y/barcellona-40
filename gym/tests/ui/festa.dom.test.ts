// Celebrazioni (INV-115, 117, 119, 237): coriandoli e medaglia, «VAI CAVALLO!», riduci movimento, precaricamento.
// «Tactical Dark Forge» (SPEC §4.10, §9): coriandoli dai token, cavallo SVG clonato da un template, cavallo nella medaglia
// di fine seduta e dei record, nessun nodo a pagina nascosta.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Aptica } from '../../src/types.ts';
import { CAVALLO_DEFS, CAVALLO_SVG } from '../../src/ui/componenti/cavallo.ts';
import { FIRME_CAVALLO, creaCelebrazioni } from '../../src/ui/componenti/festa.ts';

const vibra = vi.fn<Aptica['vibra']>(() => true);
const aptica: Aptica = { tipo: 'vibrate', vibra };
const finestra = (ridotto: boolean): Window =>
  ({ matchMedia: (q: string) => ({ matches: ridotto && q.includes('reduced-motion') }) }) as unknown as Window;
const CORIANDOLI = ['var(--ambra)', 'var(--ambra-chiaro)', 'var(--smeraldo)', 'var(--smeraldo-chiaro)', 'var(--ciano-el-chiaro)',
  'var(--corallo-chiaro)', 'var(--testo)'];

/** document.visibilityState comandabile (happy-dom lo tiene a 'visible'). */
function visibilita(v: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
}

beforeEach(() => {
  vi.useFakeTimers();
  vibra.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('festa (INV-115)', () => {
  it('n coriandoli coi 7 colori dei token a rotazione, medaglia con icona e testo, tutto via dopo 2400 ms', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.festa('🏆', 'Record · Hack squat 22.5 kg', 'pr', 44);
    expect(vibra).toHaveBeenCalledWith('pr', 'tocco');
    const coriandoli = [...document.querySelectorAll<HTMLElement>('#party i')];
    expect(coriandoli.length).toBe(44);
    expect(coriandoli.slice(0, 7).map((i) => /background:([^;]+);/.exec(i.getAttribute('style') ?? '')?.[1])).toEqual(CORIANDOLI);
    expect(coriandoli[7]!.getAttribute('style')).toContain('background:var(--ambra);');
    for (const i of coriandoli) expect(i.getAttribute('style')).toMatch(/^left:\d+(\.\d)?%;background:var\(--[\w-]+\);--dur:\d\.\d\ds;--rot:\d+deg;animation-delay:0\.\d\ds$/);
    expect(document.querySelector('.medal .ic')?.textContent).toBe('🏆');
    expect(document.querySelector('.medal .tx')?.textContent).toBe('Record · Hack squat 22.5 kg');
    vi.advanceTimersByTime(2399);
    expect(document.querySelector('#party')).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(document.querySelector('#party')).toBeNull();
    expect(document.querySelector('.medal')).toBeNull();
  });

  it('34 coriandoli se n manca; firma null = nessuna vibrazione (INV-095); il testo resta testo', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.festa('🎉', '<img src=x onerror=alert(1)>', null, 0);
    expect(document.querySelectorAll('#party i').length).toBe(34);
    expect(vibra).not.toHaveBeenCalled();
    expect(document.querySelector('.medal img')).toBeNull();
    expect(document.querySelector('.medal .tx')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('il caso arriva iniettato (§5.1): con caso = 0 e caso = 0,5 posizioni, durate e ritardi sono quelli attesi', () => {
    creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false, caso: () => 0 }).festa('🎉', 'x', null, 2);
    expect(document.querySelector('#party i')?.getAttribute('style'))
      .toBe('left:0.0%;background:var(--ambra);--dur:1.40s;--rot:360deg;animation-delay:0.00s');
    document.body.innerHTML = '';
    creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false, caso: () => 0.5 }).cavallata();
    expect(document.querySelector('#cavallata b')?.getAttribute('style')).toBe('--a:0deg;--d:200px;animation-delay:0.06s');
  });

  it('con «riduci movimento» solo la vibrazione, nessun nodo (INV-237)', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(true), aptica, trainer: false });
    c.festa('🎯', 'Seduta perfetta', 'obiettivo', 56);
    expect(vibra).toHaveBeenCalledWith('obiettivo', 'tocco');
    expect(document.querySelector('#party')).toBeNull();
    expect(document.querySelector('.medal')).toBeNull();
  });
});

describe('festa col cavallo (SPEC §4.10)', () => {
  it('fine seduta e record: #party.scena e il cavallo come primo figlio della medaglia, decorativo e senza id', () => {
    expect(FIRME_CAVALLO).toEqual(['sessione', 'pr', 'volume', 'obiettivo']);
    for (const firma of FIRME_CAVALLO) {
      document.body.innerHTML = '';
      creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false }).festa('🎉', 'ALLENAMENTO COMPLETATO', firma, 56);
      expect(document.querySelector('#party')?.classList.contains('scena'), firma).toBe(true);
      const med = document.querySelector('.medal')!;
      expect(med.className).toBe('medal con-cavallo');
      expect(med.firstElementChild?.className).toBe('cv-medaglia');
      expect(med.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
      const svg = med.querySelector('.cv-medaglia svg[aria-hidden="true"]');
      expect(svg?.getAttribute('viewBox')).toBe('30 16 360 222');
      expect(svg?.getAttribute('class')).toBe('cv');
      expect(med.querySelectorAll('.cv-medaglia [id]')).toHaveLength(0);
      expect(med.querySelector('.ic')?.textContent).toBe('🎉');
      expect(med.querySelector('.tx')?.textContent).toBe('ALLENAMENTO COMPLETATO');
    }
  });

  it('firma null o tap: coriandoli e medaglia come prima, niente cavallo né scena', () => {
    for (const firma of [null, 'tap'] as const) {
      document.body.innerHTML = '';
      creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false }).festa('⚡', 'SOTTO GLI 8 MINUTI', firma, 40);
      expect(document.querySelector('#party')?.className).toBe('');
      expect(document.querySelector('.medal')?.className).toBe('medal');
      expect(document.querySelector('.medal svg, .cv-medaglia')).toBeNull();
    }
  });

  it('i gradienti stanno una volta sola nel documento, anche con più feste e più cavalli', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.festa('🏆', 'Record', 'pr', 10);
    c.festa('💪', 'Volume', 'volume', 10);
    c.cavallata();
    for (const id of ['cv-oro', 'cv-lontano', 'cv-fiamma', 'cv-fiamma-2']) expect(document.querySelectorAll('#' + id)).toHaveLength(1);
    expect(document.querySelectorAll('svg.cv')).toHaveLength(3);
    const defs = document.querySelector('#cv-oro')!.closest('svg')!;
    expect([defs.getAttribute('width'), defs.getAttribute('height'), defs.getAttribute('aria-hidden')]).toEqual(['0', '0', 'true']);
    expect(document.querySelectorAll('#cv-oro stop')).toHaveLength(4);
    creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false }).cavallata();
    expect(document.querySelectorAll('#cv-oro')).toHaveLength(1);
  });

  it('pagina nascosta: solo la vibrazione, nessun nodo (festa e cavallata)', () => {
    visibilita('hidden');
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.festa('🎉', 'ALLENAMENTO COMPLETATO', 'sessione', 56);
    c.cavallata();
    expect(vibra.mock.calls).toEqual([['sessione', 'tocco'], ['galoppo', 'sistema']]);
    expect(document.body.children).toHaveLength(0);
  });
});

describe('cavallata (INV-117)', () => {
  it('galoppo, 14 schegge, cavallo SVG decorativo e «Vai cavallo!», via dopo 2000 ms', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.cavallata();
    expect(vibra).toHaveBeenCalledWith('galoppo', 'sistema');
    const el = document.querySelector('#cavallata')!;
    expect(el.querySelectorAll('b').length).toBe(14);
    expect(el.querySelector('.horse img')).toBeNull();
    const svg = el.querySelector('.horse svg[aria-hidden="true"]')!;
    expect([svg.getAttribute('viewBox'), svg.getAttribute('focusable'), svg.getAttribute('role')]).toEqual(['30 16 360 222', 'false', null]);
    expect(svg.querySelector('title')).toBeNull();
    expect(el.querySelectorAll('.horse [id]')).toHaveLength(0);
    expect(el.querySelector('.grido')?.textContent).toBe('Vai cavallo!');
    vi.advanceTimersByTime(1999);
    expect(document.querySelector('#cavallata')).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(document.querySelector('#cavallata')).toBeNull();
  });

  it('un secondo cavallo toglie il primo', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.cavallata();
    c.cavallata();
    expect(document.querySelectorAll('#cavallata').length).toBe(1);
  });

  it('con «riduci movimento» solo il galoppo', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(true), aptica, trainer: false });
    c.cavallata();
    expect(vibra).toHaveBeenCalledWith('galoppo', 'sistema');
    expect(document.querySelector('#cavallata')).toBeNull();
  });
});

describe('precaricaCavallo (INV-119)', () => {
  it('una volta per documento: un template col SVG e i gradienti nel documento; mai in vista trainer', () => {
    const crea = vi.spyOn(document, 'createElement');
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.precaricaCavallo();
    c.precaricaCavallo();
    const fatti = (tag: string) => crea.mock.results.filter((_, i) => crea.mock.calls[i]![0] === tag).map((r) => r.value as HTMLElement);
    const tpl = fatti('template').filter((t) => (t as HTMLTemplateElement).content.querySelector('svg.cv[viewBox="30 16 360 222"]'));
    expect(tpl).toHaveLength(1);
    expect(document.querySelectorAll('#cv-oro')).toHaveLength(1);
    // la richiesta di cavallo.webp resta (INV-119, E-TM-01; la 1.0 lo tiene nel suo SHELL)
    const img = fatti('img');
    expect(img.map((i) => i.getAttribute('src'))).toEqual(['cavallo.webp']);
    // dopo il precaricamento festa e cavallata clonano lo stesso template
    crea.mockClear();
    c.cavallata();
    expect(fatti('template')).toHaveLength(0);
    crea.mockRestore();
    document.body.innerHTML = '';
    const spia = vi.spyOn(document, 'createElement');
    creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: true }).precaricaCavallo();
    expect(spia).not.toHaveBeenCalled();
    expect(document.body.children).toHaveLength(0);
  });

  it('cavallo.ts: nessun colore, nessun id nel disegno; gli id solo nei gradienti', () => {
    expect(CAVALLO_SVG).not.toMatch(/#[0-9a-f]{3,8}\b(?![\w-])/i);
    expect(CAVALLO_SVG).not.toMatch(/ id="/);
    expect([...CAVALLO_DEFS.matchAll(/ id="([\w-]+)"/g)].map((m) => m[1])).toEqual(['cv-oro', 'cv-lontano', 'cv-fiamma', 'cv-fiamma-2']);
    expect(CAVALLO_DEFS).not.toMatch(/stop-color/);
  });
});
