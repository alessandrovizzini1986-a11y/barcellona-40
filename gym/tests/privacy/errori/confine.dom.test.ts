// Confini (bp-5 §8.3, §9.7): proteggiVista, riquadroErrore, azioneProtetta (C-03, C-07), avviaProtetto.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avviaProtetto, azioneProtetta, proteggiVista, riquadroErrore } from '../../../src/errori/confine.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../../src/errori/diagnostica.ts';
import { ErroreOccupato, ErroreSolaLettura } from '../../../src/persistenza/archivio.ts';
import type { MotivoRidisegno, Vista } from '../../../src/types.ts';

beforeEach(() => { azzeraDiagnostica(); document.body.innerHTML = ''; });
afterEach(() => { vi.unstubAllGlobals(); delete document.documentElement.dataset['ihAvvio']; });

function vista(disegna: () => void, aggiorna?: (m: MotivoRidisegno) => boolean): Vista & { host: HTMLElement } {
  const host = document.createElement('main');
  document.body.appendChild(host);
  const v: Vista = { id: 'storico', host, genDisegnata: -1, disegna };
  if (aggiorna) v.aggiorna = aggiorna;
  return v;
}

const clic = (host: HTMLElement, a: string): void => {
  const b = host.querySelector<HTMLElement>('[data-a="' + a + '"]');
  if (!b) throw new Error('manca ' + a);
  b.click();
};

describe('riquadroErrore', () => {
  it('role=alert, Riprova, Esporta backup, dettagli col messaggio come testo (mai markup)', () => {
    const h = riquadroErrore({ idVista: 'report', messaggio: '<img src=x onerror=alert(1)>', ripetuto: false });
    const d = document.createElement('div');
    d.innerHTML = h;
    const r = d.querySelector('.riquadro-errore[role="alert"]');
    expect(r).not.toBeNull();
    expect(d.querySelector('[data-a="errore-riprova"]')?.textContent).toBe('Riprova');
    expect(d.querySelector('[data-a="errore-backup"]')?.textContent).toBe('⬇️ Esporta backup');
    expect(d.querySelector('[data-a="errore-ricarica"]')).toBeNull();
    expect(d.querySelector('img')).toBeNull();
    expect(d.querySelector('pre')?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(d.textContent).toContain('Questa schermata non si è caricata');
    expect(d.textContent).toContain('I tuoi dati sono salvati. Puoi riprovare o scaricare un backup.');
    d.innerHTML = riquadroErrore({ idVista: 'report', messaggio: 'x', ripetuto: true });
    expect(d.querySelector('[data-a="errore-ricarica"]')?.textContent).toBe('Ricarica l\'app');
  });
});

describe('proteggiVista', () => {
  it('una vista che lancia mostra il riquadro e annota; «Riprova» richiama disegna; al successo il conteggio si azzera', () => {
    let rompi = true;
    const disegna = vi.fn(() => { if (rompi) throw new Error('<b>rotta</b>'); v.host.innerHTML = '<p id="ok">ok</p>'; });
    const v = vista(disegna);
    const p = proteggiVista(v, { apriExport: vi.fn() });
    p.disegna();
    expect(v.host.querySelector('.riquadro-errore')).not.toBeNull();
    expect(v.host.querySelector('b')).toBeNull();
    expect(leggiDiagnostica()[0]).toMatchObject({ livello: 'errore', dove: 'vista:storico', messaggio: '<b>rotta</b>' });
    rompi = false;
    clic(v.host, 'errore-riprova');
    expect(disegna).toHaveBeenCalledTimes(2);
    expect(v.host.querySelector('#ok')).not.toBeNull();
    // dopo il successo un nuovo fallimento riparte da 1: niente «Ricarica l'app»
    rompi = true;
    p.disegna();
    p.disegna();
    expect(v.host.querySelector('[data-a="errore-ricarica"]')).toBeNull();
  });

  it('al terzo fallimento di fila compare «Ricarica l\'app», che chiama ricarica', () => {
    const v = vista(() => { throw new Error('sempre'); });
    const ricarica = vi.fn();
    const p = proteggiVista(v, { apriExport: vi.fn(), ricarica });
    p.disegna();
    clic(v.host, 'errore-riprova');
    expect(v.host.querySelector('[data-a="errore-ricarica"]')).toBeNull();
    clic(v.host, 'errore-riprova');
    clic(v.host, 'errore-ricarica');
    expect(ricarica).toHaveBeenCalledTimes(1);
  });

  it('«Esporta backup» apre l\'export; se anche quello lancia, scarica il salvagente', async () => {
    const v = vista(() => { throw new Error('rotta'); });
    const apriExport = vi.fn();
    const p = proteggiVista(v, { apriExport });
    p.disegna();
    clic(v.host, 'errore-backup');
    expect(apriExport).toHaveBeenCalledTimes(1);
    const crea = vi.fn<(b: Blob) => string>(() => 'blob:prova');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crea, revokeObjectURL: vi.fn() }));
    apriExport.mockImplementation(() => { throw new Error('anche l\'export'); });
    clic(v.host, 'errore-backup');
    await vi.waitFor(() => { expect(crea).toHaveBeenCalledTimes(1); });
    const testo = await (crea.mock.calls[0]?.[0] as Blob).text();
    expect(JSON.parse(testo)).toMatchObject({ formato: 'ironhorse-salvagente', motivo: 'vista storico' });
  });

  it('genDisegnata passa alla vista; aggiorna delega, ma non su una vista in errore', () => {
    let rompi = false;
    const aggiorna = vi.fn(() => true);
    const v = vista(() => { if (rompi) throw new Error('x'); }, aggiorna);
    const p = proteggiVista(v, { apriExport: vi.fn() });
    p.genDisegnata = 7;
    expect(v.genDisegnata).toBe(7);
    expect(p.id).toBe('storico');
    expect(p.host).toBe(v.host);
    expect(p.aggiorna?.('ui')).toBe(true);
    rompi = true;
    p.disegna();
    expect(p.aggiorna?.('ui')).toBe(false);
    expect(aggiorna).toHaveBeenCalledTimes(1);
    expect('aggiorna' in proteggiVista(vista(() => undefined), { apriExport: vi.fn() })).toBe(false);
  });
});

