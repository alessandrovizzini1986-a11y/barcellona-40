// Segreti sul telefono (bp-5 §5, §9.7): fake-indexeddb, solo memoria senza deposito, mai nello stato, negli snapshot,
// nel mirror né nel backup.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { creaDepositoSegreti } from '../../../src/crypto/segreti.ts';
import { costruisciBackup } from '../../../src/persistenza/esporta.ts';
import type { DepositoKv } from '../../../src/types.ts';
import { S, seduta } from '../../fabbrica/sintetico.ts';
import { ADESSO, ambiente, apri, leggiStore, quiete } from '../../persistenza/fabbrica.ts';

const CHIAVE = 'SegretoDiProva2026abcd';
const PASS = 'PassphraseDiProvaXyz12';

describe('creaDepositoSegreti', () => {
  it('senza deposito: persistente false, resta in memoria per la sessione', async () => {
    const d = creaDepositoSegreti(null);
    expect(d.persistente).toBe(false);
    expect(await d.leggi()).toEqual({ chiaveTrainer: null, chiaveTrainerIl: null, passBackup: null, passBackupIl: null, passBackupSalvata: false,
      permessoOnline: null, improntaOnline: null, inviatoIl: null });
    await d.scrivi({ chiaveTrainer: CHIAVE, chiaveTrainerIl: 1 });
    expect((await d.leggi()).chiaveTrainer).toBe(CHIAVE);
    expect(d.noti()).toEqual([CHIAVE]);
  });

  it('con un deposito finto: legge, unisce, scrive il record intero; i campi sbagliati valgono assenti', async () => {
    const scritti: unknown[] = [];
    const kv: DepositoKv = {
      leggi: () => Promise.resolve({ chiaveTrainer: CHIAVE, passBackup: 42, passBackupSalvata: 'sì' }),
      scrivi: (_k, v) => { scritti.push(v); return Promise.resolve(); },
    };
    const d = creaDepositoSegreti(kv);
    expect(d.persistente).toBe(true);
    expect(await d.leggi()).toMatchObject({ chiaveTrainer: CHIAVE, passBackup: null, passBackupSalvata: false });
    await d.scrivi({ passBackup: PASS, passBackupSalvata: true });
    expect(scritti.at(-1)).toMatchObject({ chiaveTrainer: CHIAVE, passBackup: PASS, passBackupSalvata: true });
    expect(d.noti().sort()).toEqual([CHIAVE, PASS].sort());
  });

  it('una scrittura che fallisce rifiuta ma il segreto resta in memoria', async () => {
    const kv: DepositoKv = { leggi: () => Promise.resolve(undefined), scrivi: () => Promise.reject(new Error('quota')) };
    const d = creaDepositoSegreti(kv);
    await expect(d.scrivi({ chiaveTrainer: CHIAVE })).rejects.toThrow('quota');
    expect((await d.leggi()).chiaveTrainer).toBe(CHIAVE);
  });

  it('IDB vero (fake-indexeddb): kv:segreti si scrive e si rilegge; non finisce in stato, snapshot, mirror, backup', async () => {
    const idb = new IDBFactory();
    const a = ambiente({ idb });
    const { archivio } = await apri(a);
    expect(archivio.kv).not.toBeNull();
    const d = creaDepositoSegreti(archivio.kv);
    await d.scrivi({ chiaveTrainer: CHIAVE, chiaveTrainerIl: ADESSO, passBackup: PASS });
    await archivio.modifica('chiusura', (st) => {
      st.sessioni.push(seduta({ data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6)] } }));
    });
    await quiete(archivio);
    const kvStore = await leggiStore(idb, 'kv');
    expect(kvStore.segreti).toMatchObject({ chiaveTrainer: CHIAVE, passBackup: PASS });
    const fuoriSegreti = JSON.stringify({ stato: kvStore.stato, meta: kvStore.meta, snapshot: await leggiStore(idb, 'snapshot') });
    expect(fuoriSegreti).not.toContain(CHIAVE);
    expect(fuoriSegreti).not.toContain(PASS);
    expect(JSON.stringify(a.storage.dati())).not.toContain(CHIAVE);
    expect(JSON.stringify(costruisciBackup(archivio.stato, 'prova', ADESSO, 2))).not.toContain(PASS);
    // un deposito nuovo sullo stesso database rilegge i segreti
    const di = creaDepositoSegreti(archivio.kv);
    expect((await di.leggi()).passBackup).toBe(PASS);
  });
});
