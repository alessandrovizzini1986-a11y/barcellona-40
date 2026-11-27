// Salvagente (bp-5 §7.3, §9.7): solo le CHIAVI_SALVAGENTE, mai i segreti né la diagnostica, IDB in sola lettura con
// un tempo massimo, download con revoca a 60 s; il file torna dentro con la pipeline d'import (formato 'salvagente').
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { decifraPerImport } from '../../../src/condivisione/backup.ts';
import { CHIAVI_SALVAGENTE, raccogliSalvagente, scaricaSalvagente } from '../../../src/errori/salvagente.ts';
import { preparaImport } from '../../../src/persistenza/importa.ts';
import { creaStorageFinto } from '../../fabbrica/storage-finto.ts';
import { S, seduta, stato } from '../../fabbrica/sintetico.ts';
import { ADESSO, scriviStore } from '../../persistenza/fabbrica.ts';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const st = stato([seduta({ id: '2026-11-03-s1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } })]);

describe('raccogliSalvagente', () => {
  it('chiavi elencate', () => {
    expect(CHIAVI_SALVAGENTE).toEqual(['gym_v1', 'gym_v1_bak', 'palestra_dati_v1', 'gym_timer_v1', 'gym_voce', 'gym_noauto', 'gym_tut_v1']);
  });

  it('solo le chiavi gym_* elencate (le altre app dell\'origine restano fuori); IDB senza segreti né diagnostica', async () => {
    const storage = creaStorageFinto({ gym_v1: '{"v":3,"sessioni":[]}', gym_noauto: '1', londra_x: 'privato', soldi: 'privato' });
    const idb = new IDBFactory();
    await scriviStore(idb, 'kv', { stato: st, meta: { schema: 4, rev: 3 }, segreti: { chiaveTrainer: 'SegretoDiProva2026abcd' }, diagnostica: [{ x: 1 }] });
    await scriviStore(idb, 'snapshot', { bak_0: { slot: 0, stato: st } });
    const s = await raccogliSalvagente('prova', idb, storage);
    expect(s).toMatchObject({ formato: 'ironhorse-salvagente', v: 1, motivo: 'prova' });
    expect(Object.keys(s.localStorage)).toEqual([...CHIAVI_SALVAGENTE]);
    expect(s.localStorage).toMatchObject({ gym_v1: '{"v":3,"sessioni":[]}', gym_noauto: '1', gym_voce: null });
    expect(storage.chiamate.every((c) => c.metodo === 'getItem')).toBe(true);
    expect(storage.chiamate.map((c) => c.chiave)).toEqual([...CHIAVI_SALVAGENTE]);
    expect(s.idb).toEqual({ stato: st, meta: { schema: 4, rev: 3 }, snapshot: [{ slot: 0, stato: st }] });
    const tutto = JSON.stringify(s);
    for (const x of ['londra_x', 'soldi', 'privato', 'SegretoDiProva2026abcd', 'diagnostica']) expect(tutto).not.toContain(x);
  });

  it('database assente: { errore } e il database non viene creato', async () => {
    const idb = new IDBFactory();
    const s = await raccogliSalvagente('prova', idb, null);
    expect(s.idb).toHaveProperty('errore');
    expect(await idb.databases()).toEqual([]);
    expect(Object.values(s.localStorage).every((v) => v === null)).toBe(true);
  });

  it('IndexedDB che non risponde → { errore } dopo il tempo massimo', async () => {
    const muto = { open: () => ({}) } as unknown as IDBFactory;
    const s = await raccogliSalvagente('prova', muto, null, 50);
    expect(s.idb).toEqual({ errore: 'IndexedDB non risponde (50 ms)' });
    expect((await raccogliSalvagente('prova', null, null)).idb).toEqual({ errore: 'IndexedDB non disponibile' });
  });

  it('il file torna dentro con la pipeline d\'import (sceglie lo stato con più sedute chiuse)', async () => {
    const idb = new IDBFactory();
    await scriviStore(idb, 'kv', { stato: st, meta: { schema: 4 } });
    const s = await raccogliSalvagente('prova', idb, creaStorageFinto({ gym_v1: '{"v":3,"sessioni":[]}' }));
    const e = await preparaImport({ tipo: 'file', nome: 'ironhorse-salvagente.json', testo: JSON.stringify(s) }, { cat: catalogo, adesso: ADESSO, decifra: decifraPerImport });
    expect(e.esito).toBe('pronto');
    if (e.esito === 'pronto') {
      expect(e.preparato.tipo).toBe('salvagente');
      expect(e.preparato.stato.sessioni.map((x) => x.id)).toEqual(['2026-11-03-s1']);
    }
  });
});

describe('scaricaSalvagente', () => {
  it('<a download> ironhorse-salvagente-AAAA-MM-GG.json col JSON, revoca dopo 60 s', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-25T10:00:00'), toFake: ['setTimeout', 'Date'] });
    const crea = vi.fn<(b: Blob) => string>(() => 'blob:salvagente');
    const revoca = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crea, revokeObjectURL: revoca }));
    const scaricati: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { scaricati.push(this.download); });
    const s = await raccogliSalvagente('prova', null, creaStorageFinto({ gym_v1: '{}' }));
    scaricaSalvagente(s);
    expect(clic).toHaveBeenCalledTimes(1);
    expect(scaricati).toEqual(['ironhorse-salvagente-2026-11-25.json']);
    expect(JSON.parse(await (crea.mock.calls[0]?.[0] as Blob).text())).toEqual(s);
    expect(document.querySelector('a[download]')).toBeNull();
    vi.advanceTimersByTime(59_999);
    expect(revoca).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoca).toHaveBeenCalledWith('blob:salvagente');
  });
});
