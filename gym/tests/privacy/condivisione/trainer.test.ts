// Vista trainer (bp-5 §6.3, §9.7; INV-008, INV-010, INV-188, INV-192; C-44, D-48): motivi d'errore distinti, mai dati
// locali, nessun IndexedDB né localStorage, URL con ?t=<adesso> e cache no-store.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { caricaVistaTrainer, modoDaUrl, type EsitoTrainer } from '../../../src/condivisione/trainer.ts';
import { creaStorageFinto, type StorageFinto } from '../../fabbrica/storage-finto.ts';
import { S, istante, seduta } from '../../fabbrica/sintetico.ts';
import { ALTRA, CHIAVE, archivioV4, busta, chiuse, fetchFinto, json } from './aiuti.ts';

const BASE = new URL('https://esempio.test/barcellona-40/gym/');
const ADESSO = istante('2026-11-25', '10:00');
let ls: StorageFinto;
let apri: ReturnType<typeof vi.fn>;

beforeEach(() => {
  ls = creaStorageFinto({ gym_v1: '{"v":3,"sessioni":[{"id":"locale"}]}' });
  apri = vi.fn();
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('indexedDB', { open: apri });
});
afterEach(() => {
  // INV-008, INV-192, bp-1 §15: nessuna lettura né scrittura locale, in nessun caso
  expect(apri).not.toHaveBeenCalled();
  expect(ls.chiamate).toEqual([]);
  vi.unstubAllGlobals();
});

const carica = (f: typeof fetch, hash = '#k=' + CHIAVE): Promise<EsitoTrainer> => caricaVistaTrainer({ fetch: f, hash, base: BASE, cat: catalogo, adesso: ADESSO });
const motivo = (e: EsitoTrainer): string => (e.tipo === 'errore' ? e.motivo : 'ok');

describe('modoDaUrl (INV-010)', () => {
  it('?trainer → trainer su Storico; ?trainer=report (anche maiuscolo) → Report; senza → proprietario', () => {
    expect(modoDaUrl({ search: '?trainer', hash: '#k=x' })).toEqual({ modo: 'trainer', vista: 'storico' });
    expect(modoDaUrl({ search: '?trainer=', hash: '' })).toEqual({ modo: 'trainer', vista: 'storico' });
    expect(modoDaUrl({ search: '?trainer=report', hash: '' })).toEqual({ modo: 'trainer', vista: 'report' });
    expect(modoDaUrl({ search: '?trainer=REPORT', hash: '' })).toEqual({ modo: 'trainer', vista: 'report' });
    expect(modoDaUrl({ search: '?x=1&trainer', hash: '' })).toEqual({ modo: 'trainer', vista: 'storico' });
    expect(modoDaUrl({ search: '', hash: '#k=x' })).toEqual({ modo: 'proprietario', vista: 'storico' });
    expect(modoDaUrl({ search: '?trainerx', hash: '' }).modo).toBe('proprietario');
  });
});

