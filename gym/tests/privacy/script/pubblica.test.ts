// scripts/pubblica.ts (bp-5 §6.5, §9.7; C-37): esegui in una cartella temporanea, archivioDa con la lista bianca.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErroreUso, archivioDa, esegui } from '../../../scripts/pubblica.ts';
import { decifra, leggiBusta } from '../../../src/crypto/busta.ts';
import { costruisciBackup } from '../../../src/persistenza/esporta.ts';
import { S, istante, statoV3 } from '../../fabbrica/sintetico.ts';
import { ADESSO } from '../../persistenza/fabbrica.ts';
import { CHIAVE, statoMisto } from '../condivisione/aiuti.ts';

let cartella = '';
const ENV = { IRONHORSE_CHIAVE: CHIAVE };
const silenzio = (): void => undefined;

beforeAll(() => { cartella = mkdtempSync(join(tmpdir(), 'ih-pubblica-')); });
afterAll(() => { rmSync(cartella, { recursive: true, force: true }); });

function file(nome: string, x: unknown): string {
  const p = join(cartella, nome);
  writeFileSync(p, JSON.stringify(x));
  return p;
}

async function codice(p: Promise<unknown>): Promise<number | string> {
  try {
    await p;
  } catch (e) {
    return e instanceof ErroreUso ? e.codice : String(e);
  }
  return 'nessun errore';
}

const v3 = (): object => statoV3([
  { id: 'a', data: '2026-11-03', giorno: 'A', chiusa: true, inizio: istante('2026-11-03'), esercizi: { 'hack-squat': [S(17.5, 6)] }, note: 'nota di prova' },
  { id: 'b', data: '2026-11-05', giorno: 'B', chiusa: true, esercizi: { 'dip-assistiti': [S(-35, 6, false)] } },
  { id: 'c', data: '2026-11-20', giorno: 'A', chiusa: false, esercizi: { 'hack-squat': [S(20, 6)] } },
], { luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.1, lng: 9.2 }] });

describe('archivioDa', () => {
  it('v3 → archivio v2 (forma di storico.json 1.0) con le sole chiuse con serie, luoghi senza coordinate', () => {
    const a = archivioDa(v3(), new Date(ADESSO));
    expect(a).toEqual({
      v: 2, aggiornato: new Date(ADESSO).toISOString(),
      sessioni: [{ id: 'a', data: '2026-11-03', giorno: 'A', chiusa: true, inizio: istante('2026-11-03'), esercizi: { 'hack-squat': [S(17.5, 6)] }, note: 'nota di prova' }],
      luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }],
    });
  });

  it('backup v4 → ArchivioV4; un archivio già pubblicato tiene il suo «aggiornato»', () => {
    const a = archivioDa(costruisciBackup(statoMisto(), 'x', ADESSO, 2));
    expect(a.formato).toBe('ironhorse-archivio');
    expect(a.v).toBe(4);
    expect(a.sessioni).toHaveLength(3);
    const gia = archivioDa({ formato: 'ironhorse-archivio', v: 4, aggiornato: '2026-11-20T19:00:00.000Z', sessioni: a.sessioni, luoghi: [] });
    expect(gia.aggiornato).toBe('2026-11-20T19:00:00.000Z');
    expect(archivioDa({ v: 2, aggiornato: '2026-10-01T10:00:00.000Z', sessioni: a.sessioni, luoghi: [] }).aggiornato).toBe('2026-10-01T10:00:00.000Z');
  });

  it('rifiuta: busta già cifrata, non oggetto, senza sessioni, v futura, nessuna chiusa', () => {
    expect(() => archivioDa({ formato: 'ironhorse-cifrato', v: 1 })).toThrow('già cifrato');
    expect(() => archivioDa([])).toThrow(ErroreUso);
    expect(() => archivioDa({ v: 3 })).toThrow('manca "sessioni"');
    expect(() => archivioDa({ v: 5, sessioni: [] })).toThrow('più nuova');
    expect(() => archivioDa({ v: 3, sessioni: [{ id: 'x', chiusa: false, esercizi: {} }] })).toThrow('Nessuna seduta chiusa');
  });
});

describe('esegui', () => {
  it('senza chiave → codice 2; senza file → codice 1; busta in ingresso → codice 1', async () => {
    const f = file('v3.json', v3());
    expect(await codice(esegui([f, '--prova'], {}, silenzio))).toBe(2);
    expect(await codice(esegui(['--prova'], ENV, silenzio))).toBe(1);
    const b = file('busta.json', { formato: 'ironhorse-cifrato', v: 1 });
    expect(await codice(esegui([b, '--prova'], ENV, silenzio))).toBe(1);
    expect(await codice(esegui([join(cartella, 'non-esiste.json')], ENV, silenzio))).toBe(1);
    expect(await codice(esegui([f, '--sconosciuta'], ENV, silenzio))).toBe(1);
  });

  it('--prova non scrive nulla; --link stampa il link con #k=', async () => {
    const f = file('v3b.json', v3());
    const righe: string[] = [];
    const prima = readdirSync(cartella).sort();
    const b = await esegui([f, '--prova', '--link'], ENV, (m) => { righe.push(m); });
    expect(readdirSync(cartella).sort()).toEqual(prima);
    expect(righe.join('\n')).toContain('Archivio: 1 sedute, 1 palestre');
    expect(righe.join('\n')).toContain('/gym/trainer.html#k=' + CHIAVE);
    expect(b.contenuto).toBe('archivio');
  });

  it('--out scrive una busta valida che si decifra (v4 → ArchivioV4), senza .tmp rimasti', async () => {
    const f = file('backup.json', costruisciBackup(statoMisto(), 'x', ADESSO, 2));
    const out = join(cartella, 'storico.enc.json');
    await esegui([f, '--out', out], ENV, silenzio);
    expect(existsSync(out)).toBe(true);
    expect(readdirSync(cartella).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    const l = leggiBusta(JSON.parse(readFileSync(out, 'utf8')) as unknown);
    if (!l.ok) throw l.errore;
    expect(l.busta.kdf.iterazioni).toBe(600_000);
    const a = JSON.parse(await decifra(l.busta, CHIAVE)) as { formato: string; sessioni: { id: string }[]; luoghi: object[] };
    expect(a.formato).toBe('ironhorse-archivio');
    expect(a.sessioni.map((s) => s.id)).toEqual(['2026-11-03-p1', '2026-11-05-p2', '2026-11-10-p3']);
    expect(JSON.stringify(a.luoghi)).not.toContain('lat');
  });

  it('--nuova-chiave: la stampa una volta e cifra con quella', async () => {
    const f = file('v3c.json', v3());
    const righe: string[] = [];
    const b = await esegui([f, '--prova', '--nuova-chiave'], {}, (m) => { righe.push(m); });
    const k = /Chiave nuova \(mostrata solo ora\): ([A-Za-z0-9]{22})/.exec(righe.join('\n'))?.[1];
    expect(k).toBeDefined();
    expect(JSON.parse(await decifra(b, k ?? ''))).toMatchObject({ v: 2 });
  });
});
