// Archivio, l'unica porta di scrittura (bp-1 §12, §18 K1–K9; contratto §3.4 revisione 2: C-03, C-06, C-07, C-36, C-42).
// INV-005, INV-012, N-04, N-09, N-10.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { ErroreOccupato, ErroreSolaLettura, POLITICA, apriArchivio, type DipendenzeArchivio } from '../../src/persistenza/archivio.ts';
import { statoVuoto } from '../../src/persistenza/avvio.ts';
import { ErroreIDB } from '../../src/persistenza/idb.ts';
import { aFormatoV3 } from '../../src/persistenza/mirror.ts';
import type { Archivio, EventoArchivio, Meta, MotivoModifica, Politica, Sessione, Snapshot, Stato } from '../../src/types.ts';
import { S, istante, seduta, statoV3 } from '../fabbrica/sintetico.ts';
import { creaStorageFinto, type StorageFinto } from '../fabbrica/storage-finto.ts';
import { ADESSO, ambiente, apri, guastaCommit, leggiStore, quiete, spiaTransazioni, type Ambiente } from './fabbrica.ts';

const OGGI = '2026-11-25';
const chiusa = (id: string, data: string): Sessione => seduta({ id, data, settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(15, 6), S(15, 6)] } });
const aperta = (id: string, o: Partial<Sessione> = {}): Sessione => ({
  ...seduta({ id, data: OGGI, settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [S(null, null, false), S(null, null, false)] } }),
  ...o,
});
const TESTO_V3 = JSON.stringify(statoV3([chiusa('c1', '2026-11-03'), chiusa('c2', '2026-11-05')]));
const trova = (s: Stato, id: string): Sessione => {
  const x = s.sessioni.find((q) => q.id === id);
  if (!x) throw new Error('manca ' + id);
  return x;
};

async function avviato(o: Parameters<typeof ambiente>[0] = {}): Promise<Ambiente & { archivio: Archivio; eventi: EventoArchivio[] }> {
  const a = ambiente({ iniziale: { gym_v1: TESTO_V3 }, ...o });
  const { archivio, eventi } = await apri(a);
  return { ...a, archivio, eventi };
}
const setDi = (st: StorageFinto): number => st.chiamate.filter((c) => c.metodo === 'setItem').length;

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('POLITICA (K1)', () => {
  const TUTTI: MotivoModifica[] = [
    'serie-valore', 'serie-passo', 'serie-fatta', 'serie-tolta', 'rt', 'rir', 'warm', 'nota-seduta', 'pt', 'inizio', 'luogo', 'pref',
    'resoconto', 'rampa', 'saltati', 'chiusura', 'chiudi-dimenticata', 'annulla-seduta', 'scarta-bozza', 'elimina-seduta', 'import',
    'ripristino-snapshot', 'recupero-legacy', 'azzera-storico', 'azzera-tutto', 'migrazione', 'adozione-mirror', 'riconciliazione', 'bonifica',
  ];
  it('copre tutti i motivi, nessuno in più', () => {
    expect(Object.keys(POLITICA).sort()).toEqual([...TUTTI].sort());
  });
  it('tabella intera: bp-1 §12 più elimina-seduta e rampa (contratto §3.4), riga per riga', () => {
    const digita: Politica = { rinvioMs: 400, struttura: false, snapshot: 'nessuno', consentiCalo: false, durability: 'default' };
    const tocco: Politica = { rinvioMs: 0, struttura: false, snapshot: 'nessuno', consentiCalo: false, durability: 'default' };
    const attesa: Record<MotivoModifica, Politica> = {
      'serie-valore': digita, 'nota-seduta': digita, resoconto: digita,
      'serie-passo': tocco, 'serie-fatta': tocco, 'serie-tolta': tocco, rt: tocco, rir: tocco, warm: tocco, pt: tocco,
      inizio: tocco, luogo: tocco, pref: tocco, rampa: tocco, saltati: tocco,   // saltati: 11/12
      chiusura: { rinvioMs: 0, struttura: true, snapshot: 'post', consentiCalo: false, durability: 'strict' },
      'chiudi-dimenticata': { rinvioMs: 0, struttura: true, snapshot: 'post', consentiCalo: false, durability: 'strict' },
      'annulla-seduta': { rinvioMs: 0, struttura: false, snapshot: 'pre', consentiCalo: false, durability: 'default' },
      'scarta-bozza': { rinvioMs: 0, struttura: false, snapshot: 'pre', consentiCalo: false, durability: 'default' },
      'elimina-seduta': { rinvioMs: 0, struttura: true, snapshot: 'pre', consentiCalo: false, durability: 'strict' },
      import: { rinvioMs: 0, struttura: true, snapshot: 'pre+post', consentiCalo: false, durability: 'strict' },
      'ripristino-snapshot': { rinvioMs: 0, struttura: true, snapshot: 'pre+post', consentiCalo: false, durability: 'strict' },
      'recupero-legacy': { rinvioMs: 0, struttura: true, snapshot: 'pre+post', consentiCalo: false, durability: 'strict' },
      'azzera-storico': { rinvioMs: 0, struttura: true, snapshot: 'pre+post', consentiCalo: true, durability: 'strict' },
      'azzera-tutto': { rinvioMs: 0, struttura: true, snapshot: 'pre+post', consentiCalo: true, durability: 'strict' },
      'adozione-mirror': { rinvioMs: 0, struttura: true, snapshot: 'pre', consentiCalo: false, durability: 'strict' },
      riconciliazione: { rinvioMs: 0, struttura: true, snapshot: 'pre', consentiCalo: false, durability: 'strict' },
      migrazione: { rinvioMs: 0, struttura: true, snapshot: 'nessuno', consentiCalo: false, durability: 'strict' },
      bonifica: { rinvioMs: 0, struttura: false, snapshot: 'nessuno', consentiCalo: false, durability: 'default' },
    };
    expect(POLITICA).toStrictEqual(attesa);
  });
});

