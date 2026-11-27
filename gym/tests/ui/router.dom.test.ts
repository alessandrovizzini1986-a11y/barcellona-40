// Router con viste pigre (bp-3 §4.3, §14.1; INV-220, INV-226): una sola vista al boot, coalescenza, viste nascoste
// ridisegnate solo a mostra(), aggiornamento mirato, beforeprint, tab bar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Aptica, IdVista, MotivoRidisegno, Vista } from '../../src/types.ts';
import { DATA_V, creaRouter } from '../../src/ui/router.ts';
import { finestraFinta } from './aiuti.ts';

interface VistaFinta extends Vista { disegnate: number }
function vista(id: IdVista, aggiorna?: (m: MotivoRidisegno) => boolean): VistaFinta {
  const host = document.createElement('main');
  host.className = 'view';
  host.id = 'view-' + DATA_V[id];
  document.body.appendChild(host);
  const v: VistaFinta = {
    id, host, genDisegnata: -1, disegnate: 0,
    disegna() { v.disegnate++; host.textContent = id + ' ' + String(v.disegnate); },
  };
  if (aggiorna) v.aggiorna = aggiorna;
  return v;
}

let nav: HTMLElement;
const vibra = vi.fn<Aptica['vibra']>(() => true);
const aptica: Aptica = { tipo: 'vibrate', vibra };
beforeEach(() => {
  document.body.innerHTML = '';
  vibra.mockClear();
  nav = document.createElement('nav');
  nav.className = 'tabs';
  nav.innerHTML = ['workout', 'plan', 'history', 'report'].map((v) => '<button data-v="' + v + '"><span></span>' + v + '</button>').join('');
  document.body.appendChild(nav);
});
const bottone = (v: string): HTMLButtonElement => nav.querySelector<HTMLButtonElement>('button[data-v="' + v + '"]')!;

function quattro(): Record<IdVista, VistaFinta> {
  return { allenamento: vista('allenamento'), scheda: vista('scheda'), storico: vista('storico'), report: vista('report') };
}

describe('DATA_V', () => {
  it('i data-v della 1.0 (r.1022–1025)', () => {
    expect(DATA_V).toEqual({ allenamento: 'workout', scheda: 'plan', storico: 'history', report: 'report' });
  });
});

