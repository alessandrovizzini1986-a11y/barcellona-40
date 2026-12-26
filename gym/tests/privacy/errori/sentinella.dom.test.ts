// public/sentinella.js (bp-5 §8.4, C-22): ES5 eseguito com'è in happy-dom. Errori precoci, controllo dei browser
// minimi con il testo browser.vecchio (uguale a ui/testi.ts), riquadro dopo 10 s senza data-ih-avvio, download delle
// sole chiavi gym_*.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TESTI } from '../../../src/ui/testi.ts';

// in happy-dom URL è quello della finestra finta: il percorso si costruisce con node:path
const CODICE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../public/sentinella.js'), 'utf8');
const w = window as unknown as Record<string, unknown>;

function esegui(o: { idb?: boolean; colorMix?: boolean } = {}): void {
  w.indexedDB = o.idb === false ? undefined : {};
  // in happy-dom window.CSS dà un oggetto nuovo a ogni lettura: si sostituisce del tutto
  vi.stubGlobal('CSS', { supports: (p: string, v?: string) => (p === 'color' && v?.includes('color-mix') ? o.colorMix !== false : true) });
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- è proprio lo script classico da provare, così com'è
  (new Function(CODICE) as () => void)();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  document.body.innerHTML = '<div id="ih-sentinella" hidden></div>';
  delete document.documentElement.dataset['ihAvvio'];
  delete w.__ihErroriPrecoci;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete w.indexedDB;
  delete w.IronHorseNativo;
});