describe('modifica: scrittura (K2–K6)', () => {
  it('K2 digitazioni: 10 modifiche in 300 ms → mirror scritto 10 volte, un solo commit IDB dopo 400 ms', async () => {
    const { archivio, storage, idb } = await avviato();
    const log = spiaTransazioni();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const prima = setDi(storage);
    let p: Promise<void> = Promise.resolve();
    for (let i = 0; i < 10; i++) {
      p = archivio.modifica('serie-valore', (s) => { s.resoconti['2'] = 'testo ' + String(i); });
      vi.advanceTimersByTime(30);
    }
    expect(setDi(storage) - prima).toBe(10);
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(0);
    vi.advanceTimersByTime(399);
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(0);
    vi.advanceTimersByTime(1);
    await p;
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(1);
    expect(((await leggiStore(idb, 'kv')).stato as Stato).resoconti).toEqual({ '2': 'testo 9' });
  });
  it('K3 flush forza il commit in sospeso', async () => {
    const { archivio, idb } = await avviato();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    void archivio.modifica('nota-seduta', (s) => { s.resoconti['1'] = 'scritto'; });
    await archivio.flush();
    expect(((await leggiStore(idb, 'kv')).stato as Stato).resoconti['1']).toBe('scritto');
  });
  it('K4 commit serializzati: due modifiche ravvicinate → rev +1, +2 senza conflitti; evento salvato', async () => {
    const { archivio, eventi } = await avviato();
    const r0 = archivio.meta.rev;
    const p1 = archivio.modifica('pref', (s) => { s.pref.geo = true; });
    const p2 = archivio.modifica('pref', (s) => { s.pref.geo = false; });
    await Promise.all([p1, p2]);
    expect(archivio.meta.rev).toBe(r0 + 2);
    expect(eventi.filter((e) => e.tipo === 'salvato')).toEqual([{ tipo: 'salvato', motivo: 'pref', rev: r0 + 1 }, { tipo: 'salvato', motivo: 'pref', rev: r0 + 2 }]);
    expect(eventi.some((e) => e.tipo === 'ricaricato')).toBe(false);
  });
  it('K5 normalizza: riordino stabile e ancora ad adesso sulla seduta che ha appena avuto il primo lavoro', async () => {
    const { archivio, ora } = await avviato();
    ora.t = istante(OGGI, '18:30');
    await archivio.modifica('serie-fatta', (s) => {
      s.sessioni.unshift(aperta('nuova', { data: '2026-11-24', settimana: 5 }));
      s.sessioni[0]!.esercizi['hack-squat']![0] = S(15, 6);
    });
    const n = trova(archivio.stato, 'nuova');
    expect(n).toMatchObject({ ancora: ora.t, data: OGGI, settimana: 6, inizio: ora.t });
    expect(archivio.stato.sessioni.map((s) => s.id)).toEqual(['c1', 'c2', 'nuova']);
  });
  it('K6 evento cambiato sincrono con struttura giusta: chiusura sì, digitazione no; gen cresce', async () => {
    const { archivio, eventi } = await avviato();
    const g0 = archivio.gen;
    void archivio.modifica('serie-valore', (s) => { s.resoconti['1'] = 'a'; });
    expect(eventi.at(-1)).toEqual({ tipo: 'cambiato', motivo: 'serie-valore', struttura: false, gen: g0 + 1 });
    void archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('c3', OGGI)); });
    expect(eventi.at(-1)).toEqual({ tipo: 'cambiato', motivo: 'chiusura', struttura: true, gen: g0 + 2 });
    await quiete(archivio);
  });
  it('rimozione degli undefined: IDB e JSON vedono la stessa cosa', async () => {
    const { archivio, idb } = await avviato();
    await archivio.modifica('pref', (s) => { (s.pref as unknown as Record<string, unknown>).x = undefined; trova(s, 'c1').note = undefined as never; });
    expect('x' in archivio.stato.pref).toBe(false);
    expect('note' in ((await leggiStore(idb, 'kv')).stato as Stato).sessioni[0]!).toBe(false);
  });
});

