// IndexedDB (bp-1 §8, §18 I1–I10): fake-indexeddb con new IDBFactory() per ogni test.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import {
  ErroreConflitto, ErroreIDB, apriDB, classificaErrore, commit, depositoKv, leggiLegacy, leggiSnapshot, leggiStatoEMeta,
  type OpzioniApertura, type PayloadCommit,
} from '../../src/persistenza/idb.ts';
import type { Meta, Snapshot, Stato } from '../../src/types.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { spiaTransazioni } from './fabbrica.ts';

const opz = (fabbrica: IDBFactory, o: Partial<OpzioniApertura> = {}): OpzioniApertura =>
  ({ fabbrica, timeoutMs: 1000, suVersionchange: () => undefined, suBloccato: () => undefined, ...o });
const st = (kg = 10): Stato => stato([seduta({ data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(kg, 6)] } })]);
const meta = (rev: number): Meta => ({
  schema: 4, rev, creatoIl: 1.7e12, aggiornatoIl: 1.7e12, origine: 'nuovo', noAutoRipristino: false,
  anelli: [null, null, null, null, null], registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [], firmaMirrorAdottato: null,
});
const payload = (revAttesa: number, o: Partial<PayloadCommit> = {}): PayloadCommit =>
  ({ revAttesa, stato: st(), meta: meta(revAttesa + 1), durability: 'default', ...o });
const snap = (stato: Stato): Snapshot => ({ slot: 0, il: 1.7e12, motivo: 'manuale', rev: 1, chiuse: 1, serieFatte: 1, firma: 'f', app: 'prova', stato });

