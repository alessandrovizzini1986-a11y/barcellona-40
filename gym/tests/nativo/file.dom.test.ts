// File e installazione nell'app Android: salvaFile e il salvagente passano dal ponte (foglio di condivisione, poi
// Download) e ripiegano sul browser quando il ponte non ce la fa; con window.IronHorseNativo l'app è installata.
// Il browser senza ponte resta quello di tests/pwa/file.dom.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { raccogliSalvagente, scaricaSalvagente } from '../../src/errori/salvagente.ts';
import { creaPonte } from '../../src/nativo/ponte.ts';
import { salvaFile } from '../../src/pwa/file.ts';
import { eInstallata, suggerisciInstallazione } from '../../src/pwa/installazione.ts';
import { installaPonteFinto, type PonteFinto } from '../fabbrica/ponte-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

let clic: string[] = [];
beforeEach(() => {
  clic = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:prova/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clic.push(this.download); });
});
afterEach(() => { delete (window as { IronHorseNativo?: unknown }).IronHorseNativo; });

const KO = { ok: false, errore: 'interno' };
const TESTO = '{"sessioni":[],"nota":"più tardi"}';
const blob = (): Blob => new Blob([TESTO], { type: 'application/json' });
/** Il contenuto di un messaggio file-*, riletto dal base64. */
const contenuto = (m: Record<string, unknown> | undefined): string =>
  new TextDecoder().decode(Uint8Array.from(atob(String(m?.['base64'])), (c) => c.charCodeAt(0)));
const tipi = (f: PonteFinto): unknown[] => f.messaggi.map((m) => m['tipo']);
/** navigator che saprebbe condividere: nell'app non deve essere usato finché il ponte funziona. */
function navChe() {
  const condivisi: ShareData[] = [];
  return { condivisi, nav: { canShare: () => true, share: (d: ShareData) => { condivisi.push(d); return Promise.resolve(); } } as unknown as Navigator };
}

describe('salvaFile col ponte', () => {
  it('capacità «file»: file-condividi col contenuto intero → «condiviso»; né share né <a download>', async () => {
    const win = {}, n = navChe();
    const f = installaPonteFinto({}, win);
    expect(await salvaFile('ironhorse-backup-2026-12-28.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte(win) })).toBe('condiviso');
    expect(f.messaggi).toHaveLength(1);
    expect(f.messaggi[0]).toMatchObject({ tipo: 'file-condividi', nome: 'ironhorse-backup-2026-12-28.json', mime: 'application/json', titolo: 'ironhorse-backup-2026-12-28.json' });
    expect(contenuto(f.messaggi[0])).toBe(TESTO);
    expect(n.condivisi).toEqual([]);
    expect(clic).toEqual([]);
  });
  it('la condivisione fallisce → file-salva, «scaricato» (il file è nei Download: la riga condividi.android resta vera)', async () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-condividi': KO } }, win);
    expect(await salvaFile('briefing.md', new Blob(['# x']), 'text/markdown', { ponte: creaPonte(win) })).toBe('scaricato');
    expect(tipi(f)).toEqual(['file-condividi', 'file-salva']);
    expect(f.messaggi[1]).toMatchObject({ nome: 'briefing.md', mime: 'text/markdown' });
    expect(contenuto(f.messaggi[1])).toBe('# x');
    expect(clic).toEqual([]);
  });
  it('primaSalva (il backup prima di un azzeramento): solo file-salva, «scaricato»', async () => {
    const win = {};
    const f = installaPonteFinto({}, win);
    expect(await salvaFile('a.json', blob(), 'application/json', { ponte: creaPonte(win), primaSalva: true })).toBe('scaricato');
    expect(tipi(f)).toEqual(['file-salva']);
  });
  it('tutte e due le vie fallite → il browser: qui <a download>', async () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-condividi': KO, 'file-salva': KO } }, win);
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: {} as Navigator, ponte: creaPonte(win) })).toBe('scaricato');
    expect(tipi(f)).toEqual(['file-condividi', 'file-salva']);
    expect(clic).toEqual(['a.json']);
  });
  it('capacità «file» mancante o ponte rotto: il browser, subito e senza messaggi (share resta nel tocco)', async () => {
    for (const o of [{ capacita: ['voce', 'timer'] }, { rotto: 'lancia' as const }]) {
      const win = {}, n = navChe();
      const f = installaPonteFinto(o, win);
      const p = salvaFile('a.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte(win) });
      expect(n.condivisi).toHaveLength(1);                     // prima di ogni await
      expect(await p).toBe('condiviso');
      expect(f.messaggi).toEqual([]);
    }
  });
  it('senza `ponte` guarda window: nell\'app trova IronHorseNativo, nel browser no', async () => {
    const n = navChe();
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: n.nav })).toBe('condiviso');
    expect(n.condivisi).toHaveLength(1);
    const f = installaPonteFinto({}, window);
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: n.nav })).toBe('condiviso');
    expect(tipi(f)).toEqual(['file-condividi']);
    expect(n.condivisi).toHaveLength(1);
  });
});

describe('salvagente col ponte', () => {
  it('nell\'app: file-condividi col JSON intero, niente <a download>', async () => {
    const f = installaPonteFinto({}, window);
    const s = await raccogliSalvagente('prova', null, creaStorageFinto({ gym_v1: '{"nota":"già"}' }));
    scaricaSalvagente(s);
    expect(tipi(f)).toEqual(['file-condividi']);
    expect(f.messaggi[0]).toMatchObject({ mime: 'application/json' });
    expect(String(f.messaggi[0]?.['nome'])).toMatch(/^ironhorse-salvagente-\d{4}-\d\d-\d\d\.json$/);
    expect(JSON.parse(contenuto(f.messaggi[0]))).toEqual(s);
    expect(clic).toEqual([]);
  });
  it('condivisione fallita → Download; ponte che non consegna o rotto → <a download> come nel browser', async () => {
    const s = await raccogliSalvagente('prova', null, null);
    const f = installaPonteFinto({ risposte: { 'file-condividi': KO } }, window);
    scaricaSalvagente(s);
    expect(tipi(f)).toEqual(['file-condividi', 'file-salva']);
    expect(clic).toEqual([]);
    installaPonteFinto({ risposte: { 'file-condividi': KO, 'file-salva': KO } }, window);
    scaricaSalvagente(s);
    expect(clic).toHaveLength(1);
    installaPonteFinto({ rotto: 'lancia' }, window);
    scaricaSalvagente(s);
    expect(clic).toHaveLength(2);
  });
});

describe('installazione nell\'app Android', () => {
  const finestra = (o: { nativo?: boolean; standalone?: boolean; ios?: boolean }): Window => ({
    ...(o.nativo ? { IronHorseNativo: installaPonteFinto({}, {}) } : {}),
    navigator: o.ios ? { standalone: false } : {},
    matchMedia: () => ({ matches: o.standalone === true }),
  }) as unknown as Window;

  it('con window.IronHorseNativo l\'app è installata e nessuno invita a installarla', () => {
    expect(eInstallata(finestra({ nativo: true }))).toBe(true);
    expect(suggerisciInstallazione(finestra({ nativo: true }))).toBe('nessuno');
    expect(suggerisciInstallazione(finestra({ nativo: true, ios: true }))).toBe('nessuno');
  });
  it('senza ponte, come prima', () => {
    expect(eInstallata(finestra({}))).toBe(false);
    expect(eInstallata(finestra({ standalone: true }))).toBe(true);
    expect(suggerisciInstallazione(finestra({ ios: true }))).toBe('ios');
  });
});