describe('azioneProtetta (C-03)', () => {
  const prova = (): { toast: ReturnType<typeof vi.fn<(t: string, s?: string) => void>>; dopo: ReturnType<typeof vi.fn<() => void>> } =>
    ({ toast: vi.fn<(t: string, s?: string) => void>(), dopo: vi.fn<() => void>() });

  it('chiama fn subito, nel gesto, con gli argomenti', () => {
    const o = prova();
    const fn = vi.fn<(a: number, b: string) => void>();
    azioneProtetta('prova', fn, o)(1, 'x');
    expect(fn).toHaveBeenCalledExactlyOnceWith(1, 'x');
    expect(o.toast).not.toHaveBeenCalled();
  });

  it('eccezione sincrona → annota, toast «Azione non riuscita: riprova.», dopo()', () => {
    const o = prova();
    azioneProtetta('spunta', () => { throw new Error('sincrona'); }, o)();
    expect(o.toast).toHaveBeenCalledExactlyOnceWith('Azione non riuscita: riprova.', 'warn');
    expect(o.dopo).toHaveBeenCalledTimes(1);
    expect(leggiDiagnostica()[0]).toMatchObject({ livello: 'errore', dove: 'azione:spunta', messaggio: 'sincrona' });
  });

  it('promessa rifiutata → stesso trattamento, senza lanciare né rifiutare', async () => {
    const o = prova();
    expect(() => { azioneProtetta('importa', () => Promise.reject(new Error('asincrona')), o)(); }).not.toThrow();
    await vi.waitFor(() => { expect(o.toast).toHaveBeenCalledWith('Azione non riuscita: riprova.', 'warn'); });
    expect(o.dopo).toHaveBeenCalledTimes(1);
  });

  it('ErroreOccupato → «Un attimo: sto finendo di salvare.»; ErroreSolaLettura → solo annota', async () => {
    const o = prova();
    azioneProtetta('spunta', () => { throw new ErroreOccupato(); }, o)();
    expect(o.toast).toHaveBeenCalledExactlyOnceWith('Un attimo: sto finendo di salvare.', 'warn');
    const q = prova();
    azioneProtetta('spunta', () => Promise.reject(new ErroreSolaLettura()), q)();
    await vi.waitFor(() => { expect(leggiDiagnostica().some((v) => v.nome === 'ErroreSolaLettura')).toBe(true); });
    expect(q.toast).not.toHaveBeenCalled();
    expect(q.dopo).not.toHaveBeenCalled();
  });

  it('un toast o un dopo che lanciano non escono dall\'azione', () => {
    const o = { toast: () => { throw new Error('toast rotto'); }, dopo: () => { throw new Error('dopo rotto'); } };
    expect(() => { azioneProtetta('x', () => { throw new Error('a'); }, o)(); }).not.toThrow();
  });
});

describe('avviaProtetto', () => {
  it('successo → data-ih-avvio=ok e riquadro della sentinella tolto', async () => {
    const s = document.createElement('div');
    s.id = 'ih-sentinella';
    s.innerHTML = '<b>IronHorse non riesce a partire</b>';
    document.body.appendChild(s);
    const schermataErrore = vi.fn();
    await avviaProtetto(() => Promise.resolve(), { schermataErrore });
    expect(document.documentElement.dataset['ihAvvio']).toBe('ok');
    expect(s.hidden).toBe(true);
    expect(s.innerHTML).toBe('');
    expect(schermataErrore).not.toHaveBeenCalled();
  });

  it('errore prima del primo disegno → data-ih-avvio=errore, annota, schermataErrore(e); non rifiuta', async () => {
    const e = new Error('avvio rotto');
    const schermataErrore = vi.fn();
    await expect(avviaProtetto(() => Promise.reject(e), { schermataErrore })).resolves.toBeUndefined();
    expect(document.documentElement.dataset['ihAvvio']).toBe('errore');
    expect(schermataErrore).toHaveBeenCalledExactlyOnceWith(e);
    expect(leggiDiagnostica()[0]).toMatchObject({ dove: 'avvio', messaggio: 'avvio rotto' });
  });
});