describe('apriDB (bp-1 §8.2)', () => {
  it('I1 crea i tre store; una seconda apertura non li ricrea e trova i dati', async () => {
    const f = new IDBFactory();
    const db = await apriDB(opz(f));
    expect([...db.objectStoreNames].sort()).toEqual(['kv', 'legacy', 'snapshot']);
    expect(db.name).toBe('ironhorse_barcellona40');
    expect(db.version).toBe(1);
    await commit(db, payload(0));
    db.close();
    const db2 = await apriDB(opz(f));
    expect((await leggiStatoEMeta(db2)).stato).toEqual(st());
    db2.close();
  });
  it('apertura che lancia in modo sincrono → non-disponibile', async () => {
    const f = { open: () => { throw new Error('SecurityError'); } } as unknown as IDBFactory;
    await expect(apriDB(opz(f))).rejects.toMatchObject({ tipo: 'non-disponibile' });
  });
  it('I6 versionchange da una connessione con versione più alta → la prima si chiude e chiama suVersionchange', async () => {
    const f = new IDBFactory();
    const suVersionchange = vi.fn();
    const db = await apriDB(opz(f, { suVersionchange }));
    await new Promise<void>((ok, ko) => {
      const r = f.open('ironhorse_barcellona40', 2);
      r.onsuccess = () => { r.result.close(); ok(); };
      r.onerror = () => { ko(r.error ?? new Error('x')); };
    });
    expect(suVersionchange).toHaveBeenCalledTimes(1);
    expect(() => db.transaction('kv', 'readonly')).toThrow();
  });
  it('I7 blocked → suBloccato', async () => {
    const req: Record<string, unknown> = {};
    const f = { open: () => req } as unknown as IDBFactory;
    const suBloccato = vi.fn();
    const p = apriDB(opz(f, { suBloccato, timeoutMs: 30 }));
    (req.onblocked as () => void)();
    expect(suBloccato).toHaveBeenCalledTimes(1);
    await expect(p).rejects.toMatchObject({ tipo: 'timeout' });
  });
  it('I8 timeout: una fabbrica che non risponde → ErroreIDB(timeout) entro il tempo; la connessione tardiva si chiude', async () => {
    const req: Record<string, unknown> = {};
    const f = { open: () => req } as unknown as IDBFactory;
    const t0 = Date.now();
    await expect(apriDB(opz(f, { timeoutMs: 40 }))).rejects.toBeInstanceOf(ErroreIDB);
    expect(Date.now() - t0).toBeLessThan(1000);
    const close = vi.fn();
    req.result = { close };
    (req.onsuccess as () => void)();
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('transazione di versione già finita all\'arrivo di upgradeneeded (WebView 113, pagina ferma un minuto): il gestore non lancia e l\'apertura fallisce', async () => {
    azzeraDiagnostica();
    // l'errore vero letto nel logcat dell'emulatore e ripetuto con Chromium 113
    const finita = new DOMException('Failed to execute \'createObjectStore\' on \'IDBDatabase\': The database is not running a version change transaction.', 'InvalidStateError');
    const abort = vi.fn(() => { throw new DOMException('The transaction has finished.', 'InvalidStateError'); });
    const req: Record<string, unknown> = {
      result: { createObjectStore: () => { throw finita; } }, transaction: { abort },
      error: new DOMException('Version change transaction was aborted in upgradeneeded event handler.', 'AbortError'),
    };
    const p = apriDB(opz({ open: () => req } as unknown as IDBFactory));
    // prima della correzione l'eccezione usciva dal gestore: nel browser «Uncaught», cioè il toast d'errore globale
    expect(() => { (req.onupgradeneeded as (e: { oldVersion: number }) => void)({ oldVersion: 0 }); }).not.toThrow();
    expect(abort).toHaveBeenCalledTimes(1);
    (req.onerror as () => void)();
    await expect(p).rejects.toBeInstanceOf(ErroreIDB);
    expect(leggiDiagnostica().map((v) => v.livello + ' ' + v.dove + ' ' + v.nome)).toContain('avviso idb.struttura InvalidStateError');
    azzeraDiagnostica();
  });
  it('uno store che non si crea a transazione viva: tutto annullato, mai un database di versione 1 a metà', async () => {
    azzeraDiagnostica();
    const vera = new IDBFactory();
    let rompi = true;
    // la fabbrica consegna la richiesta vera; il primo ascoltatore di upgradeneeded fa lanciare la seconda createObjectStore
    const f = {
      open: (nome: string, v?: number) => {
        const r = vera.open(nome, v);
        r.addEventListener('upgradeneeded', () => {
          if (!rompi) return;
          const db = r.result, crea = db.createObjectStore.bind(db);
          let n = 0;
          db.createObjectStore = (...a: Parameters<IDBDatabase['createObjectStore']>) => {
            if (++n === 2) throw new Error('guasto di prova');
            return crea(...a);
          };
        });
        return r;
      },
    } as unknown as IDBFactory;
    await expect(apriDB(opz(f))).rejects.toBeInstanceOf(ErroreIDB);
    expect(leggiDiagnostica().some((v) => v.dove === 'idb.struttura' && v.messaggio === 'guasto di prova')).toBe(true);
    rompi = false;
    const db = await apriDB(opz(f));                 // il database non esiste: si ricrea per intero
    expect([...db.objectStoreNames].sort()).toEqual(['kv', 'legacy', 'snapshot']);
    db.close();
    azzeraDiagnostica();
  });
});

describe('commit (bp-1 §8.3)', () => {
  it('I2 scrive stato e meta insieme; letti identici', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    const p = payload(0);
    await commit(db, p);
    expect(await leggiStatoEMeta(db)).toEqual({ stato: p.stato, meta: p.meta });
    await commit(db, payload(1, { stato: st(12.5) }));
    expect(((await leggiStatoEMeta(db)).meta as Meta).rev).toBe(2);
  });
  it('I3 revAttesa sbagliata → ErroreConflitto, niente scritto', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0));
    const e = await commit(db, payload(0, { stato: st(99) })).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ErroreConflitto);
    expect(classificaErrore(e)).toBe('conflitto');
    expect((await leggiStatoEMeta(db)).stato).toEqual(st());
  });
  it('bp-1 §8.3: si scrive lo stato com\'era alla chiamata di commit(), non quello di un task dopo', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    const p = payload(0);
    const fatto = commit(db, p);
    p.stato.sessioni.push(...st(99).sessioni);                             // lo stato vivo cambia mentre il get di meta è in attesa
    p.meta.rev = 7;
    await fatto;
    expect(await leggiStatoEMeta(db)).toEqual({ stato: st(), meta: meta(1) });
  });
  it('I4 se la put dello snapshot fallisce, nemmeno lo stato cambia', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0));
    const rotto = { ...snap(st()), nonClonabile: () => 1 } as unknown as Snapshot;
    await expect(commit(db, payload(1, { stato: st(50), snapshot: [{ chiave: 'bak_0', valore: rotto }] }))).rejects.toBeInstanceOf(ErroreIDB);
    expect(await leggiStatoEMeta(db)).toMatchObject({ stato: st(), meta: { rev: 1 } });
    expect(await leggiSnapshot(db, 0)).toBeUndefined();
  });
  it('C-07: due snapshot nella stessa transazione; più di due rifiutati', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0, { snapshot: [{ chiave: 'bak_0', valore: snap(st(1)) }, { chiave: 'bak_1', valore: { ...snap(st(2)), slot: 1 } }] }));
    expect(((await leggiSnapshot(db, 0)) as Snapshot).stato).toEqual(st(1));
    expect(((await leggiSnapshot(db, 1)) as Snapshot).stato).toEqual(st(2));
    const tre = Array.from({ length: 3 }, (_, i) => ({ chiave: 'bak_2' as const, valore: { ...snap(st(i)), slot: 2 } }));
    await expect(commit(db, payload(1, { snapshot: tre }))).rejects.toBeInstanceOf(ErroreIDB);
  });
  it('C-07: due snapshot con la stessa chiave → rifiuto, niente scritto (il post non cancella il pre)', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0));
    const doppi = [{ chiave: 'bak_4' as const, valore: { ...snap(st(1)), slot: 4 } }, { chiave: 'bak_4' as const, valore: { ...snap(st(2)), slot: 4 } }];
    await expect(commit(db, payload(1, { stato: st(50), snapshot: doppi }))).rejects.toMatchObject({ tipo: 'altro' });
    expect(await leggiStatoEMeta(db)).toMatchObject({ stato: st(), meta: { rev: 1 } });
    expect(await leggiSnapshot(db, 4)).toBeUndefined();
  });
  it('I5 legacy write-once: una seconda scrittura con testo diverso non sovrascrive e non annulla la transazione', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0, { legacy: [{ chiave: 'gym_v1', testo: 'primo', letteIl: 1 }] }));
    await commit(db, payload(1, { stato: st(20), legacy: [{ chiave: 'gym_v1', testo: 'secondo', letteIl: 2 }, { chiave: 'gym_v1_bak', testo: null, letteIl: 2 }] }));
    expect(await leggiLegacy(db, 'gym_v1')).toEqual({ chiave: 'gym_v1', testo: 'primo', letteIl: 1 });
    expect(await leggiLegacy(db, 'gym_v1_bak')).toEqual({ chiave: 'gym_v1_bak', testo: null, letteIl: 2 });
    expect((await leggiStatoEMeta(db)).stato).toEqual(st(20));
  });
  it('I10 durability passata a transaction', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    const log = spiaTransazioni();
    await commit(db, payload(0, { durability: 'strict' }));
    await commit(db, payload(1));
    const scritture = log.filter((l) => l.modo === 'readwrite');
    expect(scritture.map((l) => l.durability)).toEqual(['strict', 'default']);
    expect(scritture[0]?.stores).toEqual(['kv']);
  });
  it('transazione che non si apre (quota) → ErroreIDB quota', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    vi.spyOn(db, 'transaction').mockImplementation(() => { throw new DOMException('pieno', 'QuotaExceededError'); });
    await expect(commit(db, payload(0))).rejects.toMatchObject({ tipo: 'quota' });
  });
});