describe('modifica: errori (C-03, C-42)', () => {
  it('K9 sola lettura → modifica lancia ErroreSolaLettura in modo sincrono; sostituisci, aggiornaMeta e creaSnapshot rifiutano', async () => {
    const { archivio } = await apri(ambiente({ d: { idb: null, storage: null } }), { solaLettura: statoVuoto() });
    expect(() => archivio.modifica('pref', () => undefined)).toThrow(ErroreSolaLettura);
    await expect(archivio.sostituisci(statoVuoto(), 'import')).rejects.toBeInstanceOf(ErroreSolaLettura);
    await expect(archivio.aggiornaMeta({ ultimoExportIl: 1 })).rejects.toBeInstanceOf(ErroreSolaLettura);
    await expect(archivio.creaSnapshot()).rejects.toBeInstanceOf(ErroreSolaLettura);
  });
  for (const motivo of ['serie-fatta', 'chiusura'] as const) {
    it('fn che lancia (' + motivo + '): stato ripristinato, sedute nuove sparite, niente mirror/commit/cambiato, ricaricato{errore}, errore rilanciato', async () => {
      const { archivio, storage, eventi, idb } = await avviato();
      await archivio.modifica('inizio', (s) => { s.sessioni.push(aperta('oggi', { inizio: ADESSO })); });
      const prima = structuredClone(archivio.stato);
      const scritture = setDi(storage), rev = archivio.meta.rev, gen = archivio.gen, n = eventi.length;
      const boom = new Error('boom');
      expect(() => archivio.modifica(motivo, (s) => {
        s.sessioni.push(aperta('fantasma'));
        trova(s, 'oggi').esercizi['hack-squat']![0] = S(20, 5);
        s.pref.geo = true;
        s.luoghi.push({ id: 'lx', nome: 'Palestra Prova 9' });
        throw boom;
      })).toThrow(boom);
      expect(archivio.stato).toEqual(prima);
      expect(setDi(storage)).toBe(scritture);
      expect(archivio.gen).toBe(gen);
      expect(eventi.slice(n)).toEqual([{ tipo: 'ricaricato', perche: 'errore' }]);
      await quiete(archivio);
      expect(archivio.meta.rev).toBe(rev);
      expect(((await leggiStore(idb, 'kv')).stato as Stato)).toEqual(prima);
    });
  }
  it('C-03 fn che lancia mentre un commit è in volo: su IDB va lo stato preparato, non le mutazioni della fn; al riavvio non ricompare', async () => {
    const a = await avviato();
    const log = spiaTransazioni();
    const p = a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(1);    // il commit è aperto, il get di meta in attesa
    expect(() => a.archivio.modifica('chiusura', (s) => {
      s.sessioni.push(chiusa('rotta', '2026-11-20'));
      s.resoconti['1'] = 'da una fn che lancia';
      throw new Error('boom');
    })).toThrow('boom');
    await p;
    await quiete(a.archivio);
    const disco = (await leggiStore(a.idb, 'kv')).stato as Stato;
    expect(disco.sessioni.map((s) => s.id)).toEqual(['c1', 'c2']);
    expect(disco.resoconti).toEqual({});
    expect(disco.pref.geo).toBe(true);
    const dopo = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    expect(dopo.rapporto.mirror).toBe('allineato');
    expect(dopo.archivio.stato.sessioni.some((s) => s.id === 'rotta')).toBe(false);
  });
  it('C-03 fn che lancia durante la riapertura dopo una connessione persa: il commit ritentato non scrive le sue mutazioni', async () => {
    const a = await avviato();
    const g = guastaCommit('InvalidStateError', 1);
    const p = a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(g.chiamate()).toBe(1);                                          // primo tentativo fallito, IDB in riapertura
    expect(() => a.archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('rotta', '2026-11-20')); throw new Error('boom'); })).toThrow('boom');
    await p;
    await quiete(a.archivio);
    const disco = (await leggiStore(a.idb, 'kv')).stato as Stato;
    expect(disco.sessioni.map((s) => s.id)).toEqual(['c1', 'c2']);
    expect(disco.pref.geo).toBe(true);
    expect(a.archivio.modalita).toBe('idb');
  });
  it('guardia DEV: un motivo senza struttura che cambia una seduta chiusa lancia, non scrive e rimette la chiusa com\'era', async () => {
    const { archivio, storage, idb } = await avviato();
    const n = setDi(storage);
    expect(() => archivio.modifica('serie-valore', (s) => { trova(s, 'c1').esercizi['hack-squat']![0]!.kg = 99; })).toThrow('motivo serie-valore ha modificato una seduta chiusa');
    expect(setDi(storage)).toBe(n);
    expect(trova(archivio.stato, 'c1').esercizi['hack-squat']![0]!.kg).toBe(15);
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    await quiete(archivio);
    expect(trova((await leggiStore(idb, 'kv')).stato as Stato, 'c1').esercizi['hack-squat']![0]!.kg).toBe(15);
    expect((JSON.parse(storage.getItem('gym_v1')!) as { sessioni: Sessione[] }).sessioni.find((x) => x.id === 'c1')!.esercizi['hack-squat']![0]!.kg).toBe(15);
  });
  it('C-42 rientro: modifica dentro un ascoltatore di cambiato → errore in DEV, niente toccato', async () => {
    const { archivio } = await avviato();
    const errori: unknown[] = [];
    archivio.ascolta((e) => {
      if (e.tipo !== 'cambiato' || e.motivo !== 'pref') return;
      try {
        void archivio.modifica('resoconto', (s) => { s.resoconti['9'] = 'rientro'; });
      } catch (x) { errori.push(x); }
    });
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect((errori[0] as Error).message).toBe('modifica durante un evento cambiato');
    expect(archivio.stato.resoconti['9']).toBeUndefined();
  });
  it('C-42 rientro in produzione: annotato e rimandato con queueMicrotask, non si perde', async () => {
    vi.stubEnv('DEV', false);
    const { archivio } = await avviato();
    const rimandate: Promise<void>[] = [];
    archivio.ascolta((e) => {
      if (e.tipo === 'cambiato' && e.motivo === 'pref') rimandate.push(archivio.modifica('resoconto', (s) => { s.resoconti['9'] = 'rientro'; }));
    });
    const p = archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(rimandate).toHaveLength(1);
    expect(archivio.stato.resoconti['9']).toBeUndefined();                // non dentro l'evento
    await p;
    await Promise.all(rimandate);
    expect(archivio.stato.resoconti['9']).toBe('rientro');
  });
  it('C-42 rientro in produzione: sostituisci dentro un ascoltatore di cambiato è annotato e rimandato, l\'evento finisce senza occupato', async () => {
    vi.stubEnv('DEV', false);
    const { archivio } = await avviato();
    const rimandate: Promise<void>[] = [];
    const sincroni: unknown[] = [];
    archivio.ascolta((e) => {
      if (e.tipo === 'cambiato' && e.motivo === 'pref') rimandate.push(archivio.sostituisci({ ...statoVuoto(), resoconti: { '9': 'rientro' } }, 'import'));
    });
    archivio.ascolta((e) => {                                              // il secondo ascoltatore dello stesso evento
      if (e.tipo !== 'cambiato' || e.motivo !== 'pref') return;
      try { void archivio.modifica('resoconto', () => undefined).catch(() => undefined); } catch (x) { sincroni.push(x); }
    });
    const p = archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(rimandate).toHaveLength(1);
    expect(sincroni).toEqual([]);                                          // niente ErroreOccupato dentro l'evento
    expect(archivio.stato.resoconti['9']).toBeUndefined();
    expect(leggiDiagnostica().some((v) => v.messaggio === 'sostituisci durante un evento cambiato: rimandata')).toBe(true);
    await p;
    await Promise.all(rimandate);
    expect(archivio.stato.resoconti['9']).toBe('rientro');
    expect(archivio.stato.sessioni).toEqual([]);
  });
  it('un ascoltatore che lancia non ferma gli altri', async () => {
    const { archivio } = await avviato();
    const visti: string[] = [];
    archivio.ascolta(() => { throw new Error('rotto'); });
    const via = archivio.ascolta((e) => { visti.push(e.tipo); });
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(visti).toContain('cambiato');
    via();
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });
    expect(visti.filter((t) => t === 'cambiato')).toHaveLength(1);
  });
  it('la promessa non rifiuta MAI per errori IDB: quota → evento degradato, la memoria e il mirror tengono la modifica', async () => {
    const { archivio, eventi, storage } = await avviato();
    guastaCommit('QuotaExceededError');
    await expect(archivio.modifica('pref', (s) => { s.pref.geo = true; })).resolves.toBeUndefined();
    expect(eventi).toContainEqual({ tipo: 'degradato', causa: 'quota' });
    expect(archivio.stato.pref.geo).toBe(true);
    expect(JSON.parse(storage.getItem('gym_v1')!)).toMatchObject({ pref: { geo: true } });
    expect(archivio.modalita).toBe('idb');
  });
  it('INV-005: mirror pieno → avviso «Spazio esaurito: esporta un backup» una volta, IDB salva comunque', async () => {
    const { archivio, eventi, storage, idb } = await avviato();
    storage.impostaQuota(10);
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });
    expect(eventi.filter((e) => e.tipo === 'avviso')).toEqual([{ tipo: 'avviso', testo: 'Spazio esaurito: esporta un backup' }]);
    expect(((await leggiStore(idb, 'kv')).stato as Stato).pref.geo).toBe(false);
  });
});

