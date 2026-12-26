// scripts/verifica-pubblicato.ts (bp-5 §6.6, §9.7; INV-199): cartelle temporanee e elenchi di file tracciati.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verificaCartella, verificaTracciati } from '../../../scripts/verifica-pubblicato.ts';
import { CHIAVE, archivioV4, busta } from '../condivisione/aiuti.ts';

let radice = '';
let n = 0;
beforeAll(() => { radice = mkdtempSync(join(tmpdir(), 'ih-verifica-')); });
afterAll(() => { rmSync(radice, { recursive: true, force: true }); });

function build(file: Record<string, unknown>): string {
  const dir = join(radice, 'dist-' + String(++n));
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<!doctype html>');
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ name: 'IronHorse', sessioni: 'non conta: è il manifest' }));
  for (const [nome, x] of Object.entries(file)) writeFileSync(join(dir, nome), typeof x === 'string' ? x : JSON.stringify(x));
  return dir;
}

describe('verificaCartella', () => {
  it('caso pulito (con o senza storico.enc.json valido) → []', async () => {
    expect(await verificaCartella(build({}))).toEqual([]);
    expect(await verificaCartella(build({ 'storico.enc.json': await busta(archivioV4()) }))).toEqual([]);
  });

  it('storico.json presente → problema', async () => {
    const p = await verificaCartella(build({ 'storico.json': { v: 2, sessioni: [] } }));
    expect(p.map((x) => x.file)).toEqual(['storico.json']);
  });

  it('storico.enc.json in chiaro, rotto o con contenuto «backup» → problema', async () => {
    expect((await verificaCartella(build({ 'storico.enc.json': archivioV4() }))).length).toBeGreaterThanOrEqual(1);
    expect(await verificaCartella(build({ 'storico.enc.json': '{rotto' }))).toHaveLength(1);
    const backup = await busta({ formato: 'ironhorse-backup' }, CHIAVE, 'backup');
    const p = await verificaCartella(build({ 'storico.enc.json': backup }));
    expect(p).toHaveLength(1);
    expect(p[0]?.motivo).toContain('backup');
  });

  it('qualunque JSON con «sessioni» in radice (anche in sottocartelle) → problema; il manifest no', async () => {
    const dir = build({ 'altro.json': { sessioni: [] } });
    writeFileSync(join(dir, 'assets', 'nascosto.json'), JSON.stringify({ sessioni: [{ id: 'x' }] }));
    const p = await verificaCartella(dir);
    expect(p.map((x) => x.file).sort()).toEqual(['altro.json', 'assets/nascosto.json']);
  });

  it('il file dell\'app Android e versione.json sotto app/ non sono un problema', async () => {
    const dir = build({});
    mkdirSync(join(dir, 'app'));
    writeFileSync(join(dir, 'app', 'ironhorse.apk'), Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0xff]));
    writeFileSync(join(dir, 'app', 'versione.json'), JSON.stringify({ codice: 2, nome: '1.1', url: 'ironhorse.apk', note: '' }));
    expect(await verificaCartella(dir)).toEqual([]);
  });

  it('cartella assente → problema', async () => {
    expect(await verificaCartella(join(radice, 'non-esiste'))).toHaveLength(1);
  });
});

describe('verificaTracciati', () => {
  it('backup, salvagente e storico.json tracciati sotto gym/ o public/gym/ → problemi; il resto no', () => {
    const p = verificaTracciati([
      'gym/palestra-backup-2026-11-20.json', 'gym/public/storico.json', 'public/gym/storico.json',
      'gym/tests/ironhorse-backup-2026-11-25.cifrato.json', 'public/gym/ironhorse-salvagente-2026-11-25.json',
      'gym/public/storico.enc.json', 'gym/src/data/scheda-1.json', 'data/storico.json', 'README.md',
    ]);
    expect(p.map((x) => x.file)).toEqual([
      'gym/palestra-backup-2026-11-20.json', 'gym/public/storico.json', 'public/gym/storico.json',
      'gym/tests/ironhorse-backup-2026-11-25.cifrato.json', 'public/gym/ironhorse-salvagente-2026-11-25.json',
    ]);
    expect(verificaTracciati([])).toEqual([]);
  });
});
