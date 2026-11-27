// Ciclo di vita (bp-2 §13.1, C-04, C-15; INV-230, INV-231, N-12): unico ascoltatore, focus, antirimbalzo di 250 ms.
import { describe, expect, it } from 'vitest';
import { COSTANTI } from '../../src/costanti.ts';
import { registraCicloVita } from '../../src/pwa/ciclo-vita.ts';

function banco() {
  let ora = 1_000_000;
  const vis: { visibilityState: DocumentVisibilityState } = { visibilityState: 'visible' };
  const doc = Object.assign(new EventTarget(), vis);
  const win = new EventTarget();
  const log: string[] = [];
  const togli = registraCicloVita({
    nascosta: () => { log.push('nascosta'); },
    visibile: (bf) => { log.push(bf ? 'visibile:bfcache' : 'visibile'); },
    uscita: () => { log.push('uscita'); },
  }, doc as unknown as Document, win as unknown as Window, () => ora);
  const evento = (t: EventTarget, nome: string, extra: Record<string, unknown> = {}): void => {
    t.dispatchEvent(Object.assign(new Event(nome), extra));
  };
  return {
    log, togli,
    avanza: (ms: number) => { ora += ms; },
    nascondi: () => { doc.visibilityState = 'hidden'; evento(doc, 'visibilitychange'); },
    mostra: () => { doc.visibilityState = 'visible'; evento(doc, 'visibilitychange'); },
    pageshow: (persisted: boolean) => { evento(win, 'pageshow', { persisted }); },
    focus: () => { evento(win, 'focus'); },
    freeze: () => { evento(doc, 'freeze'); },
    resume: () => { evento(doc, 'resume'); },
    pagehide: () => { evento(win, 'pagehide'); },
    imposta: (v: DocumentVisibilityState) => { doc.visibilityState = v; },
  };
}

describe('registraCicloVita', () => {
  it('N-12 / C-04: un focus sintetico senza cambio di visibilità chiama visibile()', () => {
    const b = banco();
    b.focus();
    expect(b.log).toEqual(['visibile']);
  });
  it('visibilitychange + pageshow + focus entro 250 ms → una notifica sola (fronte di salita)', () => {
    const b = banco();
    b.nascondi();
    b.mostra();
    b.avanza(100);
    b.pageshow(true);
    b.avanza(COSTANTI.antirimbalzoCicloVitaMs - 101);
    b.focus();
    expect(b.log).toEqual(['nascosta', 'visibile']);
    b.avanza(1);
    b.focus();                                       // 250 ms dopo la prima: è un rientro nuovo
    expect(b.log).toEqual(['nascosta', 'visibile', 'visibile']);
  });
  it('la finestra parte dalla prima notifica, non dall\'ultima scartata', () => {
    const b = banco();
    b.focus();
    b.avanza(200);
    b.focus();
    b.avanza(100);
    b.focus();
    expect(b.log).toEqual(['visibile', 'visibile']);
  });
  it('una nascosta() azzera l\'antirimbalzo', () => {
    const b = banco();
    b.focus();
    b.nascondi();
    b.mostra();
    expect(b.log).toEqual(['visibile', 'nascosta', 'visibile']);
  });
  it('pageshow persisted → visibile(true); pageshow del primo caricamento → niente', () => {
    const b = banco();
    b.pageshow(false);
    expect(b.log).toEqual([]);
    b.pageshow(true);
    expect(b.log).toEqual(['visibile:bfcache']);
  });
  it('focus con la pagina nascosta → niente', () => {
    const b = banco();
    b.imposta('hidden');
    b.focus();
    expect(b.log).toEqual([]);
  });
  it('freeze → nascosta; resume → visibile(false); pagehide → uscita', () => {
    const b = banco();
    b.freeze();
    b.resume();
    b.pagehide();
    expect(b.log).toEqual(['nascosta', 'visibile', 'uscita']);
  });
  it('resume con la pagina ancora nascosta (frozen → hidden) → niente; il rientro arriva col visibilitychange (INV-230)', () => {
    const b = banco();
    b.nascondi();
    b.freeze();
    b.resume();
    expect(b.log).toEqual(['nascosta', 'nascosta']);
    b.mostra();
    expect(b.log).toEqual(['nascosta', 'nascosta', 'visibile']);
  });
  it('la funzione restituita toglie tutti gli ascoltatori', () => {
    const b = banco();
    b.togli();
    b.nascondi();
    b.mostra();
    b.focus();
    b.pageshow(true);
    b.freeze();
    b.resume();
    b.pagehide();
    expect(b.log).toEqual([]);
  });
});