describe('connessione persa e altre finestre (K7, K8, C-36)', () => {
  it('K7 connessione persa → riapertura e riuscita al secondo tentativo', async () => {
    const { archivio, eventi, idb } = await avviato();
    const g = guastaCommit('InvalidStateError', 1);
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(g.chiamate()).toBe(1);
    expect(eventi.some((e) => e.tipo === 'degradato')).toBe(false);
    expect(((await leggiStore(idb, 'kv')).stato as Stato).pref.geo).toBe(true);
    expect(archivio.modalita).toBe('idb');
  });
  it('K7 connessione persa di nuovo dopo la riapertura → solo-mirror, evento degradato, la promessa si risolve', async () => {
    const { archivio, eventi, storage } = await avviato();
    guastaCommit('InvalidStateError');
    await expect(archivio.modifica('pref', (s) => { s.pref.geo = true; })).resolves.toBeUndefined();
    expect(archivio.modalita).toBe('solo-mirror');
    expect(eventi).toContainEqual({ tipo: 'degradato', causa: 'connessione-persa' });
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });
    expect(JSON.parse(storage.getItem('gym_v1')!)).toMatchObject({ pref: { geo: false } });
  });
  it('K8 ricaricaSeCambiato dopo una scrittura di una seconda istanza → ricarica ed evento ricaricato', async () => {
    const a = await avviato();
    const b = await apri({ ...ambiente({ idb: a.idb }), d: { ...a.d } });
    expect(await b.archivio.ricaricaSeCambiato()).toBe(false);
    await a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(await b.archivio.ricaricaSeCambiato()).toBe(true);
    expect(b.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'altra-finestra' });
    expect(b.archivio.stato).toEqual(a.archivio.stato);
    expect(b.archivio.meta.rev).toBe(a.archivio.meta.rev);
  });
  it('C-36 conflitto con due archivi sullo stesso IDBFactory: si ricarica e il mirror è quello ricaricato', async () => {
    const a = await avviato();
    const b = await apri({ ...a, d: { ...a.d } });                         // stessa fabbrica, stesso localStorage
    await a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    await b.archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'perdente'; });
    await quiete(b.archivio);
    expect(b.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'conflitto' });
    expect(b.archivio.stato).toEqual(a.archivio.stato);
    expect(b.archivio.stato.resoconti['1']).toBeUndefined();
    const mirror = JSON.parse(a.storage.getItem('gym_v1')!) as Record<string, unknown>;
    expect(mirror._ironhorse).toMatchObject({ rev: a.archivio.meta.rev });
    delete mirror._ironhorse;
    expect(mirror).toEqual(JSON.parse(JSON.stringify(aFormatoV3(a.archivio.stato, 2))));
    // e la finestra che ha ricaricato riprende a salvare
    await b.archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'di nuovo'; });
    await quiete(b.archivio);
    expect(((await leggiStore(a.idb, 'kv')).stato as Stato).resoconti['1']).toBe('di nuovo');
  });
});

