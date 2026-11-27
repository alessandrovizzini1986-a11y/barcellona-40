// Backup personali (bp-5 §7, §9.7; INV-196): cifrato → busta «backup» che decifra nel BackupV4 di costruisciBackup;
// in chiaro → avviso con le coordinate solo se ci sono; i segreti mai nel file; anello delle passphrase.
import { describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { decifra, ErroreCifratura } from '../../../src/crypto/busta.ts';
import { creaDepositoSegreti } from '../../../src/crypto/segreti.ts';
import { backupInChiaro, decifraPerImport, preparaBackup, risolviPassphrase, testoAvvisoChiaro } from '../../../src/condivisione/backup.ts';
import { costruisciBackup } from '../../../src/persistenza/esporta.ts';
import { preparaImport } from '../../../src/persistenza/importa.ts';
import type { EsitoPrepara } from '../../../src/types.ts';
import { stato } from '../../fabbrica/sintetico.ts';
import { ADESSO } from '../../persistenza/fabbrica.ts';
import { ALTRA, CHIAVE, IT, busta, statoMisto } from './aiuti.ts';

const D = { app: 'prova-1', adesso: ADESSO, schedaAttivaId: 2 };
const PASS = 'PassphraseBackupProva1';

describe('preparaBackup', () => {
  it('cifrato: busta «backup», nome .cifrato.json, decifra nel BackupV4 identico a costruisciBackup', async () => {
    const st = statoMisto();
    const r = await preparaBackup(st, 'cifrato', { ...D, passphrase: PASS, iterazioni: IT });
    expect(r.nome).toBe('ironhorse-backup-2026-11-25.cifrato.json');
    expect(r.avvisoChiaro).toBeNull();
    const b = JSON.parse(await r.blob.text()) as Parameters<typeof decifra>[0];
    expect(b.contenuto).toBe('backup');
    expect(JSON.parse(await decifra(b, PASS))).toEqual(JSON.parse(JSON.stringify(costruisciBackup(st, 'prova-1', ADESSO, 2))));
  });

  it('cifrato senza passphrase → passphrase-vuota', async () => {
    await expect(preparaBackup(stato([]), 'cifrato', D)).rejects.toBeInstanceOf(ErroreCifratura);
  });

  it('in chiaro: tutto lo stato (coordinate comprese), JSON indentato di 1 spazio come la 1.0, avviso', async () => {
    const st = statoMisto();
    const r = await preparaBackup(st, 'chiaro', D);
    expect(r.nome).toBe('ironhorse-backup-2026-11-25.json');
    const t = await r.blob.text();
    expect(t).toBe(JSON.stringify(costruisciBackup(st, 'prova-1', ADESSO, 2), null, 1));
    expect(r.avvisoChiaro).toBe(testoAvvisoChiaro(st));
    expect(backupInChiaro(st, D).nome).toBe(r.nome);
  });

  it('testoAvvisoChiaro: coordinate solo se qualche palestra ha lat/lng', () => {
    const conUna = statoMisto();
    expect(testoAvvisoChiaro(conUna)).toBe('Il file non è protetto: chi lo apre legge sedute, note e nomi delle palestre'
      + ' e le coordinate GPS di 1 palestra. Tienilo per te, non mandarlo in chat.');
    expect(testoAvvisoChiaro(stato([], { luoghi: [{ id: 'a', nome: 'A' }] }))).toBe(
      'Il file non è protetto: chi lo apre legge sedute, note e nomi delle palestre. Tienilo per te, non mandarlo in chat.');
    expect(testoAvvisoChiaro(stato([], { luoghi: [{ id: 'a', nome: 'A', lat: 1, lng: 2 }, { id: 'b', nome: 'B', lat: 3, lng: 4 }] })))
      .toContain(' e le coordinate GPS di 2 palestre.');
  });

  it('i segreti non stanno mai nel file (né in chiaro né cifrato)', async () => {
    const segreti = creaDepositoSegreti(null);
    await segreti.scrivi({ chiaveTrainer: CHIAVE, passBackup: PASS });
    const st = statoMisto();
    const chiaro = await (await preparaBackup(st, 'chiaro', D)).blob.text();
    const cifrato = await decifra(JSON.parse(await (await preparaBackup(st, 'cifrato', { ...D, passphrase: PASS, iterazioni: IT })).blob.text()) as Parameters<typeof decifra>[0], PASS);
    for (const t of [chiaro, cifrato]) for (const x of segreti.noti()) expect(t).not.toContain(x);
  });
});

describe('decifraPerImport con la pipeline di import', () => {
  it('un backup cifrato con la passphrase giusta torna pronto; un oggetto non busta lancia con codice', async () => {
    const st = statoMisto();
    const r = await preparaBackup(st, 'cifrato', { ...D, passphrase: PASS, iterazioni: IT });
    const e = await preparaImport({ tipo: 'file', nome: r.nome, testo: await r.blob.text() }, { cat: catalogo, adesso: ADESSO, passphrase: PASS, decifra: decifraPerImport });
    expect(e.esito).toBe('pronto');
    if (e.esito === 'pronto') expect(e.preparato.stato.sessioni.map((s) => s.id)).toEqual(st.sessioni.map((s) => s.id));
    await expect(decifraPerImport({ formato: 'x' }, PASS)).rejects.toMatchObject({ codice: 'busta-non-valida' });
  });
});

describe('risolviPassphrase (bp-5 §7.2)', () => {
  async function serve(contenuto: 'backup' | 'archivio', pass: string): Promise<Extract<EsitoPrepara, { esito: 'serve-passphrase' }>> {
    const b = await busta(contenuto === 'backup' ? costruisciBackup(statoMisto(), 'x', ADESSO, 2)
      : { formato: 'ironhorse-archivio', v: 4, aggiornato: 'x', sessioni: [], luoghi: [] }, pass, contenuto);
    const e = await preparaImport({ tipo: 'file', nome: 'f.json', testo: JSON.stringify(b) }, { cat: catalogo, adesso: ADESSO, decifra: decifraPerImport });
    if (e.esito !== 'serve-passphrase') throw new Error('attesa serve-passphrase');
    return e;
  }

  it('backup: prova prima passBackup senza chiedere nulla', async () => {
    const segreti = creaDepositoSegreti(null);
    await segreti.scrivi({ chiaveTrainer: CHIAVE, passBackup: PASS });
    const chiedi = vi.fn(() => Promise.resolve(null));
    const e = await serve('backup', PASS);
    const spia = vi.spyOn(e, 'ritenta');
    const r = await risolviPassphrase(e, { segreti, chiedi });
    expect(r.esito).toBe('pronto');
    expect(chiedi).not.toHaveBeenCalled();
    expect(spia.mock.calls.map((c) => c[0])).toEqual([PASS]);
  });

  it('archivio: prima chiaveTrainer, poi passBackup; massimo 2 automatici, poi chiedi con errata dopo un tentativo', async () => {
    const segreti = creaDepositoSegreti(null);
    await segreti.scrivi({ chiaveTrainer: ALTRA, passBackup: 'SbagliataAncheQuesta12' });
    const risposte = ['nuova-sbagliata-1234', CHIAVE];
    const chiedi = vi.fn<(t: number, errata: boolean) => Promise<string | null>>(() => Promise.resolve(risposte.shift() ?? null));
    const e = await serve('archivio', CHIAVE);
    const r = await risolviPassphrase(e, { segreti, chiedi });
    expect(r.esito).toBe('pronto');
    expect(chiedi.mock.calls).toEqual([[1, false], [2, true]]);
  });

  it('nessun segreto noto: chiede subito; annullare → annullato', async () => {
    const chiedi = vi.fn(() => Promise.resolve(null));
    const r = await risolviPassphrase(await serve('backup', PASS), { segreti: creaDepositoSegreti(null), chiedi });
    expect(r).toEqual({ esito: 'annullato' });
    expect(chiedi).toHaveBeenCalledTimes(1);
  });

  it('segreti uguali contano una volta sola', async () => {
    const segreti = creaDepositoSegreti(null);
    await segreti.scrivi({ chiaveTrainer: ALTRA, passBackup: ALTRA });
    const e = await serve('backup', PASS);
    const chiedi = vi.fn(() => Promise.resolve(null));
    await risolviPassphrase(e, { segreti, chiedi });
    expect(chiedi).toHaveBeenCalledTimes(1);
  });
});
