// Gestore globale (bp-5 §8.2, §9.7; INV-016): una voce per evento, un toast generico al massimo ogni 10 s.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { azzeraDiagnostica, leggiDiagnostica } from '../../../src/errori/diagnostica.ts';
import { installaGestoreGlobale } from '../../../src/errori/globale.ts';

const TESTO = 'Qualcosa non ha funzionato. I dati salvati sono al sicuro. (Dettagli: Impostazioni → Diagnostica)';

function evento(tipo: string, campi: Record<string, unknown>): Event {
  return Object.assign(new Event(tipo), campi);
}

function prepara(): { finestra: Window; avvisa: ReturnType<typeof vi.fn<(t: string) => void>>; ora: { t: number }; togli: () => void } {
  const finestra = new EventTarget() as unknown as Window;
  const avvisa = vi.fn<(t: string) => void>();
  const ora = { t: 1_800_000_000_000 };
  const togli = installaGestoreGlobale({ avvisa, finestra, adesso: () => ora.t });
  return { finestra, avvisa, ora, togli };
}

beforeEach(() => { azzeraDiagnostica(); });

describe('installaGestoreGlobale', () => {
  it('error sintetico → voce «errore» con file (solo il nome), riga, colonna + un toast generico', () => {
    const p = prepara();
    p.finestra.dispatchEvent(evento('error', { message: 'x is undefined', error: new TypeError('x is undefined'),
      filename: 'https://esempio.test/gym/assets/index-abc.js?v=1#k=Segreto', lineno: 12, colno: 7 }));
    const [v] = leggiDiagnostica();
    expect(v).toMatchObject({ livello: 'errore', dove: 'globale', nome: 'TypeError', messaggio: 'x is undefined',
      extra: { file: 'index-abc.js', riga: 12, colonna: 7 } });
    expect(p.avvisa).toHaveBeenCalledExactlyOnceWith(TESTO);
  });

  it('unhandledrejection sintetico → voce + toast', () => {
    const p = prepara();
    p.finestra.dispatchEvent(evento('unhandledrejection', { reason: new Error('prova') }));
    expect(leggiDiagnostica()[0]).toMatchObject({ livello: 'errore', messaggio: 'prova' });
    expect(p.avvisa).toHaveBeenCalledTimes(1);
  });

  it('3 errori in 5 s → 1 toast; dopo 10 s un altro', () => {
    const p = prepara();
    for (let i = 0; i < 3; i++) {
      p.finestra.dispatchEvent(evento('error', { message: 'e' + String(i), error: new Error('e' + String(i)) }));
      p.ora.t += 2500;
    }
    expect(p.avvisa).toHaveBeenCalledTimes(1);
    expect(leggiDiagnostica()).toHaveLength(3);
    p.ora.t += 10_000;
    p.finestra.dispatchEvent(evento('unhandledrejection', { reason: new Error('dopo') }));
    expect(p.avvisa).toHaveBeenCalledTimes(2);
  });

  it('AbortError (debug), NotAllowedError (info), ResizeObserver (debug), «Script error.» (info): nessun toast', () => {
    const p = prepara();
    p.finestra.dispatchEvent(evento('unhandledrejection', { reason: new DOMException('annullato', 'AbortError') }));
    p.finestra.dispatchEvent(evento('unhandledrejection', { reason: new DOMException('serve un gesto', 'NotAllowedError') }));
    p.finestra.dispatchEvent(evento('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }));
    p.finestra.dispatchEvent(evento('error', { message: 'Script error.', error: null }));
    expect(p.avvisa).not.toHaveBeenCalled();
    expect(leggiDiagnostica().map((v) => v.livello)).toEqual(['debug', 'info', 'debug', 'info']);
  });

  it('securitypolicyviolation → voce «avviso» con direttiva e URI ripulito, senza toast', () => {
    const p = prepara();
    p.finestra.dispatchEvent(evento('securitypolicyviolation', { violatedDirective: 'connect-src', blockedURI: 'https://fuori.test/x#k=AbcdEfgh12345678' }));
    const [v] = leggiDiagnostica();
    expect(v).toMatchObject({ livello: 'avviso', dove: 'csp', extra: { direttiva: 'connect-src', bloccato: 'https://fuori.test/x#k=[nascosta]' } });
    expect(p.avvisa).not.toHaveBeenCalled();
  });

  it('la funzione restituita toglie gli ascoltatori', () => {
    const p = prepara();
    p.togli();
    p.finestra.dispatchEvent(evento('error', { message: 'dopo', error: new Error('dopo') }));
    expect(leggiDiagnostica()).toEqual([]);
    expect(p.avvisa).not.toHaveBeenCalled();
  });

  it('predefinito: window', () => {
    const avvisa = vi.fn();
    const togli = installaGestoreGlobale({ avvisa });
    window.dispatchEvent(evento('unhandledrejection', { reason: new Error('dalla finestra') }));
    togli();
    expect(avvisa).toHaveBeenCalledTimes(1);
  });
});