describe('creaSnapshot dopo un commit in coda che degrada o va in conflitto (bp-1 §9.2, §8.4)', () => {
  it('degrado: rifiuta con ErroreIDB non-disponibile, niente scritto (non «duplicato»)', async () => {
    const a = await avviato();
    guastaCommit('InvalidStateError');
    const p = a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    const c = a.archivio.creaSnapshot().then(() => null, (e: unknown) => e);
    await p;
    const e = await c;
    vi.restoreAllMocks();
    expect(a.archivio.modalita).toBe('solo-mirror');
    expect(e).toBeInstanceOf(ErroreIDB);
    expect((e as ErroreIDB).tipo).toBe('non-disponibile');
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
  });
  it('conflitto: rifiuta con ErroreIDB conflitto, niente scritto', async () => {
    const a = await avviato();
    const b = await apri({ ...a, d: { ...a.d } });
    await b.archivio.modifica('pref', (s) => { s.pref.geo = false; });
    const p = a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    const c = a.archivio.creaSnapshot().then(() => null, (e: unknown) => e);
    await p;
    const e = await c;
    await quiete(a.archivio);
    expect(a.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'conflitto' });
    expect(e).toBeInstanceOf(ErroreIDB);
    expect((e as ErroreIDB).tipo).toBe('conflitto');
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    // dopo la ricarica la copia si fa
    expect(await a.archivio.creaSnapshot()).toEqual({ slot: 0 });
  });
});

describe('revisione: IDB e marca del mirror non si scostano (bp-1 §10.3, C-36)', () => {
  const marca = (st: StorageFinto): number => (JSON.parse(st.getItem('gym_v1')!) as { _ironhorse: { rev: number } })._ironhorse.rev;
  it('commit fallito (quota): la rev prenotata resta un buco, al commit dopo disco e mirror hanno la stessa rev', async () => {
    const a = await avviato();
    guastaCommit('QuotaExceededError', 1);
    await a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    vi.restoreAllMocks();
    for (let i = 0; i < 3; i++) await a.archivio.modifica('pref', (s) => { s.pref.geo = i % 2 === 0; });
    await quiete(a.archivio);
    const meta = (await leggiStore(a.idb, 'kv')).meta as Meta;
    expect(marca(a.storage)).toBe(meta.rev);
    expect(a.archivio.meta.rev).toBe(meta.rev);
    expect((await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }))).rapporto.mirror).toBe('allineato');
  });
  it('copia manuale saltata e sostituisci fallito: nessuna deriva; le rev salvate crescono sempre', async () => {
    const a = await avviato();
    expect(await a.archivio.creaSnapshot()).toEqual({ slot: 0 });
    expect(await a.archivio.creaSnapshot()).toEqual({ salta: 'duplicato' });
    guastaCommit('QuotaExceededError', 1);
    await expect(a.archivio.sostituisci({ ...statoVuoto() }, 'ripristino-snapshot')).rejects.toBeInstanceOf(ErroreIDB);
    vi.restoreAllMocks();
    void a.archivio.aggiornaMeta({ ultimoExportIl: ADESSO });
    await a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    await quiete(a.archivio);
    const meta = (await leggiStore(a.idb, 'kv')).meta as Meta;
    expect(marca(a.storage)).toBe(meta.rev);
    expect(a.archivio.meta.rev).toBe(meta.rev);
    const salvate = a.eventi.flatMap((e) => (e.tipo === 'salvato' ? [e.rev] : []));
    expect(salvate).toEqual([...salvate].sort((x, y) => x - y));
    expect(new Set(salvate).size).toBe(salvate.length);
    expect((await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }))).rapporto.mirror).toBe('allineato');
  });
});