describe('sentinella.js', () => {
  it('ES5: niente let/const, frecce, template literal, classi', () => {
    const senzaCommenti = CODICE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(senzaCommenti).not.toMatch(/\b(let|const|class)\s|=>|`/);
  });

  it('testo browser.vecchio copiato alla lettera da ui/testi.ts (C-22)', () => {
    expect(CODICE).toContain("'" + (TESTI['browser.vecchio'] ?? '?') + "'");
  });

  it('dopo 10 s senza data-ih-avvio: riquadro con «Ricarica» e «Scarica i dati»', () => {
    esegui();
    vi.advanceTimersByTime(9_999);
    const host = document.getElementById('ih-sentinella');
    expect(host?.hidden).toBe(true);
    vi.advanceTimersByTime(1);
    expect(host?.hidden).toBe(false);
    expect(host?.getAttribute('role')).toBe('alert');
    expect(host?.textContent).toContain('IronHorse non riesce a partire');
    expect([...(host?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['Ricarica', 'Scarica i dati']);
  });

  it('avvio riuscito prima dei 10 s: nessun riquadro', () => {
    esegui();
    document.documentElement.dataset['ihAvvio'] = 'ok';
    vi.advanceTimersByTime(11_000);
    expect(document.getElementById('ih-sentinella')?.hidden).toBe(true);
  });

  it('«Scarica i dati»: solo le chiavi gym_* di CHIAVI_SALVAGENTE, in un file salvagente', async () => {
    localStorage.clear();
    localStorage.setItem('gym_v1', '{"v":3}');
    localStorage.setItem('gym_noauto', '1');
    localStorage.setItem('londra_x', 'privato');
    const crea = vi.fn<(b: Blob) => string>(() => 'blob:sentinella');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crea, revokeObjectURL: vi.fn() }));
    const scaricati: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { scaricati.push(this.download); });
    esegui();
    vi.advanceTimersByTime(10_000);
    document.querySelector<HTMLElement>('[data-sentinella="scarica"]')?.click();
    expect(scaricati).toHaveLength(1);
    expect(scaricati[0]).toMatch(/^ironhorse-salvagente-\d{4}-\d{2}-\d{2}\.json$/);
    const x = JSON.parse(await (crea.mock.calls[0]?.[0] as Blob).text()) as { formato: string; localStorage: Record<string, unknown> };
    expect(x.formato).toBe('ironhorse-salvagente');
    expect(Object.keys(x.localStorage)).toEqual(['gym_v1', 'gym_v1_bak', 'palestra_dati_v1', 'gym_timer_v1', 'gym_voce', 'gym_noauto', 'gym_tut_v1']);
    expect(x.localStorage).toMatchObject({ gym_v1: '{"v":3}', gym_noauto: '1' });
    expect(JSON.stringify(x)).not.toContain('privato');
    localStorage.clear();
  });

  it('nell\'app Android «Scarica i dati» va al guscio con file-salva (UTF-8 intero) e lo dice; niente <a download>', () => {
    localStorage.clear();
    localStorage.setItem('gym_v1', '{"nota":"più tardi"}');
    const scaricati: string[] = [], inviati: { tipo: string; nome: string; mime: string; base64: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { scaricati.push(this.download); });
    w.IronHorseNativo = { invia: (json: string) => { inviati.push(JSON.parse(json) as typeof inviati[number]); return '{"ok":true,"dove":"Download"}'; } };
    esegui();
    vi.advanceTimersByTime(10_000);
    const b = document.querySelector<HTMLElement>('[data-sentinella="scarica"]');
    b?.click();
    expect(scaricati).toEqual([]);
    expect(inviati).toHaveLength(1);
    expect(inviati[0]).toMatchObject({ tipo: 'file-salva', mime: 'application/json' });
    expect(inviati[0]?.nome).toMatch(/^ironhorse-salvagente-\d{4}-\d{2}-\d{2}\.json$/);
    const x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(inviati[0]?.base64 ?? ''), (c) => c.charCodeAt(0)))) as { formato: string; localStorage: Record<string, unknown> };
    expect(x.formato).toBe('ironhorse-salvagente');
    expect(x.localStorage['gym_v1']).toBe('{"nota":"più tardi"}');
    expect(b?.textContent).toBe('Salvati in Download ✔');
    localStorage.clear();
  });

  it('ponte presente che lancia, risponde no o non è JSON: nessuna eccezione, niente <a download> (nell\'app non fa nulla): il bottone lo dice', () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:sentinella'), revokeObjectURL: vi.fn() }));
    const scaricati: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { scaricati.push(this.download); });
    const rotti = [() => { throw new Error('ponte rotto (test)'); }, () => '{"ok":false,"errore":"scrittura"}', () => 'non sono JSON'];
    for (const invia of rotti) {
      document.body.innerHTML = '<div id="ih-sentinella" hidden></div>';
      w.IronHorseNativo = { invia };
      esegui();
      vi.advanceTimersByTime(10_000);
      const b = document.querySelector<HTMLElement>('[data-sentinella="scarica"]');
      expect(() => b?.click()).not.toThrow();
      expect(scaricati).toEqual([]);
      expect(b?.textContent).toBe('Non sono riuscito a salvarli');
    }
  });

  it('IronHorseNativo senza invia non è il ponte: resta <a download>, come nel browser', () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:sentinella'), revokeObjectURL: vi.fn() }));
    const scaricati: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { scaricati.push(this.download); });
    w.IronHorseNativo = {};
    esegui();
    vi.advanceTimersByTime(10_000);
    const b = document.querySelector<HTMLElement>('[data-sentinella="scarica"]');
    b?.click();
    expect(scaricati).toHaveLength(1);
    expect(b?.textContent).toBe('Scarica i dati');
  });

  it('browser senza IndexedDB o senza color-mix(): browser.vecchio SUBITO, senza bottoni', () => {
    for (const o of [{ idb: false }, { colorMix: false }]) {
      document.body.innerHTML = '<div id="ih-sentinella" hidden></div>';
      esegui(o);
      const host = document.getElementById('ih-sentinella');
      expect(host?.hidden).toBe(false);
      expect(host?.textContent).toBe(TESTI['browser.vecchio']);
      expect(host?.querySelectorAll('button')).toHaveLength(0);
    }
  });

  it('dentro l\'app Android il rimedio è un altro: aggiornare «Android System WebView» dal Play Store, non il browser', () => {
    w.IronHorseNativo = { invia: () => '{"ok":true}' };
    esegui({ colorMix: false });
    const host = document.getElementById('ih-sentinella');
    expect(host?.hidden).toBe(false);
    expect(host?.textContent).toBe('Su questo telefono il componente «Android System WebView» è troppo vecchio per IronHorse: aggiornalo dal Play Store '
      + '(serve la versione 111 o più recente; su Android 8 e 9 aggiorna Chrome) e riapri l\'app.');
    expect(host?.textContent).not.toContain('iOS');
    expect(host?.querySelectorAll('button')).toHaveLength(0);
  });

  it('errori precoci in window.__ihErroriPrecoci (al massimo 20)', () => {
    esegui();
    for (let i = 0; i < 25; i++) window.dispatchEvent(Object.assign(new Event('error'), { message: 'precoce ' + String(i), error: new Error('precoce ' + String(i)) }));
    const p = w.__ihErroriPrecoci as { name: string; message: string }[];
    expect(p).toHaveLength(20);
    expect(p[0]).toMatchObject({ name: 'Error', message: 'precoce 0' });
  });
});