describe('I9 classificaErrore', () => {
  it('quota, connessione persa (Safari), conflitto, altro', () => {
    expect(classificaErrore(new DOMException('x', 'QuotaExceededError'))).toBe('quota');
    expect(classificaErrore(new DOMException('The database connection is closing.', 'InvalidStateError'))).toBe('connessione-persa');
    expect(classificaErrore(new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'))).toBe('connessione-persa');
    expect(classificaErrore(new DOMException('An internal error was encountered in the Indexed Database server', 'UnknownError'))).toBe('connessione-persa');
    expect(classificaErrore(new DOMException('boh', 'UnknownError'))).toBe('altro');
    expect(classificaErrore(new ErroreConflitto())).toBe('conflitto');
    expect(classificaErrore(new ErroreIDB('timeout', 'x'))).toBe('timeout');
    expect(classificaErrore('stringa')).toBe('altro');
  });
});

describe('depositoKv (bp-1 §8.1): solo diagnostica e segreti', () => {
  it('legge e scrive le due chiavi, mai stato o meta', async () => {
    const db = await apriDB(opz(new IDBFactory()));
    await commit(db, payload(0));
    const kv = depositoKv(db);
    await kv.scrivi('segreti', { chiaveTrainer: 'x' });
    expect(await kv.leggi('segreti')).toEqual({ chiaveTrainer: 'x' });
    expect(await kv.leggi('diagnostica')).toBeUndefined();
    await expect(kv.scrivi('stato' as never, {})).rejects.toThrow('chiave non ammessa');
    await expect(kv.leggi('meta' as never)).rejects.toThrow('chiave non ammessa');
    expect((await leggiStatoEMeta(db)).stato).toEqual(st());
  });
});