describe('sostituisci (C-07, D-41, N-10)', () => {
  const importato = (s: Readonly<Stato>): Stato => ({ ...structuredClone(s) as Stato, sessioni: [...s.sessioni, chiusa('importata', '2026-11-10')] });
  it('prima IDB (strict, con lo snapshot pre), poi memoria, mirror, cambiato{struttura}, salvato', async () => {
    const { archivio, eventi, storage, idb } = await avviato();
    const log = spiaTransazioni();
    const nuovo = importato(archivio.stato);
    const n = eventi.length;
    await archivio.sostituisci(nuovo, 'import');
    expect(archivio.stato).toEqual(nuovo);
    expect(eventi.slice(n).map((e) => e.tipo)).toEqual(['cambiato', 'salvato']);
    expect(eventi[n]).toMatchObject({ motivo: 'import', struttura: true });
    const scritture = log.filter((l) => l.modo === 'readwrite');
    expect(scritture).toHaveLength(1);
    expect(scritture[0]).toMatchObject({ durability: 'strict', stores: ['kv', 'snapshot'] });
    expect(JSON.parse(storage.getItem('gym_v1')!)).toMatchObject({ _ironhorse: { rev: archivio.meta.rev } });
    expect(((await leggiStore(idb, 'snapshot')).bak_0 as Snapshot).motivo).toBe('pre-import');
    expect(nuovo.sessioni).toHaveLength(3);                                // l'argomento non diventa lo stato vivo
    expect(archivio.stato).not.toBe(nuovo);
  });
  it('commit che fallisce (quota): memoria e gym_v1 invariati, rifiuto con ErroreIDB; al riavvio l\'import non riappare', async () => {
    const a = await avviato();
    const prima = structuredClone(a.archivio.stato), mirror = a.storage.getItem('gym_v1'), n = a.eventi.length;
    guastaCommit('QuotaExceededError');
    const e = await a.archivio.sostituisci(importato(a.archivio.stato), 'import').then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ErroreIDB);
    expect((e as ErroreIDB).tipo).toBe('quota');
    expect(a.archivio.stato).toEqual(prima);
    expect(a.storage.getItem('gym_v1')).toBe(mirror);
    expect(a.eventi.slice(n).some((x) => x.tipo === 'cambiato')).toBe(false);
    vi.restoreAllMocks();
    const dopo = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    expect(dopo.archivio.stato.sessioni.some((s) => s.id === 'importata')).toBe(false);
    expect(dopo.rapporto.mirror).toBe('allineato');
    // e modifica() di nuovo libera
    expect(() => a.archivio.modifica('pref', () => undefined)).not.toThrow();
  });
  it('commit che fallisce per conflitto: ricarica, mirror ricaricato, rifiuto; al riavvio l\'import non riappare', async () => {
    const a = await avviato();
    const altra = await apri({ ...a, d: { ...a.d } });
    await altra.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    const e = await a.archivio.sostituisci(importato(a.archivio.stato), 'import').then(() => null, (x: unknown) => x);
    expect((e as ErroreIDB).tipo).toBe('conflitto');
    expect(a.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'conflitto' });
    expect(a.archivio.stato).toEqual(altra.archivio.stato);
    const dopo = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    expect(dopo.archivio.stato.sessioni.some((s) => s.id === 'importata')).toBe(false);
    expect(dopo.archivio.stato.pref.geo).toBe(true);
  });
  it('ricarica per conflitto durante il flush: rifiuto «conflitto» senza scrivere, la seduta chiusa nell\'altra finestra resta', async () => {
    const a = await avviato();
    const altra = await apri({ ...a, d: { ...a.d } });
    await altra.archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('daB', '2026-11-20')); });
    await quiete(altra.archivio);
    const snapPrima = await leggiStore(a.idb, 'snapshot');
    void a.archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'in sospeso'; });   // il flush va in conflitto
    const e = await a.archivio.sostituisci(importato(a.archivio.stato), 'import').then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(ErroreIDB);
    expect((e as ErroreIDB).tipo).toBe('conflitto');
    expect(a.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'conflitto' });
    const ids = (s: Readonly<Stato>): string[] => s.sessioni.map((x) => x.id);
    expect(ids(a.archivio.stato)).toContain('daB');
    expect(ids(a.archivio.stato)).not.toContain('importata');
    const disco = (await leggiStore(a.idb, 'kv')).stato as Stato;
    expect(ids(disco)).toContain('daB');
    expect(ids(disco)).not.toContain('importata');
    expect(await leggiStore(a.idb, 'snapshot')).toEqual(snapPrima);       // nessun «pre-import»
    // ripetuta sullo stato ricaricato, riesce e tiene tutte e due
    await a.archivio.sostituisci(importato(a.archivio.stato), 'import');
    expect(ids((await leggiStore(a.idb, 'kv')).stato as Stato)).toEqual(expect.arrayContaining(['daB', 'importata']));
  });
  it('un aggiornaMeta in coda durante il flush va in conflitto prima del commit: rifiuto, niente scritto, nemmeno il pre', async () => {
    const a = await avviato();
    const altra = await apri({ ...a, d: { ...a.d } });
    await altra.archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('daB', '2026-11-20')); });
    await quiete(altra.archivio);
    const snapPrima = await leggiStore(a.idb, 'snapshot');
    const p = a.archivio.sostituisci(importato(a.archivio.stato), 'import').then(() => null, (x: unknown) => x);
    const m = a.archivio.aggiornaMeta({ ultimoExportIl: ADESSO });
    const [e] = await Promise.all([p, m]);
    expect((e as ErroreIDB).tipo).toBe('conflitto');
    expect(a.eventi).toContainEqual({ tipo: 'ricaricato', perche: 'conflitto' });
    expect(a.archivio.stato.sessioni.some((s) => s.id === 'daB')).toBe(true);
    expect(((await leggiStore(a.idb, 'kv')).stato as Stato).sessioni.some((s) => s.id === 'importata')).toBe(false);
    expect(await leggiStore(a.idb, 'snapshot')).toEqual(snapPrima);
    expect(() => a.archivio.modifica('pref', () => undefined)).not.toThrow();   // occupato tornato falso
  });
  it('commit fallito: niente riga «import» nel registro in memoria, né su disco col commit dopo (C-07)', async () => {
    const a = await avviato();
    guastaCommit('QuotaExceededError', 1);
    await expect(a.archivio.sostituisci(importato(a.archivio.stato), 'import')).rejects.toBeInstanceOf(ErroreIDB);
    vi.restoreAllMocks();
    expect(a.archivio.meta.registro.some((v) => v.tipo === 'import')).toBe(false);
    await a.archivio.modifica('pref', (s) => { s.pref.geo = true; });
    await quiete(a.archivio);
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).registro.some((v) => v.tipo === 'import')).toBe(false);
    await a.archivio.sostituisci(importato(a.archivio.stato), 'import');
    const riga = { tipo: 'import', righe: ['import: 2 → 3 sedute chiuse.'] };
    expect(a.archivio.meta.registro.at(-1)).toMatchObject(riga);
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).registro.at(-1)).toMatchObject(riga);
  });
  it('modifica durante un sostituisci in volo → ErroreOccupato sincrono, niente toccato', async () => {
    const { archivio } = await avviato();
    const p = archivio.sostituisci(importato(archivio.stato), 'import');
    const prima = structuredClone(archivio.stato);
    expect(() => archivio.modifica('pref', (s) => { s.pref.geo = true; })).toThrow(ErroreOccupato);
    expect(archivio.stato).toEqual(prima);
    await expect(archivio.sostituisci(statoVuoto(), 'import')).rejects.toBeInstanceOf(ErroreOccupato);
    await p;
    expect(archivio.stato.sessioni.some((s) => s.id === 'importata')).toBe(true);
    await expect(archivio.modifica('pref', (s) => { s.pref.geo = true; })).resolves.toBeUndefined();
  });
  it('flush dei commit in sospeso prima: una digitazione in attesa non si perde ma resta sotto lo stato nuovo', async () => {
    const { archivio, idb } = await avviato();
    void archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'in sospeso'; });
    const log = spiaTransazioni();
    await archivio.sostituisci({ ...statoVuoto(), resoconti: { '1': 'nuovo' } }, 'ripristino-snapshot');
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(2);
    const pre = (await leggiStore(idb, 'snapshot')).bak_0 as Snapshot;
    expect(pre.motivo).toBe('pre-ripristino');
    expect(pre.stato.resoconti['1']).toBe('in sospeso');
  });
  it('un aggiornaMeta arrivato durante il flush si mette in coda: nessun conflitto fra i commit della stessa finestra', async () => {
    const { archivio, eventi, idb } = await avviato();
    void archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'x'; });
    const p = archivio.sostituisci({ ...statoVuoto() }, 'ripristino-snapshot');
    const m = archivio.aggiornaMeta({ ultimoExportIl: ADESSO });
    await Promise.all([p, m]);
    expect(eventi.some((e) => e.tipo === 'ricaricato' || e.tipo === 'degradato')).toBe(false);
    expect(archivio.stato.sessioni).toEqual([]);
    expect((await leggiStore(idb, 'kv')).meta).toMatchObject({ ultimoExportIl: ADESSO, rev: archivio.meta.rev });
  });
  it('import con calo confermato: pre e post nella stessa transazione, il post non sovrascrive il pre', async () => {
    const { archivio, idb } = await avviato();
    const log = spiaTransazioni();
    await archivio.sostituisci({ ...statoVuoto() }, 'import', { consentiCalo: true });
    expect(log.filter((l) => l.modo === 'readwrite')).toHaveLength(1);
    const snap = await leggiStore(idb, 'snapshot') as Record<string, Snapshot>;
    expect(Object.values(snap).map((s) => s.motivo).sort()).toEqual(['post-import', 'pre-import']);
    expect(snap.bak_0?.stato.sessioni).toHaveLength(2);
    expect(snap.bak_1?.stato.sessioni).toHaveLength(0);
  });
  it('in solo-mirror prima il mirror; se il mirror non si scrive rifiuta e non cambia nulla', async () => {
    const a = ambiente({ iniziale: { gym_v1: TESTO_V3 }, d: { idb: null } });
    const { archivio } = await apri(a);
    expect(archivio.modalita).toBe('solo-mirror');
    await archivio.sostituisci({ ...statoVuoto(), resoconti: { '1': 'r' } }, 'import');
    expect(JSON.parse(a.storage.getItem('gym_v1')!)).toMatchObject({ resoconto: 'r', sessioni: [] });
    const prima = structuredClone(archivio.stato);
    a.storage.impostaQuota(5);
    await expect(archivio.sostituisci(statoVuoto(), 'import')).rejects.toMatchObject({ tipo: 'quota' });
    expect(archivio.stato).toEqual(prima);
  });
});

