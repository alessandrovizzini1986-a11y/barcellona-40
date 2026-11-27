// Celebrazioni (INV-115, 117, 119, 237): coriandoli e medaglia, «VAI CAVALLO!», riduci movimento, precaricamento.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Aptica } from '../../src/types.ts';
import { creaCelebrazioni } from '../../src/ui/componenti/festa.ts';

const vibra = vi.fn<Aptica['vibra']>(() => true);
const aptica: Aptica = { tipo: 'vibrate', vibra };
const finestra = (ridotto: boolean): Window =>
  ({ matchMedia: (q: string) => ({ matches: ridotto && q.includes('reduced-motion') }) }) as unknown as Window;

beforeEach(() => {
  vi.useFakeTimers();
  vibra.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('festa (INV-115)', () => {
  it('n coriandoli con i 7 colori a rotazione, medaglia con icona e testo, tutto via dopo 2400 ms', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.festa('🏆', 'Record · Hack squat 22.5 kg', 'pr', 44);
    expect(vibra).toHaveBeenCalledWith('pr', 'tocco');
    const coriandoli = [...document.querySelectorAll<HTMLElement>('#party i')];
    expect(coriandoli.length).toBe(44);
    expect(coriandoli[0]!.getAttribute('style')).toContain('background:#C6F24D');
    expect(coriandoli[7]!.getAttribute('style')).toContain('background:#C6F24D');
    expect(coriandoli[6]!.getAttribute('style')).toContain('background:#F2C94D');
    for (const i of coriandoli) expect(i.getAttribute('style')).toMatch(/^left:\d+(\.\d)?%;background:#[0-9A-F]{6};--dur:\d\.\d\ds;--rot:\d+deg;animation-delay:0\.\d\ds$/);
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
      .toBe('left:0.0%;background:#C6F24D;--dur:1.40s;--rot:360deg;animation-delay:0.00s');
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

describe('cavallata (INV-117)', () => {
  it('galoppo, 14 schegge, cavallo 725×760 e «Vai cavallo!», via dopo 2000 ms', () => {
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.cavallata();
    expect(vibra).toHaveBeenCalledWith('galoppo', 'sistema');
    const el = document.querySelector('#cavallata')!;
    expect(el.querySelectorAll('b').length).toBe(14);
    const img = el.querySelector('.horse img')!;
    expect([img.getAttribute('src'), img.getAttribute('alt'), img.getAttribute('width'), img.getAttribute('height')])
      .toEqual(['cavallo.webp', '', '725', '760']);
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
  it('una volta per documento, decodificando l\'immagine; mai in vista trainer', () => {
    const crea = vi.spyOn(document, 'createElement');
    const c = creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: false });
    c.precaricaCavallo();
    c.precaricaCavallo();
    const img = crea.mock.results.filter((_, i) => crea.mock.calls[i]![0] === 'img');
    expect(img.length).toBe(1);
    expect((img[0]!.value as HTMLImageElement).getAttribute('src')).toBe('cavallo.webp');
    crea.mockClear();
    creaCelebrazioni({ doc: document, win: finestra(false), aptica, trainer: true }).precaricaCavallo();
    expect(crea).not.toHaveBeenCalled();
  });
});
