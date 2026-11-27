// Ripristino dal sito (bp-5 §6.4, §9.7; INV-204, INV-205, INV-206; C-07, C-44): con un archivio vero su fake-indexeddb.
import { describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { creaDepositoSegreti } from '../../../src/crypto/segreti.ts';
import { ripristinaDalSito, TESTO_SALVA_FALLITO, type EsitoRipristino } from '../../../src/condivisione/ripristino.ts';
import type { Archivio, DepositoSegreti, DescrizionePiano } from '../../../src/types.ts';
import { ADESSO, ambiente, apri, guastaCommit, leggiStore, quiete } from '../../persistenza/fabbrica.ts';
import { ALTRA, CHIAVE, archivioV4, busta, chiuse, fetchFinto, json, type FetchFinto } from './aiuti.ts';

const BASE = new URL('https://esempio.test/barcellona-40/gym/');

interface Prova {
  archivio: Archivio; segreti: DepositoSegreti; f: FetchFinto;
  chiedi: ReturnType<typeof vi.fn<(p: 'mancante' | 'errata') => Promise<string | null>>>;
  conferma: ReturnType<typeof vi.fn<(d: DescrizionePiano) => Promise<boolean>>>;
  idb: IDBFactory;
  vai: (modo: 'manuale' | 'automatico', online?: boolean) => Promise<EsitoRipristino>;
}

async function prova(o: { risposta?: Response | 'rete'; salvata?: string | null; risposte?: (string | null)[] } = {}): Promise<Prova> {
  const a = ambiente();
  const { archivio } = await apri(a);
  const segreti = creaDepositoSegreti(archivio.kv);
  if (o.salvata) await segreti.scrivi({ chiaveTrainer: o.salvata, chiaveTrainerIl: 1 });
  const f = fetchFinto(o.risposta ?? json(await busta(archivioV4())));
  const coda = [...(o.risposte ?? [])];
  const chiedi = vi.fn<(p: 'mancante' | 'errata') => Promise<string | null>>(() => Promise.resolve(coda.shift() ?? null));
  const conferma = vi.fn<(d: DescrizionePiano) => Promise<boolean>>(() => Promise.resolve(true));
  const vai = (modo: 'manuale' | 'automatico', online = true): Promise<EsitoRipristino> => ripristinaDalSito(modo, {
    fetch: f.f, base: BASE, segreti, archivio, cat: catalogo, conferma, chiediChiave: chiedi, online: () => online, adesso: () => ADESSO,
  });
  return { archivio, segreti, f, chiedi, conferma, idb: a.idb, vai };
}

describe('ripristinaDalSito automatico (al boot)', () => {
  it('senza chiave salvata: nessuna richiesta di rete', async () => {
    const p = await prova();
    expect(await p.vai('automatico')).toEqual({ tipo: 'annullato' });
    expect(p.f.richieste).toEqual([]);
    expect(p.chiedi).not.toHaveBeenCalled();
  });

  it('offline: nessuna richiesta', async () => {
    const p = await prova({ salvata: CHIAVE });
    expect(await p.vai('automatico', false)).toEqual({ tipo: 'annullato' });
    expect(p.f.richieste).toEqual([]);
  });

  it('chiave salvata sbagliata: in silenzio, nessuna domanda, nulla cambia', async () => {
    const p = await prova({ salvata: ALTRA });
    const e = await p.vai('automatico');
    expect(e).toMatchObject({ tipo: 'errore', motivo: 'chiave-errata' });
    expect(p.chiedi).not.toHaveBeenCalled();
    expect(p.archivio.stato.sessioni).toEqual([]);
  });

  it('chiave salvata giusta: unisce le sedute pubblicate senza conferma (telefono vuoto)', async () => {
    const p = await prova({ salvata: CHIAVE });
    expect(await p.vai('automatico')).toEqual({ tipo: 'fatto', aggiunte: 3 });
    expect(p.conferma).not.toHaveBeenCalled();
    expect(p.archivio.stato.sessioni.map((s) => s.id)).toEqual(chiuse().map((s) => s.id));
  });
});

describe('ripristinaDalSito manuale', () => {
  it('chiede la chiave (mancante), poi di nuovo (errata), finché funziona; la salva nei segreti; URL con ?t=', async () => {
    const p = await prova({ risposte: [ALTRA, CHIAVE] });
    const e = await p.vai('manuale');
    expect(e).toEqual({ tipo: 'fatto', aggiunte: 3 });
    expect(p.chiedi.mock.calls.map((c) => c[0])).toEqual(['mancante', 'errata']);
    expect((await p.segreti.leggi()).chiaveTrainer).toBe(CHIAVE);
    expect(p.f.richieste[0]?.url).toBe(BASE.href + 'storico.enc.json?t=' + String(ADESSO));
    expect(p.f.richieste[0]?.init).toEqual({ cache: 'no-store' });
    await quiete(p.archivio);
    expect(((await leggiStore(p.idb, 'kv')).stato as { sessioni: unknown[] }).sessioni).toHaveLength(3);
  });

  it('annullo della domanda → annullato, nulla cambia', async () => {
    const p = await prova({ risposte: [null] });
    expect(await p.vai('manuale')).toEqual({ tipo: 'annullato' });
    expect(p.archivio.stato.sessioni).toEqual([]);
    const q = await prova({ salvata: ALTRA, risposte: [null] });
    expect(await q.vai('manuale')).toEqual({ tipo: 'annullato' });
    expect(q.chiedi.mock.calls.map((c) => c[0])).toEqual(['errata']);
  });

  it('una chiave diversa da quella salvata che funziona → salvata al suo posto', async () => {
    const p = await prova({ salvata: ALTRA, risposte: [CHIAVE] });
    expect((await p.vai('manuale')).tipo).toBe('fatto');
    expect((await p.segreti.leggi()).chiaveTrainer).toBe(CHIAVE);
  });

  it('seconda volta: niente di nuovo (INV-204)', async () => {
    const p = await prova({ salvata: CHIAVE });
    expect((await p.vai('manuale')).tipo).toBe('fatto');
    expect(await p.vai('manuale')).toEqual({ tipo: 'niente-di-nuovo' });
  });

  it('404, offline, rete: testi distinti per il proprietario', async () => {
    expect(await (await prova({ salvata: CHIAVE, risposta: new Response('', { status: 404 }) })).vai('manuale'))
      .toEqual({ tipo: 'errore', motivo: 'non-pubblicato', testo: 'Nessuno storico pubblicato per ora.' });
    expect(await (await prova({ salvata: CHIAVE })).vai('manuale', false))
      .toEqual({ tipo: 'errore', motivo: 'offline', testo: 'Non riesco a leggere lo storico dal sito: sei online?' });
    expect(await (await prova({ salvata: CHIAVE, risposta: 'rete' })).vai('manuale')).toMatchObject({ motivo: 'offline' });
  });

  it('iterazioni fuori limite: motivo danneggiato con il testo dei parametri anomali (bp-5 §4.5)', async () => {
    const b = await busta(archivioV4());
    const p = await prova({ salvata: CHIAVE, risposta: json({ ...b, kdf: { ...b.kdf, iterazioni: 1e9 } }) });
    expect(await p.vai('manuale')).toEqual({ tipo: 'errore', motivo: 'danneggiato', testo: 'File cifrato con parametri anomali: non lo apro.' });
    expect(p.archivio.stato.sessioni).toEqual([]);
  });

  it('chiave salvata sbagliata e domanda annullata → annullato (nessun blocco dopo N tentativi)', async () => {
    const p = await prova({ salvata: ALTRA });
    expect(await p.vai('manuale')).toEqual({ tipo: 'annullato' });
  });

  it('C-07: se il commit IDB fallisce → salva.fallito e nulla è cambiato (né memoria né disco)', async () => {
    const p = await prova({ salvata: CHIAVE });
    guastaCommit('QuotaExceededError');
    const e = await p.vai('manuale');
    expect(e).toEqual({ tipo: 'errore', motivo: 'http', testo: TESTO_SALVA_FALLITO });
    expect(TESTO_SALVA_FALLITO).toBe('Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.');
    expect(p.archivio.stato.sessioni).toEqual([]);
  });

  it('dopo un ripristino riuscito meta.noAutoRipristino torna falso (r.3537)', async () => {
    const p = await prova({ salvata: CHIAVE });
    await p.archivio.sostituisci({ ...p.archivio.stato, sessioni: [] }, 'azzera-storico', { consentiCalo: true });
    expect(p.archivio.meta.noAutoRipristino).toBe(true);
    expect((await p.vai('manuale')).tipo).toBe('fatto');
    expect(p.archivio.meta.noAutoRipristino).toBe(false);
  });

  it('serve conferma quando il piano tiene una seduta locale diversa: annullare non cambia nulla', async () => {
    const p = await prova({ salvata: CHIAVE });
    const [prima] = chiuse();
    if (!prima) throw new Error('fixture');
    await p.archivio.sostituisci({ ...p.archivio.stato, sessioni: [{ ...prima, note: 'versione locale', esercizi: { 'hack-squat': [{ kg: 17.5, reps: 6, fatta: true }, { kg: 17.5, reps: 6, fatta: true }, { kg: 17.5, reps: 6, fatta: true }] } }] }, 'import');
    p.conferma.mockResolvedValue(false);
    expect(await p.vai('manuale')).toEqual({ tipo: 'annullato' });
    expect(p.conferma).toHaveBeenCalledTimes(1);
    expect(p.archivio.stato.sessioni).toHaveLength(1);
  });
});
