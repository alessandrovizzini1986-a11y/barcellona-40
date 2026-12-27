// File e installazione nell'app Android: salvaFile e il salvagente passano dal ponte (prima i Download, poi il foglio
// di condivisione). Col ponte presente, se il guscio non consegna il file NON si ripiega sul browser (nella WebView
// <a download> non fa nulla e si direbbe «scaricato» senza file): si rifiuta, e chi chiama lo dice. Vale anche quando
// la capacità «file» manca o info() non si legge (ponte rotto). Il browser resta solo per chi il ponte non l'ha; con
// window.IronHorseNativo l'app è installata.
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
  it('capacità «file»: nei Download col contenuto intero, poi il foglio di condivisione → «salvato»; né share né <a download>', async () => {
    const win = {}, n = navChe();
    const f = installaPonteFinto({}, win);
    expect(await salvaFile('ironhorse-backup-2026-12-28.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte(win) })).toBe('salvato');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(f.messaggi[0]).toMatchObject({ nome: 'ironhorse-backup-2026-12-28.json', mime: 'application/json' });
    expect(f.messaggi[1]).toMatchObject({ nome: 'ironhorse-backup-2026-12-28.json', titolo: 'ironhorse-backup-2026-12-28.json' });
    expect(f.messaggi.map(contenuto)).toEqual([TESTO, TESTO]);
    expect(n.condivisi).toEqual([]);
    expect(clic).toEqual([]);
  });
  it('il salvataggio fallisce → solo il foglio di condivisione, «proposto»: nessuno può dire dove sia il file', async () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-salva': KO } }, win);
    expect(await salvaFile('briefing.md', new Blob(['# x']), 'text/markdown', { ponte: creaPonte(win) })).toBe('proposto');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(f.messaggi[1]).toMatchObject({ nome: 'briefing.md', mime: 'text/markdown' });
    expect(contenuto(f.messaggi[1])).toBe('# x');
    expect(clic).toEqual([]);
  });
  it('tutte e due le vie fallite → la promessa rifiuta: né <a download> né share, nessun «scaricato» senza file', async () => {
    const win = {}, n = navChe();
    const f = installaPonteFinto({ risposte: { 'file-condividi': KO, 'file-salva': KO } }, win);
    await expect(salvaFile('a.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte(win) })).rejects.toThrow('consegna nativa non riuscita');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(clic).toEqual([]);
    expect(n.condivisi).toEqual([]);
  });
  it('il file non si legge (arrayBuffer rifiuta) → la promessa rifiuta, senza ripiego', async () => {
    const win = {};
    const f = installaPonteFinto({}, win);
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockRejectedValueOnce(new Error('lettura non riuscita (test)'));
    await expect(salvaFile('a.json', blob(), 'application/json', { nav: {} as Navigator, ponte: creaPonte(win) })).rejects.toThrow('lettura non riuscita');
    expect(f.messaggi).toEqual([]);
    expect(clic).toEqual([]);
  });
  it('ponte presente ma capacità «file» mancante, o ponte rotto (info() non si legge): la promessa rifiuta, né share né <a download>', async () => {
    for (const o of [{ capacita: ['voce', 'timer'] }, { rotto: 'lancia' as const }, { rotto: 'testo' as const }]) {
      const win = {}, n = navChe();
      const f = installaPonteFinto(o, win);
      await expect(salvaFile('a.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte(win) })).rejects.toThrow('consegna nativa non riuscita');
      expect(n.condivisi).toEqual([]);
      expect(clic).toEqual([]);
      expect(f.messaggi).toEqual([]);
    }
  });
  it('senza ponte (il browser): share subito, nel tocco, come sempre', async () => {
    const n = navChe();
    const p = salvaFile('a.json', blob(), 'application/json', { nav: n.nav, ponte: creaPonte({}) });
    expect(n.condivisi).toHaveLength(1);                       // prima di ogni await
    expect(await p).toBe('condiviso');
  });
  it('senza `ponte` guarda window: nell\'app trova IronHorseNativo, nel browser no', async () => {
    const n = navChe();
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: n.nav })).toBe('condiviso');
    expect(n.condivisi).toHaveLength(1);
    const f = installaPonteFinto({}, window);
    expect(await salvaFile('a.json', blob(), 'application/json', { nav: n.nav })).toBe('salvato');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(n.condivisi).toHaveLength(1);
  });
});

describe('salvagente col ponte', () => {
  it('nell\'app: nei Download col JSON intero e poi il foglio di condivisione, niente <a download>; dice com\'è andata', async () => {
    const f = installaPonteFinto({}, window);
    const s = await raccogliSalvagente('prova', null, creaStorageFinto({ gym_v1: '{"nota":"già"}' }));
    expect(scaricaSalvagente(s)).toBe('salvato');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(f.messaggi[0]).toMatchObject({ mime: 'application/json' });
    expect(String(f.messaggi[0]?.['nome'])).toMatch(/^ironhorse-salvagente-\d{4}-\d\d-\d\d\.json$/);
    expect(JSON.parse(contenuto(f.messaggi[0]))).toEqual(s);
    expect(clic).toEqual([]);
  });
  it('salvataggio fallito → solo condivisione; guscio che non consegna, senza capacità «file» o rotto → lancia, senza <a download>; senza ponte → <a download>', async () => {
    const s = await raccogliSalvagente('prova', null, null);
    const f = installaPonteFinto({ risposte: { 'file-salva': KO } }, window);
    expect(scaricaSalvagente(s)).toBe('proposto');
    expect(tipi(f)).toEqual(['file-salva', 'file-condividi']);
    expect(clic).toEqual([]);
    installaPonteFinto({ risposte: { 'file-condividi': KO, 'file-salva': KO } }, window);
    expect(() => scaricaSalvagente(s)).toThrow('consegna nativa non riuscita');
    expect(clic).toEqual([]);
    for (const o of [{ capacita: ['voce', 'timer'] }, { rotto: 'lancia' as const }]) {
      installaPonteFinto(o, window);
      expect(() => scaricaSalvagente(s)).toThrow('consegna nativa non riuscita');
      expect(clic).toEqual([]);
    }
    delete (window as { IronHorseNativo?: unknown }).IronHorseNativo;      // il browser: nulla cambia
    expect(scaricaSalvagente(s)).toBeNull();
    expect(clic).toHaveLength(1);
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
