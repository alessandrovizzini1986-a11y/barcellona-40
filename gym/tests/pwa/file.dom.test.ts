// Consegna dei file e installazione (bp-2 §13.2–13.3; INV-197, INV-201 [Q], C-34, C-45).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COSTANTI } from '../../src/costanti.ts';
import { attivazioneValida, salvaFile } from '../../src/pwa/file.ts';
import { eInstallata, suggerisciInstallazione } from '../../src/pwa/installazione.ts';

let creati: string[] = [];
let revocati: string[] = [];
let clic: { href: string; download: string }[] = [];
beforeEach(() => {
  creati = [];
  revocati = [];
  clic = [];
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => { const u = 'blob:prova/' + ++n; creati.push(u); return u; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u: string) => { revocati.push(u); });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clic.push({ href: this.href, download: this.download });
  });
});
afterEach(() => { vi.useRealTimers(); });

const blob = (): Blob => new Blob(['{"a":1}'], { type: 'application/json' });
const navCon = (o: Partial<Navigator>): Navigator => o as Navigator;

describe('salvaFile', () => {
  it('senza condivisione di file: <a download>, revoca a 60 s (non subito, INV-197)', async () => {
    vi.useFakeTimers();
    const esito = await salvaFile('ironhorse-backup-2026-11-20.json', blob(), 'application/json', { nav: navCon({}) });
    expect(esito).toBe('scaricato');
    expect(clic).toEqual([{ href: 'blob:prova/1', download: 'ironhorse-backup-2026-11-20.json' }]);
    expect(document.querySelector('a[download]')).toBeNull();
    vi.advanceTimersByTime(COSTANTI.revocaUrlMs - 1);
    expect(revocati).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(revocati).toEqual(['blob:prova/1']);
  });
  it('revoca anche su pagehide (tramite ciclo-vita.ts), una volta sola', async () => {
    vi.useFakeTimers();
    await salvaFile('a.json', blob(), 'application/json', { nav: navCon({}) });
    window.dispatchEvent(new Event('pagehide'));
    expect(revocati).toEqual(['blob:prova/1']);
    vi.advanceTimersByTime(COSTANTI.revocaUrlMs);
    window.dispatchEvent(new Event('pagehide'));
    expect(revocati).toEqual(['blob:prova/1']);
  });
  it('canShare({files}) vero → share con il file e il titolo, subito', async () => {
    const condivisi: ShareData[] = [];
    const nav = navCon({
      canShare: (d?: ShareData) => (d?.files?.length ?? 0) === 1,
      share: (d?: ShareData) => { if (d) condivisi.push(d); return Promise.resolve(); },
    });
    const p = salvaFile('briefing.md', new Blob(['# x']), 'text/markdown', { nav });
    expect(condivisi).toHaveLength(1);                  // chiamato prima di ogni await
    expect(await p).toBe('condiviso');
    expect(condivisi[0]?.title).toBe('briefing.md');
    expect(condivisi[0]?.files?.[0]?.name).toBe('briefing.md');
    expect(condivisi[0]?.files?.[0]?.type).toBe('text/markdown');
    expect(clic).toEqual([]);
  });
  it('AbortError → annullato, senza download; altro errore → download', async () => {
    const annulla = navCon({ canShare: () => true, share: () => Promise.reject(new DOMException('chiuso', 'AbortError')) });
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: annulla })).toBe('annullato');
    expect(clic).toEqual([]);
    const rifiuta = navCon({ canShare: () => true, share: () => Promise.reject(new DOMException('no', 'NotAllowedError')) });
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: rifiuta })).toBe('scaricato');
    expect(clic).toHaveLength(1);
  });
  it('canShare che dice no (C-34: .json su Android) o che lancia → download', async () => {
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: navCon({ canShare: () => false, share: () => Promise.resolve() }) })).toBe('scaricato');
    expect(await salvaFile('a.json', blob(), 'application/json', {
      nav: navCon({ canShare: () => { throw new TypeError('no'); }, share: () => Promise.resolve() }),
    })).toBe('scaricato');
    expect(clic).toHaveLength(2);
  });
});

describe('attivazioneValida (C-45)', () => {
  it('true solo con userActivation.isActive; senza userActivation false', () => {
    expect(attivazioneValida(navCon({}))).toBe(false);
    expect(attivazioneValida({ userActivation: { isActive: true, hasBeenActive: true } } as unknown as Navigator)).toBe(true);
    expect(attivazioneValida({ userActivation: { isActive: false, hasBeenActive: true } } as unknown as Navigator)).toBe(false);
    expect(attivazioneValida()).toBe(false);            // happy-dom non ha userActivation
  });
});

describe('installazione (bp-2 §13.2)', () => {
  const win = (standalone: boolean | undefined, displayMode: boolean): Window => ({
    navigator: standalone === undefined ? {} : { standalone },
    matchMedia: () => ({ matches: displayMode }),
  }) as unknown as Window;
  it('installata con display-mode standalone o navigator.standalone', () => {
    expect(eInstallata(win(undefined, true))).toBe(true);
    expect(eInstallata(win(true, false))).toBe(true);
    expect(eInstallata(win(false, false))).toBe(false);
    expect(eInstallata({ navigator: {}, matchMedia: () => { throw new Error('no'); } } as unknown as Window)).toBe(false);
  });
  it('suggerimento solo su WebKit mobile non installato', () => {
    expect(suggerisciInstallazione(win(false, false))).toBe('ios');
    expect(suggerisciInstallazione(win(true, false))).toBe('nessuno');
    expect(suggerisciInstallazione(win(undefined, false))).toBe('nessuno');
  });
});