describe('creaRouter', () => {
  it('al boot disegna SOLO la vista iniziale e accende tab e vista (INV-226)', () => {
    const f = finestraFinta();
    const v = quattro();
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    expect([v.allenamento.disegnate, v.scheda.disegnate, v.storico.disegnate, v.report.disegnate]).toEqual([1, 0, 0, 0]);
    expect(v.allenamento.genDisegnata).toBe(r.gen);
    expect(v.scheda.genDisegnata).toBe(-1);
    expect(r.visibile()).toBe('allenamento');
    expect(v.allenamento.host.classList.contains('on')).toBe(true);
    expect(v.storico.host.classList.contains('on')).toBe(false);
    expect(bottone('workout').classList.contains('on')).toBe(true);
    expect(bottone('plan').classList.contains('on')).toBe(false);
  });

  it('invalida è coalescente: dieci invalidazioni nello stesso frame = un ridisegno', () => {
    const f = finestraFinta();
    const v = quattro();
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    const g0 = r.gen;
    for (let i = 0; i < 10; i++) r.invalida('serie-fatta');
    expect(r.gen).toBe(g0 + 10);
    expect(f.inCoda()).toBe(1);
    expect(v.allenamento.disegnate).toBe(1);
    f.frame();
    expect(v.allenamento.disegnate).toBe(2);
    expect(v.allenamento.genDisegnata).toBe(r.gen);
    f.frame();
    expect(v.allenamento.disegnate).toBe(2);
  });

  it('le viste nascoste restano sporche e si disegnano solo a mostra(); una vista pulita non si ridisegna', () => {
    const f = finestraFinta();
    const v = quattro();
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    r.invalida('chiusura');
    f.frame();
    expect(v.storico.disegnate).toBe(0);
    r.mostra('storico');
    expect(v.storico.disegnate).toBe(1);
    expect(r.visibile()).toBe('storico');
    expect(v.storico.host.classList.contains('on')).toBe(true);
    expect(v.allenamento.host.classList.contains('on')).toBe(false);
    expect(bottone('history').classList.contains('on')).toBe(true);
    r.mostra('allenamento');
    expect(v.allenamento.disegnate).toBe(2);
    r.mostra('storico');
    expect(v.storico.disegnate).toBe(1);
  });

  it('aggiornamento mirato: aggiorna(motivo) = true non ridisegna; false sì', () => {
    const f = finestraFinta();
    const motivi: MotivoRidisegno[] = [];
    const a = vista('allenamento', (m) => { motivi.push(m); return m === 'serie-valore'; });
    const s = vista('storico');
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia([a, s], 'allenamento');
    r.invalida('serie-valore');
    expect(f.inCoda()).toBe(0);
    expect(a.genDisegnata).toBe(r.gen);
    expect(a.disegnate).toBe(1);
    r.invalida('serie-fatta');
    expect(f.inCoda()).toBe(1);
    // con un ridisegno già in coda non si chiede l'aggiornamento mirato
    r.invalida('serie-valore');
    expect(motivi).toEqual(['serie-valore', 'serie-fatta']);
    f.frame();
    expect(a.disegnate).toBe(2);
    // lo storico, nascosto, è sporco anche se la vista visibile ha gestito il motivo
    expect(s.genDisegnata).toBeLessThan(r.gen);
  });

  it('un aggiorna che lancia porta al ridisegno completo', () => {
    const f = finestraFinta();
    const a = vista('allenamento', () => { throw new Error('rotto'); });
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia([a], 'allenamento');
    expect(() => { r.invalida('ui'); }).not.toThrow();
    f.frame();
    expect(a.disegnate).toBe(2);
  });

  it('beforeprint disegna il report anche se nascosto (INV-226, bp-3 §4.3 punto 5)', () => {
    const f = finestraFinta();
    const v = quattro();
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    f.emetti('beforeprint');
    expect(v.report.disegnate).toBe(1);
    f.emetti('beforeprint');
    expect(v.report.disegnate).toBe(1);
    r.invalida('chiusura');
    f.emetti('beforeprint');
    expect(v.report.disegnate).toBe(2);
    expect(r.visibile()).toBe('allenamento');
  });

  it('assicuraDisegnata disegna subito una vista sporca, una volta', () => {
    const f = finestraFinta();
    const v = quattro();
    const r = creaRouter({ nav, doc: document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    r.assicuraDisegnata('scheda');
    r.assicuraDisegnata('scheda');
    expect(v.scheda.disegnate).toBe(1);
    r.invalida('ui');
    r.assicuraDisegnata('allenamento');
    expect(v.allenamento.disegnate).toBe(2);
    f.frame();
    expect(v.allenamento.disegnate).toBe(2);
  });

  it('tocco sulla tab: vibrazione tap, View Transition, in cima di colpo (INV-220)', () => {
    const f = finestraFinta();
    const v = quattro();
    const cbVt = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve() };
    });
    const doc = { startViewTransition: cbVt } as unknown as Document;
    const prima = vi.fn();
    const r = creaRouter({ nav, doc, win: f.win, aptica, primaDiMostrare: prima });
    r.avvia(Object.values(v), 'allenamento');
    bottone('report').querySelector('span')!.click();
    expect(vibra).toHaveBeenCalledWith('tap', 'tocco');
    expect(cbVt).toHaveBeenCalledTimes(1);
    expect(r.visibile()).toBe('report');
    expect(v.report.disegnate).toBe(1);
    expect(f.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(prima).toHaveBeenCalledWith('allenamento', 'report');
    bottone('report').click();
    expect(prima).toHaveBeenCalledTimes(1);
  });

  it('senza View Transition o con «riduci movimento» il cambio è secco', () => {
    const cbVt = vi.fn();
    const f = finestraFinta({ ridotto: true });
    const v = quattro();
    const r = creaRouter({ nav, doc: { startViewTransition: cbVt } as unknown as Document, win: f.win, aptica });
    r.avvia(Object.values(v), 'allenamento');
    bottone('plan').click();
    expect(cbVt).not.toHaveBeenCalled();
    expect(r.visibile()).toBe('scheda');
    const f2 = finestraFinta();
    const r2 = creaRouter({ nav: document.createElement('nav'), doc: {} as Document, win: f2.win, aptica });
    r2.avvia(Object.values(quattro()), 'allenamento');
    r2.mostra('storico', { transizione: true });
    expect(r2.visibile()).toBe('storico');
    expect(f2.scrollTo).not.toHaveBeenCalled();
  });

  it('vista trainer: solo Storico e Report; le tab senza vista non fanno nulla', () => {
    const f = finestraFinta();
    const s = vista('storico'), rep = vista('report');
    const r = creaRouter({ nav, doc: {} as Document, win: f.win, aptica });
    r.avvia([s, rep], 'report');
    expect(r.visibile()).toBe('report');
    expect(rep.disegnate).toBe(1);
    expect(s.disegnate).toBe(0);
    bottone('workout').click();
    expect(vibra).not.toHaveBeenCalled();
    expect(r.visibile()).toBe('report');
    r.mostra('allenamento');
    expect(r.visibile()).toBe('report');
  });

  it('una disegna che lancia segna comunque la vista: si ritenta alla prossima invalida, senza cicli', () => {
    const f = finestraFinta();
    let rompi = true;
    const a = vista('allenamento');
    const b = vista('storico');
    b.disegna = () => { b.disegnate++; if (rompi) throw new Error('vista rotta'); };
    const r = creaRouter({ nav, doc: {} as Document, win: f.win, aptica });
    r.avvia([a, b], 'allenamento');
    expect(() => { r.mostra('storico'); }).toThrow('vista rotta');
    expect(b.genDisegnata).toBe(r.gen);
    rompi = false;
    r.invalida('ui');
    f.frame();
    expect(b.disegnate).toBe(2);
    expect(f.inCoda()).toBe(0);
  });
});