describe('C-06 e N-09: una seduta arrivata da fuori non si riancora mai ad «adesso»', () => {
  it('import «unisci» di una seduta aperta del 10/10 con 3 serie fatte, poi una modifica su un\'altra seduta: identica byte per byte', async () => {
    const { archivio, ora } = await avviato();
    const vecchia = seduta({
      id: 'del-10-10', data: '2026-10-10', settimana: 1, giorno: 'B', scheda: 2, inizio: istante('2026-10-10', '19:00'), chiusa: false,
      esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6), S(null, null, false)] },
    });
    vecchia.fine = null;
    const { preparaImport, pianificaImport, applicaPiano } = await import('../../src/persistenza/importa.ts');
    const e = await preparaImport({ tipo: 'file', nome: 'b.json', testo: JSON.stringify(statoV3([vecchia])) }, { cat: catalogo, adesso: ora.t, decifra: () => Promise.reject(new Error('no')) });
    if (e.esito !== 'pronto') throw new Error(e.esito);
    const piano = pianificaImport(archivio.stato, e.preparato.stato, 'unisci', ora.t);
    await archivio.sostituisci(applicaPiano(archivio.stato, e.preparato.stato, piano), 'import');
    const testo = JSON.stringify(trova(archivio.stato, 'del-10-10'));
    expect(trova(archivio.stato, 'del-10-10')).toMatchObject({ data: '2026-10-10', settimana: 1, ancora: istante('2026-10-10', '19:00') });
    ora.t = istante(OGGI, '18:00');
    await archivio.modifica('serie-valore', (s) => {
      s.sessioni.push(aperta('oggi'));
      trova(s, 'oggi').esercizi['hack-squat']![0] = S(20, null, false);
    });
    await archivio.modifica('serie-fatta', (s) => { trova(s, 'oggi').esercizi['hack-squat']![0]!.fatta = true; });
    expect(JSON.stringify(trova(archivio.stato, 'del-10-10'))).toBe(testo);
    expect(trova(archivio.stato, 'oggi').ancora).toBe(ora.t);
  });
});