describe('caricaVistaTrainer', () => {
  it('senza chiave nel frammento: chiave-mancante e NESSUNA richiesta di rete (anche il vecchio link 1.0)', async () => {
    const f = fetchFinto(json({}));
    for (const hash of ['', '#', '#v=report', '#k=']) {
      const e = await carica(f.f, hash);
      expect(e).toEqual({ tipo: 'errore', motivo: 'chiave-mancante', titolo: 'Manca la chiave',
        testo: 'Apri il link completo che ti ha mandato Alessandro (quello che finisce con #k=…).' });
    }
    expect(f.richieste).toEqual([]);
  });

  it('C-44: storico.enc.json?t=<adesso> con cache no-store, mai ?nc=', async () => {
    const f = fetchFinto(json(await busta(archivioV4())));
    await carica(f.f);
    expect(f.richieste).toHaveLength(1);
    const r = f.richieste[0];
    expect(r?.url).toBe('https://esempio.test/barcellona-40/gym/storico.enc.json?t=' + String(ADESSO));
    expect(r?.url).not.toContain('nc=');
    expect(r?.init).toEqual({ cache: 'no-store' });
  });

  it('successo: stato con le sole sedute dell\'archivio, aggiornato, daCache dall\'intestazione del SW', async () => {
    const b = await busta(archivioV4());
    const e = await carica(fetchFinto(json(b)).f);
    if (e.tipo !== 'ok') throw new Error(JSON.stringify(e));
    expect(e.stato.sessioni.map((s) => s.id)).toEqual(chiuse().map((s) => s.id));
    expect(e.stato.sessioni.some((s) => s.id === 'locale')).toBe(false);
    expect(e.aggiornato).toBe(new Date(istante('2026-11-20', '19:00')).toISOString());
    expect(e.daCache).toBe(false);
    expect(e.msDecifra).toBeGreaterThanOrEqual(0);
    const daCache = await carica(fetchFinto(json(b, { headers: { 'X-IH-Origine': 'cache' } })).f);
    expect(daCache.tipo === 'ok' && daCache.daCache).toBe(true);
  });

  it('un vecchio archivio v2 (forma 1.0) dentro la busta viene migrato', async () => {
    const v2 = {
      v: 2, aggiornato: '2026-11-20T19:00:00.000Z', scheda: { id: 2, giorni: [] },
      sessioni: [{ id: 'v2-1', data: '2026-11-03', giorno: 'A', settimana: 4, chiusa: true, inizio: istante('2026-11-03'), fine: null,
        esercizi: { 'hack-squat': [S(17.5, 6)] } }],
      luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }],
    };
    const e = await carica(fetchFinto(json(await busta(v2))).f);
    if (e.tipo !== 'ok') throw new Error(JSON.stringify(e));
    expect(e.stato.sessioni[0]).toMatchObject({ id: 'v2-1', scheda: 2, chiusa: true });
    expect(e.aggiornato).toBe('2026-11-20T19:00:00.000Z');
  });

  it('motivi distinti: 404, 500, rete, 503 del SW senza copia, JSON rotto, non busta, troppo grande', async () => {
    expect(await carica(fetchFinto(new Response('', { status: 404 })).f)).toEqual({ tipo: 'errore', motivo: 'non-pubblicato',
      titolo: 'Niente di pubblicato', testo: 'Nessuno storico pubblicato per ora.' });
    const e500 = await carica(fetchFinto(new Response('x', { status: 500 })).f);
    expect(e500).toMatchObject({ motivo: 'http', testo: 'Il sito ha risposto 500: riprova tra poco.' });
    expect(await carica(fetchFinto('rete').f)).toMatchObject({ motivo: 'offline',
      testo: 'Sei offline e non ho una copia dello storico: riprova con la rete.' });
    expect(motivo(await carica(fetchFinto(new Response('{"errore":"offline"}', { status: 503 })).f))).toBe('offline');
    expect(motivo(await carica(fetchFinto(new Response('{"altro":1}', { status: 503 })).f))).toBe('http');
    expect(await carica(fetchFinto(new Response('{rotto', { status: 200 })).f)).toMatchObject({ motivo: 'danneggiato',
      testo: 'Lo storico pubblicato è danneggiato: avvisa Alessandro.' });
    expect(motivo(await carica(fetchFinto(json(archivioV4())).f))).toBe('danneggiato');      // in chiaro: non si accetta
    expect(motivo(await carica(fetchFinto(new Response('{}', { headers: { 'content-length': String(11 * 1024 * 1024) } })).f))).toBe('danneggiato');
  });

  it('busta v2 → versione-futura; busta alterata → danneggiato; chiave sbagliata → chiave-errata', async () => {
    const b = await busta(archivioV4());
    expect(await carica(fetchFinto(json({ ...b, v: 2 })).f)).toMatchObject({ motivo: 'versione-futura',
      testo: 'Lo storico usa una versione più nuova dell\'app: ricarica la pagina.' });
    expect(motivo(await carica(fetchFinto(json({ ...b, iv: 'AAAA' })).f))).toBe('danneggiato');
    // iterazioni fuori da [100.000, 5.000.000]: motivo 'danneggiato' ma il testo dei parametri anomali (bp-5 §4.5)
    expect(await carica(fetchFinto(json({ ...b, kdf: { ...b.kdf, iterazioni: 1e9 } })).f)).toMatchObject({ motivo: 'danneggiato',
      testo: 'File cifrato con parametri anomali: non lo apro.' });
    expect(await carica(fetchFinto(json(await busta(archivioV4(), ALTRA))).f)).toMatchObject({ motivo: 'chiave-errata',
      testo: 'Il link non apre lo storico: probabilmente Alessandro ha cambiato chiave. Chiedigli il link nuovo.' });
  });

  it('una busta «backup» sul sito → contenuto-sbagliato', async () => {
    const backup = { formato: 'ironhorse-backup', v: 4, esportatoIl: 'x', app: 'prova', sessioni: chiuse(), luoghi: [], pref: { geo: null },
      note: {}, resoconti: {}, quarantena: [], resoconto: '', scheda: { id: 2, giorni: [] } };
    expect(await carica(fetchFinto(json(await busta(backup, CHIAVE, 'backup'))).f)).toMatchObject({ motivo: 'contenuto-sbagliato',
      testo: 'Sul sito c\'è un file che non è per il trainer: avvisa Alessandro.' });
  });

  it('crypto assente → crypto-assente', async () => {
    const b = await busta(archivioV4());
    vi.stubGlobal('crypto', undefined);
    expect(motivo(await carica(fetchFinto(json(b)).f))).toBe('crypto-assente');
  });

  it('le sedute aperte dell\'archivio restano (la vista le mostra aperte, INV-190) e nessuna seduta nasce', async () => {
    const e = await carica(fetchFinto(json(await busta(archivioV4([seduta({ data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2,
      esercizi: { 'hack-squat': [S(17.5, 6)] } })])))).f);
    expect(e.tipo === 'ok' && e.stato.sessioni.length).toBe(1);
  });
});
