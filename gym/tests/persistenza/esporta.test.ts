// Export (bp-1 §14.1–14.2, §18 E1–E3) e lista bianca di ciò che si pubblica (C-26, C-37, N-14). INV-001, INV-007.
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { costruisciArchivioPubblico, costruisciBackup, nomeFileBackup } from '../../src/persistenza/esporta.ts';
import { preparaImport } from '../../src/persistenza/importa.ts';
import { CAMPI_PUBBLICI, proiettaGrezza, proiettaLuoghi, proiettaSeduta, pubblicabile } from '../../src/persistenza/proiezione.ts';
import type { ArchivioV4, Sessione, Stato } from '../../src/types.ts';
import { S, istante, mulberry32, seduta, stato, storiaCasuale } from '../fabbrica/sintetico.ts';
import { SCHEDE } from '../../src/catalogo/catalogo.ts';
import { ADESSO, LUOGHI, statoV3Tipico } from './fabbrica.ts';

async function tipico(): Promise<Stato> {
  const e = await preparaImport({ tipo: 'file', nome: 'b.json', testo: JSON.stringify(statoV3Tipico()) }, { cat: catalogo, adesso: ADESSO, decifra: () => Promise.reject(new Error('no')) });
  if (e.esito !== 'pronto') throw new Error(e.esito);
  return { ...e.preparato.stato, resoconti: { '1': 'resoconto uno', '2': 'resoconto due' } };
}

/** Import della 1.0 (r.1820–1828), copiato come riferimento: richiede scheda e sessioni. */
function importaV1(testo: string): Record<string, unknown> {
  const g = JSON.parse(testo) as { scheda?: unknown; sessioni?: unknown; luoghi?: unknown; pref?: unknown };
  if (!g.scheda || !Array.isArray(g.sessioni)) throw new Error('File non valido: serve un backup di questa app');
  if (!Array.isArray(g.luoghi)) g.luoghi = [];
  if (!g.pref) g.pref = { geo: null };
  return g;
}

describe('backup personale v4', () => {
  it('E1 BackupV4 reimportato → stesso stato (giro completo, campi sconosciuti compresi: INV-001)', async () => {
    const s = await tipico();
    const conExtra = { ...s, extraRadice: { a: 1 } } as Stato;
    const b = costruisciBackup(conExtra, '2.0.0', ADESSO, 2);
    expect(b).toMatchObject({ formato: 'ironhorse-backup', v: 4, esportatoIl: new Date(ADESSO).toISOString(), app: '2.0.0', resoconto: 'resoconto uno', scheda: { id: 2, giorni: [] } });
    expect(Object.keys(b).slice(0, 4)).toEqual(['formato', 'v', 'esportatoIl', 'app']);
    const e = await preparaImport({ tipo: 'file', nome: nomeFileBackup(ADESSO, false), testo: JSON.stringify(b) }, { cat: catalogo, adesso: ADESSO, decifra: () => Promise.reject(new Error('no')) });
    if (e.esito !== 'pronto') throw new Error(e.esito);
    expect(e.preparato.tipo).toBe('backup-v4');
    expect(e.preparato.stato).toEqual(conExtra);
  });
  it('E2 la 1.0 accetta il BackupV4 (rollback): ha scheda e sessioni', async () => {
    const g = importaV1(JSON.stringify(costruisciBackup(await tipico(), 'x', ADESSO, 2)));
    expect((g.sessioni as unknown[]).length).toBe(21);
    expect(g.resoconto).toBe('resoconto uno');
  });
  it('il backup contiene quarantena e legacy, niente di calcolato', async () => {
    const s: Stato = { ...(await tipico()), quarantena: [{ tipo: 'luogo', motivi: ['x'], grezzo: {}, sorgente: 's' }], legacy: { schedaV1: 1 } };
    const b = costruisciBackup(s, 'x', ADESSO, 2) as unknown as Record<string, unknown>;
    expect(b.quarantena).toEqual(s.quarantena);
    expect(b.legacy).toEqual({ schedaV1: 1 });
    const testo = JSON.stringify(b);
    for (const k of ['"target"', '"repMin"', '"repMax"']) expect(testo).not.toContain(k);
  });
  it('nomeFileBackup con la data locale', () => {
    expect(nomeFileBackup(istante('2026-11-25', '23:30'), false)).toBe('ironhorse-backup-2026-11-25.json');
    expect(nomeFileBackup(istante('2026-11-25', '00:10'), true)).toBe('ironhorse-backup-2026-11-25.cifrato.json');
  });
});