describe('snapshot dei motivi distruttivi (N-04)', () => {
  it('annulla-seduta con serie fatte → pre-annulla; senza → nessuno snapshot', async () => {
    const { archivio, idb } = await avviato();
    await archivio.modifica('inizio', (s) => { s.sessioni.push(aperta('vuota', { inizio: ADESSO })); });
    await archivio.modifica('annulla-seduta', (s) => { s.sessioni = s.sessioni.filter((x) => x.id !== 'vuota'); });
    expect(await leggiStore(idb, 'snapshot')).toEqual({});
    await archivio.modifica('serie-fatta', (s) => { s.sessioni.push(aperta('piena', { esercizi: { 'hack-squat': [S(10, 6)] } })); });
    await archivio.modifica('annulla-seduta', (s) => { s.sessioni = s.sessioni.filter((x) => x.id !== 'piena'); });
    const v = (await leggiStore(idb, 'snapshot')).bak_0 as Snapshot;
    expect(v.motivo).toBe('pre-annulla');
    expect(v.stato.sessioni.some((x) => x.id === 'piena')).toBe(true);
  });
  it('elimina-seduta: struttura sì e snapshot pre-elimina con la seduta ancora dentro', async () => {
    const { archivio, eventi, idb } = await avviato();
    await archivio.modifica('elimina-seduta', (s) => { s.sessioni = s.sessioni.filter((x) => x.id !== 'c1'); });
    expect(eventi).toContainEqual({ tipo: 'cambiato', motivo: 'elimina-seduta', struttura: true, gen: archivio.gen });
    const v = (await leggiStore(idb, 'snapshot')).bak_0 as Snapshot;
    expect(v.motivo).toBe('pre-elimina');
    expect(v.stato.sessioni.map((x) => x.id)).toEqual(['c1', 'c2']);
    expect(archivio.stato.sessioni.map((x) => x.id)).toEqual(['c2']);
  });
});

describe('meta, kv, legacy', () => {
  it('aggiornaMeta scrive i campi ammessi con un commit', async () => {
    const { archivio, idb } = await avviato();
    const rev = archivio.meta.rev;
    await archivio.aggiornaMeta({ ultimoExportIl: ADESSO, recuperabili: [] });
    expect((await leggiStore(idb, 'kv')).meta).toMatchObject({ ultimoExportIl: ADESSO, rev: rev + 1 });
    await archivio.aggiornaMeta({ noAutoRipristino: true });
    expect(((await leggiStore(idb, 'kv')).meta as Meta).noAutoRipristino).toBe(true);
  });
  it('kv: diagnostica e segreti nello store kv, sopravvivono ai commit', async () => {
    const { archivio, idb } = await avviato();
    await archivio.kv!.scrivi('diagnostica', [{ x: 1 }]);
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(await archivio.kv!.leggi('diagnostica')).toEqual([{ x: 1 }]);
    expect((await leggiStore(idb, 'kv')).diagnostica).toEqual([{ x: 1 }]);
  });
  it('leggiLegacy restituisce i testi grezzi della migrazione', async () => {
    const { archivio } = await avviato();
    expect((await archivio.leggiLegacy('gym_v1'))?.testo).toBe(TESTO_V3);
    expect(await archivio.leggiLegacy('non-esiste')).toBeNull();
  });
  it('kv è null quando l\'archivio passa a solo-mirror (types.ts)', async () => {
    const { archivio } = await avviato();
    expect(archivio.kv).not.toBeNull();
    guastaCommit('InvalidStateError');
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(archivio.modalita).toBe('solo-mirror');
    expect(archivio.kv).toBeNull();
  });
  it('archivio senza IDB né storage (test): tutto in memoria', async () => {
    const d: DipendenzeArchivio = { idb: null, storage: null, catalogo, adesso: () => ADESSO, versioneApp: 'p', schedaAttivaId: () => 2, persistenzaStorage: null, installata: false };
    const { archivio } = await apriArchivio(d);
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(archivio.stato.pref.geo).toBe(true);
    expect(await archivio.leggiSnapshot(0)).toBeNull();
    expect(archivio.kv).toBeNull();
  });
  it('versionchange da un\'altra finestra → avviso e solo-mirror', async () => {
    const { archivio, eventi, idb } = await avviato();
    await new Promise<void>((ok) => {
      const r = (idb).open('ironhorse_barcellona40', 2);
      r.onsuccess = () => { r.result.close(); ok(); };
    });
    expect(eventi).toContainEqual({ tipo: 'avviso', testo: 'IronHorse si è aggiornato in un\'altra finestra: ricarica.' });
    expect(archivio.modalita).toBe('solo-mirror');
  });
  it('lo storage di un altro test non è condiviso (Storage finto nuovo)', () => {
    expect(creaStorageFinto().length).toBe(0);
  });
});
