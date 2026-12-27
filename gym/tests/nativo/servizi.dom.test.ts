// I Servizi dentro l'app Android: con window.IronHorseNativo creaServizi sceglie, capacità per capacità, gli adattatori
// nativi di voce, schermo, aptica, file, stampa e timer; dove la capacità manca resta ciò che fa il browser (i Servizi
// senza ponte sono quelli di tests/integrazione/servizi.dom.test.ts). Guscio vero di gym/index.html in happy-dom.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COSTANTI, HAP } from '../../src/costanti.ts';
import { azzeraDiagnostica } from '../../src/errori/diagnostica.ts';
import { creaServizi, type ServiziApp } from '../../src/app/servizi.ts';
import { LIMITE_NATIVO, pannelloSchermo } from '../../src/ui/allenamento/pannello-voce.ts';
import { testo } from '../../src/ui/testi.ts';
import { installaPonteFinto, type OpzioniPonteFinto, type PonteFinto } from '../fabbrica/ponte-finto.ts';
import { archivioFinto, montaGuscio } from '../integrazione/aiuti.ts';

const ORA = new Date('2026-11-16T18:00:00+01:00');

let s: ServiziApp;
let finto: PonteFinto;

function crea(o: OpzioniPonteFinto = {}): void {
  finto = installaPonteFinto(o, window);
  s = creaServizi({ modo: 'proprietario', archivio: archivioFinto(), rapporto: null, doc: document, win: window });
}
const tipi = (): unknown[] => finto.messaggi.map((m) => m['tipo']);
/** happy-dom non ha window.print: una spia al suo posto, tolta a fine test. */
function spiaStampa(): ReturnType<typeof vi.fn> {
  const spia = vi.fn();
  (window as { print?: unknown }).print = spia;
  return spia;
}
const di = (tipo: string): Record<string, unknown>[] => finto.messaggi.filter((m) => m['tipo'] === tipo);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'] });
  vi.setSystemTime(ORA);
  localStorage.clear();
  azzeraDiagnostica();
  montaGuscio();
});
afterEach(() => {
  vi.useRealTimers();
  delete (window as { IronHorseNativo?: unknown }).IronHorseNativo;
  delete (window as { print?: unknown }).print;
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('con tutte le capacità', () => {
  beforeEach(() => { crea(); });

  it('voce: quella del telefono; disponibile() lo chiede al guscio, la prova del pannello parla col messaggio «voce»', () => {
    expect(s.voce.disponibile()).toBe(true);
    s.voce.parla('Vai! Hack squat', 'media');
    expect(tipi()).toEqual(['voce-stato', 'voce']);
    expect(di('voce')[0]).toEqual({ tipo: 'voce', testo: 'Vai! Hack squat', volume: COSTANTI.voce.media, velocita: COSTANTI.voce.rate });
  });
  it('aptica: il messaggio «vibra»', () => {
    expect(s.aptica.vibra('serie', 'tocco')).toBe(true);
    expect(di('vibra')).toEqual([{ tipo: 'vibra', schema: [22] }]);
  });
  it('timer: avvio → «timer» coi testi della Focus Bar e schermo acceso; fermo → «timer-ferma» e schermo libero', () => {
    s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
    expect(di('timer')).toEqual([expect.objectContaining({
      fine: ORA.getTime() + 90_000, tot: 90, titolo: 'Recupero · Hack squat', fineTitolo: 'Recupero finito', volume: COSTANTI.voce.bassa,
    })]);
    expect(String(di('timer')[0]?.['frase'])).toMatch(/^Vai! /);
    expect(di('schermo')).toEqual([{ tipo: 'schermo', acceso: true }]);
    expect(s.schermo.stato()).toBe('attivo');
    s.motore.ferma();
    expect(tipi().at(-2)).toBe('timer-ferma');
    expect(di('schermo')).toEqual([{ tipo: 'schermo', acceso: true }, { tipo: 'schermo', acceso: false }]);
    expect(s.schermo.stato()).toBe('libero');
  });
  it('scadenza viva: la frase la dice la pagina col messaggio «voce», dopo aver chiesto timer-esito', () => {
    s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
    vi.advanceTimersByTime(90_000);
    const dopo = tipi().slice(tipi().indexOf('timer-esito'));
    expect(dopo.filter((t) => t === 'timer-esito' || t === 'voce' || t === 'timer-ferma')).toEqual(['timer-esito', 'voce', 'timer-ferma']);
    expect(di('voce').map((m) => m['testo'])).toEqual(['Dieci secondi', di('timer')[0]?.['frase']]);   // la stessa frase data al guscio
  });
  it('salvaFile: nei Download e poi il foglio di condivisione; s.fileNativo lo dichiara', async () => {
    expect(s.fileNativo).toBe(true);
    expect(await s.salvaFile('a.json', new Blob(['{}']), 'application/json')).toBe('salvato');
    expect(tipi().filter((t) => String(t).startsWith('file-'))).toEqual(['file-salva', 'file-condividi']);
  });
  it('report: «Salva PDF» manda «stampa» col nome del giorno, e window.print non parte', () => {
    const stampa = spiaStampa();
    s.router.avvia(s.viste, 'report');
    document.querySelector<HTMLElement>('#btnPrint')?.click();
    vi.advanceTimersByTime(COSTANTI.report.stampaDopoMs);
    expect(di('stampa')).toEqual([{ tipo: 'stampa', nome: 'ironhorse-report-2026-11-16' }]);
    expect(stampa).not.toHaveBeenCalled();
  });
  it('pannello «Schermo»: a telefono bloccato l\'avviso arriva dal guscio, e la riga sotto lo dice', () => {
    expect(s.timerNativo).toBe(true);
    s.router.avvia(s.viste, 'allenamento');
    expect(document.querySelector('#hero .limite')?.textContent).toBe(LIMITE_NATIVO.notifica);
    expect(pannelloSchermo('seduta', 'notifica')).toContain(LIMITE_NATIVO.notifica);
    expect(pannelloSchermo('seduta', 'notifica')).not.toContain(testo('schermo.limite'));
    expect(pannelloSchermo('seduta')).toContain(testo('schermo.limite'));
  });
  it('notifiche spente: la riga lo dice (solo a voce; con la voce su Off, niente) e «Attiva le notifiche» lo chiede al guscio', () => {
    finto.risposte['permessi'] = { ok: true, notifiche: false, svegliaEsatta: true };
    s.router.avvia(s.viste, 'allenamento');
    const riga = (): string | null | undefined => document.querySelector('#hero .schermo .limite')?.textContent;
    expect(riga()).toBe(LIMITE_NATIVO.voce);
    document.querySelector<HTMLElement>('#hero [data-a="voce"][data-v="off"]')?.click();
    vi.advanceTimersByTime(50);
    expect(riga()).toBe(LIMITE_NATIVO.niente);
    document.querySelector<HTMLElement>('#hero [data-a="notifiche"]')?.click();
    expect(di('chiedi-notifiche')).toHaveLength(1);
    window.dispatchEvent(new CustomEvent('ironhorse-nativo', { detail: { tipo: 'permessi', notifiche: true, svegliaEsatta: true } }));
    vi.advanceTimersByTime(50);
    expect(riga()).toBe(LIMITE_NATIVO.notifica);
    expect(document.querySelector('#hero [data-a="notifiche"]')).toBeNull();
    expect(document.getElementById('toasts')?.textContent).toContain('Notifiche attive');
  });
  it('rientro (cicloVita.visibile): «pronto» ridetto al guscio, in fondo, perché quello dell\'avvio può essersi perso', () => {
    expect(di('pronto')).toEqual([]);                          // quello dell'avvio lo manda main.ts, non i Servizi
    s.cicloVita.visibile?.(false);
    expect(di('pronto')).toEqual([{ tipo: 'pronto' }]);
    expect(tipi().at(-1)).toBe('pronto');                      // dopo la riconciliazione del timer, lo schermo e i permessi
    s.cicloVita.nascosta?.();
    s.cicloVita.visibile?.(false);
    expect(di('pronto')).toHaveLength(2);                      // a ogni rientro
  });
  it('diagnostica: «Installata: sì»', async () => {
    s.router.avvia(s.viste, 'storico');
    document.querySelector<HTMLElement>('#btnDiagnostica')?.click();
    await vi.waitFor(() => { expect(document.querySelector('.dati-diagnostica')?.textContent).toContain('Installata: sì'); });
  });
});

describe('fine recupero con l\'app davanti e la pagina in ritardo: il guscio tace (tocca alla pagina), i segnali li dà lei', () => {
  const FINE = ORA.getTime() + 90_000;
  /** document.visibilityState comandabile (happy-dom lo tiene a 'visible'), con la notifica che darebbe pwa/ciclo-vita.ts. */
  const pagina = (v: DocumentVisibilityState): void => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    if (v === 'hidden') s.cicloVita.nascosta?.();
    else s.cicloVita.visibile?.(false);
  };
  const recupero = (o: OpzioniPonteFinto = {}): void => {
    crea(o);
    s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
  };
  const banner = (): string | null | undefined => {
    const host = document.getElementById('avviso-perso');
    return host?.hidden === false ? host.querySelector('[data-testid="avviso-perso-titolo"]')?.textContent : null;
  };
  const VIBRA = [{ tipo: 'vibra', schema: [...HAP.recupero] }];

  it('pagina sempre visibile, timer fermi fino a 10 s dopo la fine (una finestra di conferma aperta): vibrazione, frase e banner', () => {
    recupero();
    vi.setSystemTime(FINE + 10_000);
    vi.advanceTimersByTime(1000);                               // il giro del motore rimasto in coda
    expect(di('timer-esito')).toHaveLength(1);                  // prima lo si chiede al guscio: non ha avvisato
    expect(di('vibra')).toEqual(VIBRA);
    expect(di('voce').map((m) => m['testo'])).toEqual([di('timer')[0]?.['frase']]);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
    expect(s.motore.attivo()).toBe(false);
  });
  it('lo stesso se prima del motore arriva un «rientro» a pagina già visibile (il focus che torna dalla finestra)', () => {
    recupero();
    vi.setSystemTime(FINE + 10_000);
    s.cicloVita.visibile?.(false);
    expect(di('vibra')).toEqual(VIBRA);
    expect(di('voce')).toHaveLength(1);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
  });
  it('pagina nascosta e di nuovo visibile prima della fine: da lì è rimasta davanti, e in ritardo i segnali arrivano', () => {
    recupero();
    pagina('hidden');
    vi.setSystemTime(ORA.getTime() + 30_000);
    pagina('visible');
    vi.setSystemTime(FINE + 10_000);
    vi.advanceTimersByTime(1000);
    expect(di('vibra')).toEqual(VIBRA);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
  });
  it('pagina nascosta e di nuovo visibile dopo la fine (un rientro): solo il banner, niente segnali in ritardo', () => {
    recupero();
    pagina('hidden');
    vi.setSystemTime(FINE + 10_000);
    pagina('visible');
    expect(di('timer-esito')).toHaveLength(1);
    expect(di('vibra')).toEqual([]);
    expect(di('voce')).toEqual([]);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
  });
  it('un «rientro» annunciato a pagina ancora nascosta (pageshow dalla bfcache) non conta: al rientro vero dopo la fine, solo il banner', () => {
    recupero();
    pagina('hidden');
    vi.setSystemTime(ORA.getTime() + 30_000);
    s.cicloVita.visibile?.(true);                               // visibilityState è ancora 'hidden'
    vi.setSystemTime(FINE + 10_000);
    pagina('visible');
    expect(di('vibra')).toEqual([]);
    expect(di('voce')).toEqual([]);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
  });
  it('il guscio risponde che ha già avvisato lui: né segnali né banner', () => {
    recupero();
    finto.risposte['timer-esito'] = { ok: true, avvisato: true, alle: FINE };
    vi.setSystemTime(FINE + 10_000);
    vi.advanceTimersByTime(1000);
    expect(di('timer-esito')).toHaveLength(1);
    expect(di('vibra')).toEqual([]);
    expect(di('voce')).toEqual([]);
    expect(banner()).toBeNull();
  });
  it('senza la capacità «timer» (come nel browser): anche a pagina sempre visibile, in ritardo c\'è solo il banner', () => {
    recupero({ capacita: ['voce', 'aptica'] });
    vi.setSystemTime(FINE + 10_000);
    vi.advanceTimersByTime(1000);
    expect(di('vibra')).toEqual([]);
    expect(di('voce')).toEqual([]);
    expect(banner()).toBe('⏱ Recupero finito alle 18:01');
  });
});

describe('motore di sintesi che arriva dopo la pagina', () => {
  it('il pannello nasce «Suoni» e passa a «Voce» da solo quando il motore è pronto, senza un tocco', () => {
    crea({ risposte: { 'voce-stato': { ok: true, pronta: false, italiano: false } } });
    s.router.avvia(s.viste, 'allenamento');
    const titolo = (): string | null | undefined => document.querySelector('#hero .voce > span')?.textContent;
    expect(titolo()).toBe('🔊 Suoni');
    vi.advanceTimersByTime(2000);
    expect(titolo()).toBe('🔊 Suoni');
    finto.risposte['voce-stato'] = { ok: true, pronta: true, italiano: true };
    vi.advanceTimersByTime(1100);
    expect(titolo()).toBe('🔊 Voce');
    expect(document.querySelector('#hero [data-a="voceprova"]')).not.toBeNull();
    const chieste = di('voce-stato').length;
    vi.advanceTimersByTime(5000);                                   // pronta: non lo si chiede più
    expect(di('voce-stato')).toHaveLength(chieste);
  });
  it('notifiche spente e motore di sintesi che non c\'è: la riga sotto «Schermo» non promette la voce', () => {
    crea({ risposte: { 'voce-stato': { ok: true, pronta: false, italiano: false }, permessi: { ok: true, notifiche: false, svegliaEsatta: true } } });
    s.router.avvia(s.viste, 'allenamento');
    expect(document.querySelector('#hero .voce > span')?.textContent).toBe('🔊 Suoni');
    expect(document.querySelector('#hero .schermo .limite')?.textContent).toBe(LIMITE_NATIVO.muto);
    expect(document.querySelector('#hero [data-a="notifiche"]')).not.toBeNull();
  });
  it('motore pronto ma senza voce italiana: la riga sotto il pannello della voce', () => {
    crea({ risposte: { 'voce-stato': { ok: true, pronta: true, italiano: false } } });
    s.router.avvia(s.viste, 'allenamento');
    expect(document.querySelector('#hero > .limite')?.textContent).toContain('manca la voce italiana');
    expect(document.querySelector('#hero .voce > span')?.textContent).toBe('🔊 Voce');
  });
});

describe('capacità che mancano: resta il browser', () => {
  it('senza «stampa» (o se il guscio dice di no): window.print', () => {
    for (const o of [{ capacita: ['voce'] }, { risposte: { stampa: { ok: false, errore: 'interno' } } }]) {
      montaGuscio();
      crea(o);
      const stampa = spiaStampa();
      s.router.avvia(s.viste, 'report');
      document.querySelector<HTMLElement>('#btnPrint')?.click();
      vi.advanceTimersByTime(COSTANTI.report.stampaDopoMs);
      expect(stampa).toHaveBeenCalledTimes(1);
    }
  });
  it('solo «aptica»: nessun messaggio di voce, schermo o timer; la voce è quella del browser', () => {
    crea({ capacita: ['aptica'] });
    s.voce.disponibile();
    s.voce.parla('Vai!', 'bassa');
    s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
    s.motore.ferma();
    s.aptica.vibra('tap', 'tocco');
    expect(tipi()).toEqual(['vibra']);
    expect(s.schermo.stato()).not.toBe('attivo');
    expect(s.timerNativo).toBe(false);
    s.router.avvia(s.viste, 'allenamento');
    expect(document.querySelector('#hero .limite')?.textContent).toBe(testo('schermo.limite'));   // senza timer nativo resta vera quella di sempre
  });
  it('ponte rotto: i Servizi nascono e lavorano come nel browser', () => {
    crea({ rotto: 'lancia' });
    expect(() => {
      s.voce.parla('Vai!', 'bassa');
      s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
      vi.advanceTimersByTime(1000);
      s.motore.ferma();
    }).not.toThrow();
    expect(s.motore.attivo()).toBe(false);
  });
});