describe('archivio pubblicato (bp-1 §14.2, D-49)', () => {
  it('E3 solo chiuse con serie, luoghi senza coordinate, niente bozze, quarantena, pref, resoconti', async () => {
    const s = await tipico();
    const a = costruisciArchivioPubblico({ ...s, quarantena: [{ tipo: 'sessione', motivi: [], grezzo: { segreto: 1 }, sorgente: 'x' }] }, ADESSO) as ArchivioV4;
    expect(a).toMatchObject({ formato: 'ironhorse-archivio', v: 4, aggiornato: new Date(ADESSO).toISOString() });
    expect(a.sessioni).toHaveLength(20);
    expect(a.sessioni.every((x) => x.chiusa)).toBe(true);
    expect(a.luoghi).toEqual(LUOGHI.map((l) => ({ id: l.id, nome: l.nome })));
    expect(Object.keys(a).sort()).toEqual(['aggiornato', 'formato', 'luoghi', 'sessioni', 'v']);
    const testo = JSON.stringify(a);
    for (const vietato of ['"lat"', '"lng"', 'segreto', 'resoconto uno', '"pref"', '"quarantena"']) expect(testo).not.toContain(vietato);
  });
  it('niente da pubblicare → { vuoto: true }', () => {
    expect(costruisciArchivioPubblico(stato([{ ...seduta({ data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, esercizi: { x: [S(1, 1)] } }), chiusa: false }]), ADESSO)).toEqual({ vuoto: true });
  });
  it('canarino (C-26): scartati, rampa, ancora, chiusaIl, warmOpen e un campo sconosciuto non escono', () => {
    const s = {
      ...seduta({ id: 'canarino', data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6)] } }),
      scartati: { x: 'CANARINO-1' }, rampa: { 'hack-squat': [{ kg: 10, rip: 5, fatta: true }] }, ancora: 1.76e12 + 7, chiusaIl: 1.76e12 + 9,
      warmOpen: true, campoIgnoto: 'CANARINO-2',
    } as Sessione;
    const a = costruisciArchivioPubblico(stato([s]), ADESSO) as ArchivioV4;
    const testo = JSON.stringify(a);
    for (const c of ['CANARINO', 'scartati', 'rampa', 'ancora', 'chiusaIl', 'warmOpen', 'campoIgnoto', '1760000000007']) expect(testo).not.toContain(c);
    expect(Object.keys(a.sessioni[0]!)).toEqual(['id', 'data', 'giorno', 'scheda', 'settimana', 'chiusa', 'inizio', 'fine', 'esercizi']);
  });
});

describe('proiezione.ts (C-26, C-37)', () => {
  it('CAMPI_PUBBLICI: i campi della 1.0 più scheda, settimana e saltati (11/12: Stefano vede gli esercizi saltati), nell\'ordine di types.ts', () => {
    expect(CAMPI_PUBBLICI).toEqual(['id', 'data', 'giorno', 'scheda', 'settimana', 'chiusa', 'inizio', 'fine', 'esercizi', 'rt', 'warm',
      'luogoId', 'luogoNome', 'pt', 'ptEx', 'saltati', 'rir', 'note', 'ricostruita']);
  });
  it('pubblicabile: chiusa === true e almeno una serie fatta === true; accetta v2, v3 e v4', () => {
    expect(pubblicabile({ chiusa: true, esercizi: { x: [{ fatta: true }] } })).toBe(true);
    expect(pubblicabile({ chiusa: true, esercizi: { x: [{ fatta: false }] } })).toBe(false);
    expect(pubblicabile({ chiusa: 1, esercizi: { x: [{ fatta: true }] } })).toBe(false);
    expect(pubblicabile({ chiusa: false, esercizi: { x: [{ fatta: true }] } })).toBe(false);
    expect(pubblicabile({ chiusa: true, esercizi: 'no' })).toBe(false);
    expect(pubblicabile({ chiusa: true, esercizi: { x: 'no', y: [null, { fatta: true }] } })).toBe(true);
  });
  it('proiettaSeduta e proiettaGrezza danno lo stesso risultato sulle sedute v4 (200 storie casuali)', () => {
    const r = mulberry32(9);
    for (let i = 0; i < 200; i++) {
      for (const s of storiaCasuale(i + 1, 3, SCHEDE)) {
        const x = s as Sessione & Record<string, unknown>;
        if (r() < 0.3) x.ancora = 1.76e12;
        if (r() < 0.3) x.scartati = { note: 1 };
        if (r() < 0.3) x.luogoId = 'l1';
        if (r() < 0.2) x.note = 'nota di prova';
        expect(proiettaGrezza(x)).toEqual(proiettaSeduta(x));
      }
    }
  });
  it('proiettaGrezza su sedute v2/v3 senza scheda: restano senza scheda, campi in più fuori', () => {
    expect(proiettaGrezza({ id: 'a', data: '2026-09-01', chiusa: true, esercizi: {}, settimana: 1, segreto: 'x' })).toEqual({ id: 'a', data: '2026-09-01', settimana: 1, chiusa: true, esercizi: {} });
  });
  it('proiettaLuoghi: solo id e nome testuali, niente coordinate (r.1802)', () => {
    expect(proiettaLuoghi([{ id: 'l1', nome: 'P', lat: 1, lng: 2 } as never, { id: 3, nome: 'x' }, { id: 'l2', nome: null }])).toEqual([{ id: 'l1', nome: 'P' }]);
  });
  it('costruisciArchivioPubblico = filter(pubblicabile).map(proiettaSeduta)', async () => {
    const s = await tipico();
    expect((costruisciArchivioPubblico(s, ADESSO) as ArchivioV4).sessioni).toEqual(s.sessioni.filter(pubblicabile).map(proiettaSeduta));
  });
});
