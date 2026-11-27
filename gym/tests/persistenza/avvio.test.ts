// Avvio (bp-1 §11, §18 S1–S13; C-07 per adozione e riconciliazione). INV-009, INV-011, INV-012, INV-015.
import { describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { scegliSorgenteIniziale, statoVuoto, valutaCandidato, type Candidato } from '../../src/persistenza/avvio.ts';
import { scriviMirror } from '../../src/persistenza/mirror.ts';
import type { Meta, Snapshot, Stato, VoceLegacy } from '../../src/types.ts';
import { S, istante, seduta, statoV3 } from '../fabbrica/sintetico.ts';
import { ADESSO, ambiente, apri, bozzaV1, guastaCommit, leggiStore, quiete, statoV3Tipico } from './fabbrica.ts';

const testoTipico = (): string => JSON.stringify(statoV3Tipico());
const chiusa = (id: string, data: string): Record<string, unknown> =>
  seduta({ id, data, settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(12.5, 6)] } }) as unknown as Record<string, unknown>;
const v3Vuoto = (): string => JSON.stringify(statoV3([]));
const OGGI_ID = '2026-11-25-abcdefg';

describe('scegliSorgenteIniziale (pura, a tabella)', () => {
  const c = (chiave: Candidato['chiave'], s: Stato | null, chiuse = 0): Candidato => ({ chiave, testo: s ? 'x' : null, stato: s, errore: s ? null : 'non presente', chiuse });
  const conId = (...ids: string[]): Stato => ({ ...statoVuoto(), sessioni: ids.map((id) => chiusa(id, '2026-10-20') as never) });
  it('il primo valido nell\'ordine; i rotti si scartano col motivo', () => {
    const r = scegliSorgenteIniziale([{ ...c('gym_v1', null), testo: '{', errore: 'JSON non valido' }, c('gym_v1_bak', conId('a'), 1), c('palestra_dati_v1', null)], false);
    expect(r.primaria?.chiave).toBe('gym_v1_bak');
    expect(r.righe).toContain('gym_v1 scartato: JSON non valido');
  });
  it('primaria vuota senza azzeramento voluto → il successivo con chiuse; con noAuto resta', () => {
    const cand = [c('gym_v1', conId(), 0), c('gym_v1_bak', conId('a', 'b'), 2)];
    expect(scegliSorgenteIniziale(cand, false).primaria?.chiave).toBe('gym_v1_bak');
    const r = scegliSorgenteIniziale(cand, true);
    expect(r.primaria?.chiave).toBe('gym_v1');
    expect(r.proponiSito).toBe(false);
  });
  it('recuperabili: sedute chiuse con serie degli altri candidati assenti dalla primaria', () => {
    const r = scegliSorgenteIniziale([c('gym_v1', conId('a'), 1), c('gym_v1_bak', conId('a', 'b', 'c'), 3)], false);
    expect(r.recuperabili).toEqual([{ sorgente: 'gym_v1_bak', ids: ['b', 'c'] }]);
  });
  it('proponiSito: nessuna primaria o primaria senza chiuse, e niente noAuto', () => {
    expect(scegliSorgenteIniziale([c('gym_v1', null)], false).proponiSito).toBe(true);
    expect(scegliSorgenteIniziale([c('gym_v1', null)], true).proponiSito).toBe(false);
    expect(scegliSorgenteIniziale([c('gym_v1', conId('a'), 1)], false).proponiSito).toBe(false);
  });
  it('valutaCandidato: assente, JSON rotto, formato sconosciuto, v3 buono', () => {
    expect(valutaCandidato('gym_v1', null, catalogo).candidato.errore).toBe('non presente');
    expect(valutaCandidato('gym_v1', '{', catalogo).candidato.errore).toMatch(/^JSON non valido/);
    expect(valutaCandidato('gym_v1', '{"a":1}', catalogo).candidato.errore).toMatch(/Non sembra un backup/);
    const ok = valutaCandidato('gym_v1', testoTipico(), catalogo);
    expect(ok.candidato.chiuse).toBe(20);
    expect(ok.daVersione).toBe(3);
  });
});

describe('caso B: primo avvio con IDB vuoto (bp-1 §11.2, INV-011)', () => {
  it('S1 gym_v1 tipico → v4 bonificato, origine gym_v1, legacy con 4 testi, nessuno snapshot, gym_v1 invariato', async () => {
    const testo = testoTipico();
    const a = ambiente({ iniziale: { gym_v1: testo, gym_noauto: '1' } });
    const { archivio, rapporto } = await apri(a);
    expect(archivio.modalita).toBe('idb');
    expect(archivio.stato.sessioni).toHaveLength(21);
    expect(rapporto).toMatchObject({ origine: 'gym_v1', bonifica: { rimosse: 16, bozze: 1, dimenticate: 0 }, daCopiaDiSicurezza: false, modalita: 'idb', recuperabili: 0 });
    expect(rapporto.migrazione?.da).toBe(3);
    expect(rapporto.migrazione?.righe.length).toBeGreaterThan(10);
    const kv = await leggiStore(a.idb, 'kv');
    expect(kv.stato).toEqual(archivio.stato);
    expect(kv.meta).toMatchObject({ rev: 1, origine: 'gym_v1', noAutoRipristino: true, anelli: [null, null, null, null, null] });
    expect((kv.meta as Meta).registro.map((r) => r.tipo)).toEqual(['migrazione', 'bonifica']);
    const legacy = await leggiStore(a.idb, 'legacy') as Record<string, VoceLegacy>;
    expect(Object.keys(legacy).sort()).toEqual(['gym_noauto', 'gym_v1', 'gym_v1_bak', 'palestra_dati_v1']);
    expect(legacy.gym_v1?.testo).toBe(testo);
    expect(legacy.gym_noauto?.testo).toBe('1');
    expect(legacy.gym_v1_bak?.testo).toBeNull();
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    expect(a.storage.getItem('gym_v1')).toBe(testo);
    expect(a.storage.chiamate.filter((x) => x.metodo !== 'getItem')).toEqual([]);
    // ordinate (INV-012) e ogni chiusa intatta
    const date = archivio.stato.sessioni.map((s) => s.data);
    expect(date).toEqual([...date].sort());
  });
  it('S2 gym_v1 illeggibile + gym_v1_bak buono → origine gym_v1_bak (toast INV-011)', async () => {
    const { rapporto, archivio } = await apri(ambiente({ iniziale: { gym_v1: '{rotto', gym_v1_bak: testoTipico() } }));
    expect(rapporto.origine).toBe('gym_v1_bak');
    expect(rapporto.daCopiaDiSicurezza).toBe(true);
    expect(archivio.stato.sessioni).toHaveLength(21);
  });
  it('S3 gym_v1 valido senza chiuse, gym_v1_bak con chiuse, niente gym_noauto → usa il bak', async () => {
    const { rapporto } = await apri(ambiente({ iniziale: { gym_v1: v3Vuoto(), gym_v1_bak: testoTipico() } }));
    expect(rapporto.origine).toBe('gym_v1_bak');
    expect(rapporto.migrazione?.righe).toContain('gym_v1 vuoto senza azzeramento voluto: uso gym_v1_bak.');
  });
  it('S4 stesso caso con gym_noauto=1 → resta su gym_v1 vuoto, proponiSito false', async () => {
    const { rapporto, archivio } = await apri(ambiente({ iniziale: { gym_v1: v3Vuoto(), gym_v1_bak: testoTipico(), gym_noauto: '1' } }));
    expect(rapporto.origine).toBe('gym_v1');
    expect(rapporto.proponiSito).toBe(false);
    expect(archivio.stato.sessioni).toEqual([]);
    expect(archivio.meta.noAutoRipristino).toBe(true);
  });
  it('S5 solo palestra_dati_v1 → migrata dalla v1', async () => {
    const { rapporto, archivio } = await apri(ambiente({ iniziale: { palestra_dati_v1: JSON.stringify(bozzaV1()) } }));
    expect(rapporto.origine).toBe('palestra_dati_v1');
    expect(rapporto.migrazione?.da).toBe(1);
    expect(archivio.stato.sessioni.map((s) => s.id).sort()).toEqual(['v1-2026-08-22-1', 'vecchia-1']);   // la terza era un fantasma
  });
  it('S6 nessuna sorgente → statoVuoto, proponiSito true', async () => {
    const a = ambiente();
    const { rapporto, archivio } = await apri(a);
    expect(archivio.stato).toEqual(statoVuoto());
    expect(rapporto).toMatchObject({ origine: 'nuovo', proponiSito: true, migrazione: null });
    expect(archivio.meta.rev).toBe(1);
  });
  it('S7 gym_v1_bak con 3 chiuse in più → recuperabili con 3 id, non unite', async () => {
    const v1 = statoV3([chiusa('a', '2026-10-20')]);
    const bak = statoV3([chiusa('a', '2026-10-20'), chiusa('b', '2026-10-21'), chiusa('c', '2026-10-22'), chiusa('d', '2026-10-23')]);
    const { rapporto, archivio } = await apri(ambiente({ iniziale: { gym_v1: JSON.stringify(v1), gym_v1_bak: JSON.stringify(bak) } }));
    expect(rapporto.recuperabili).toBe(3);
    expect(archivio.meta.recuperabili).toEqual([{ sorgente: 'gym_v1_bak', ids: ['b', 'c', 'd'] }]);
    expect(archivio.stato.sessioni.map((s) => s.id)).toEqual(['a']);
  });
});

describe('caso A: IDB con uno stato (bp-1 §11.1)', () => {
  async function primoAvvio(): Promise<ReturnType<typeof ambiente>> {
    const a = ambiente({ iniziale: { gym_v1: testoTipico() } });
    await apri(a);
    return a;
  }
  it('S8 secondo avvio senza modifiche → mirror allineato grazie a firmaMirrorAdottato, nessun commit', async () => {
    const a = await primoAvvio();
    const prima = await leggiStore(a.idb, 'kv');
    const { rapporto, archivio } = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    expect(rapporto.mirror).toBe('allineato');
    expect(rapporto.origine).toBe('gym_v1');
    expect(await leggiStore(a.idb, 'kv')).toEqual(prima);
    expect(archivio.meta.rev).toBe(1);
  });
  it('S9 mirror più nuovo (commit IDB mai arrivato) → adottato, snapshot pre-adozione-mirror, mirror riscritto', async () => {
    const a = await primoAvvio();
    const { archivio } = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    const nuovo = structuredClone(archivio.stato) as Stato;
    nuovo.sessioni.push(seduta({ id: 'solo-mirror', data: '2026-11-24', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6)] } }));
    const mem = a.storage;
    scriviMirror(mem, nuovo, archivio.meta.rev + 1, ADESSO - 1000, 2);
    const terzo = ambiente({ idb: a.idb, iniziale: mem.dati() });
    const { archivio: b, rapporto } = await apri(terzo);
    expect(rapporto.mirror).toBe('piu-nuovo-nostro');
    expect(b.stato.sessioni.some((s) => s.id === 'solo-mirror')).toBe(true);
    expect(b.meta.rev).toBe(2);
    const snap = (await leggiStore(a.idb, 'snapshot')).bak_0 as Snapshot;
    expect(snap.motivo).toBe('pre-adozione-mirror');
    expect(snap.stato.sessioni.some((s) => s.id === 'solo-mirror')).toBe(false);
    expect(terzo.storage.chiamate.filter((c) => c.metodo === 'setItem').map((c) => c.chiave)).toEqual(['gym_v1']);
    expect(JSON.parse(terzo.storage.getItem('gym_v1') ?? '{}')).toMatchObject({ _ironhorse: { rev: 2, scrittoIl: ADESSO } });
  });
  it('S9 C-07: se il commit dell\'adozione fallisce si resta in solo-mirror con lo stato del mirror', async () => {
    const a = await primoAvvio();
    const { archivio } = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    const nuovo = structuredClone(archivio.stato) as Stato;
    nuovo.sessioni.push(seduta({ id: 'solo-mirror', data: '2026-11-24', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6)] } }));
    scriviMirror(a.storage, nuovo, archivio.meta.rev + 1, ADESSO, 2);
    const testo = a.storage.getItem('gym_v1');
    guastaCommit('QuotaExceededError');
    const { archivio: b, rapporto } = await apri(ambiente({ idb: a.idb, iniziale: a.storage.dati() }));
    expect(b.modalita).toBe('solo-mirror');
    expect(rapporto.modalita).toBe('solo-mirror');
    expect(b.stato.sessioni.some((s) => s.id === 'solo-mirror')).toBe(true);
    expect(a.storage.getItem('gym_v1')).toBe(testo);
    vi.restoreAllMocks();
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).rev).toBe(1);
  });
  it('S10 mirror riscritto dalla 1.0 con 2 sedute nuove e un fantasma → riconciliazione: +2, fantasma tolto', async () => {
    const a = await primoAvvio();
    const secondo = ambiente({ idb: a.idb, iniziale: a.storage.dati() });
    const { archivio } = await apri(secondo);
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });        // ora gym_v1 è il nostro mirror con la marca
    const o = JSON.parse(secondo.storage.getItem('gym_v1')!) as { sessioni: Record<string, unknown>[] };
    o.sessioni.push(chiusa('dalla-1.0-a', '2026-11-26'), chiusa('dalla-1.0-b', '2026-11-27'));
    o.sessioni.push(seduta({ id: 'fantasma-1.0', data: '2026-11-21', settimana: 6, giorno: 'B', scheda: 2, inizio: null, chiusa: false, esercizi: { 'dip-assistiti': [S(null, null, false)] } }) as unknown as Record<string, unknown>);
    secondo.storage.setItem('gym_v1', JSON.stringify(o));                   // la 1.0 tiene la marca vecchia
    const terzo = ambiente({ idb: a.idb, iniziale: secondo.storage.dati() });
    const { archivio: b, rapporto } = await apri(terzo);
    expect(rapporto.mirror).toBe('modificato-fuori');
    expect(rapporto.riconciliate).toBe(2);
    expect(b.stato.sessioni.filter((s) => s.id.startsWith('dalla-1.0'))).toHaveLength(2);
    expect(b.stato.sessioni.some((s) => s.id === 'fantasma-1.0')).toBe(false);
    expect(((await leggiStore(a.idb, 'snapshot')).bak_0 as Snapshot).motivo).toBe('pre-riconciliazione');
    // al terzo avvio il mirror è di nuovo il nostro: allineato
    expect((await apri(ambiente({ idb: a.idb, iniziale: terzo.storage.dati() }))).rapporto.mirror).toBe('allineato');
  });
  it('S10 la 1.0 aperta oggi solo per guardare: il suo fantasma di oggi non si «recupera» (bp-1 §6.3)', async () => {
    const a = await primoAvvio();
    const secondo = ambiente({ idb: a.idb, iniziale: a.storage.dati() });
    const { archivio } = await apri(secondo);
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });        // gym_v1 è il nostro mirror con la marca
    await quiete(archivio);
    const rev = archivio.meta.rev;
    // la 1.0 crea la seduta vuota di oggi al primo disegno (r.2259) e salva tutto, marca compresa
    const o = JSON.parse(secondo.storage.getItem('gym_v1')!) as { sessioni: Record<string, unknown>[]; scheda: unknown };
    const fantasma = { ...seduta({ id: OGGI_ID, data: '2026-11-25', settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [S(null, null, false), S(null, null, false)] } }), fine: null };
    o.sessioni.push(fantasma);
    o.scheda = { id: 2, giorni: [{ id: 'A', esercizi: [] }] };
    secondo.storage.setItem('gym_v1', JSON.stringify(o));
    const { archivio: b, rapporto } = await apri(ambiente({ idb: a.idb, iniziale: secondo.storage.dati() }));
    expect(rapporto.mirror).toBe('modificato-fuori');
    expect(rapporto.riconciliate).toBe(0);
    expect(b.stato.sessioni.some((s) => s.id === OGGI_ID)).toBe(false);
    expect(b.meta.rev).toBe(rev);                                           // nessun commit
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    // con una seduta vera della 1.0 accanto al fantasma: si recupera solo quella
    o.sessioni.push(chiusa('dalla-1.0-a', '2026-11-24'));
    secondo.storage.setItem('gym_v1', JSON.stringify(o));
    const { archivio: c, rapporto: r2 } = await apri(ambiente({ idb: a.idb, iniziale: secondo.storage.dati() }));
    expect(r2.riconciliate).toBe(1);
    expect(c.stato.sessioni.some((s) => s.id === OGGI_ID)).toBe(false);
    expect(c.stato.sessioni.some((s) => s.id === 'dalla-1.0-a')).toBe(true);
    // una seduta di oggi della 1.0 con «Inizia» premuto o con un valore scritto resta: è in corso (C-05)
    const iniziata = { ...fantasma, id: OGGI_ID + 'i', inizio: ADESSO - 60_000 };
    const scritta = { ...fantasma, id: OGGI_ID + 's', esercizi: { 'hack-squat': [S(20, null, false)] } };
    o.sessioni.push(iniziata, scritta);
    const terzo = ambiente({ idb: a.idb, iniziale: { ...secondo.storage.dati(), gym_v1: JSON.stringify(o) } });
    const { archivio: d } = await apri(terzo);
    expect(d.stato.sessioni.filter((s) => s.id.startsWith(OGGI_ID)).map((s) => s.id).sort()).toEqual([OGGI_ID + 'i', OGGI_ID + 's']);
  });
  it('S10 riconciliate conta solo le sedute AGGIUNTE (types.ts): una seduta aggiornata dalla 1.0 non è «recuperata»', async () => {
    const a = await primoAvvio();
    const secondo = ambiente({ idb: a.idb, iniziale: a.storage.dati() });
    const { archivio } = await apri(secondo);
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });
    const o = JSON.parse(secondo.storage.getItem('gym_v1')!) as { sessioni: { id: string; chiusa: boolean; esercizi: Record<string, unknown[]> }[] };
    const vecchia = o.sessioni.find((s) => s.chiusa && Object.keys(s.esercizi).length > 0)!;
    Object.values(vecchia.esercizi)[0]!.push(S(30, 5));                     // la 1.0 aggiunge una serie fatta
    o.sessioni.push(chiusa('dalla-1.0-a', '2026-11-26') as unknown as (typeof o.sessioni)[number]);
    secondo.storage.setItem('gym_v1', JSON.stringify(o));
    const { archivio: b, rapporto } = await apri(ambiente({ idb: a.idb, iniziale: secondo.storage.dati() }));
    expect(rapporto.mirror).toBe('modificato-fuori');
    expect(rapporto.riconciliate).toBe(1);
    expect(Object.values(b.stato.sessioni.find((s) => s.id === vecchia.id)!.esercizi)[0]).toHaveLength(Object.values(vecchia.esercizi)[0]!.length);
  });
  it('S11 stato IDB corrotto → ripristino dallo snapshot valido più recente', async () => {
    const a = await primoAvvio();
    const secondo = ambiente({ idb: a.idb, iniziale: a.storage.dati() });
    const { archivio } = await apri(secondo);
    expect(await archivio.creaSnapshot()).toEqual({ slot: 0 });
    secondo.ora.t += 60_000;
    await archivio.modifica('chiusura', (s) => { s.sessioni.push(seduta({ id: 'ultima', data: '2026-11-24', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-30, 8)] } })); });
    const { scriviStore } = await import('./fabbrica.ts');
    await scriviStore(a.idb, 'kv', { stato: 'rotto' });
    const { archivio: b, rapporto } = await apri(ambiente({ idb: a.idb }));      // senza mirror
    expect(b.stato.sessioni.some((s) => s.id === 'ultima')).toBe(true);          // lo snapshot «chiusura» è il più recente
    expect(rapporto.avvisi[0]).toMatch(/^Ripristinata la copia del \d\d\/\d\d\/\d\d/);
  });
  it('bonifica all\'avvio: un fantasma «di oggi» arrivato ieri si toglie con un commit bonifica senza snapshot', async () => {
    const ieri = istante('2026-11-24', '10:00');
    const testo = JSON.stringify(statoV3([chiusa('a', '2026-10-20'), seduta({ id: 'f', data: '2026-11-24', settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: {} })]));
    const a = ambiente({ iniziale: { gym_v1: testo }, ora: ieri });
    expect((await apri(a)).archivio.stato.sessioni).toHaveLength(2);
    expect(a.storage.getItem('gym_v1')).toBe(testo);                          // la migrazione non scrive il mirror
    const oggi = ambiente({ idb: a.idb, iniziale: a.storage.dati() });
    const { archivio, rapporto } = await apri(oggi);
    expect(rapporto.bonifica.rimosse).toBe(1);
    expect(archivio.stato.sessioni.map((s) => s.id)).toEqual(['a']);
    expect(archivio.meta.rev).toBe(2);
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    // il commit bonifica riscrive il mirror: la marca resta allineata alla rev su disco
    expect(JSON.parse(oggi.storage.getItem('gym_v1')!)).toMatchObject({ _ironhorse: { rev: 2 } });
    expect((JSON.parse(oggi.storage.getItem('gym_v1')!) as { sessioni: unknown[] }).sessioni).toHaveLength(1);
  });
});

describe('modalità degradate e vista trainer', () => {
  it('S12 IDB non disponibile → solo-mirror, scritture solo su gym_v1 (rev dalla marca + 1; senza marca da 1)', async () => {
    const f = { open: () => { throw new Error('no'); } } as unknown as IDBFactory;
    const a = ambiente({ iniziale: { gym_v1: testoTipico() }, idb: f });
    const { archivio, rapporto, eventi } = await apri(a);
    expect(archivio.modalita).toBe('solo-mirror');
    expect(rapporto.avvisi[0]).toMatch(/^Archivio del telefono non raggiungibile/);
    expect(archivio.kv).toBeNull();
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    const scritture = a.storage.chiamate.filter((c) => c.metodo === 'setItem');
    expect(scritture.map((c) => c.chiave)).toEqual(['gym_v1']);
    expect(JSON.parse(scritture[0]!.valore!)).toMatchObject({ _ironhorse: { rev: 2 } });
    await archivio.modifica('pref', (s) => { s.pref.geo = false; });
    expect(JSON.parse(a.storage.getItem('gym_v1')!)).toMatchObject({ _ironhorse: { rev: 3 } });
    expect(eventi.map((e) => e.tipo)).toEqual(['cambiato', 'cambiato']);
    await expect(archivio.creaSnapshot()).rejects.toMatchObject({ tipo: 'non-disponibile' });
  });
  describe('bp-1 §8.4: al ritorno di IDB vince il mirror scritto in solo-mirror', () => {
    const rotta = { open: () => { throw new Error('IDB giù'); } } as unknown as IDBFactory;
    const marca = (st: Storage): number => (JSON.parse(st.getItem('gym_v1')!) as { _ironhorse: { rev: number } })._ironhorse.rev;
    it('migrazione (gym_v1 senza marca), avvio senza IDB con una modifica, avvio con IDB → adottato', async () => {
      const a = ambiente({ iniziale: { gym_v1: testoTipico() } });
      expect((await apri(a)).archivio.meta.rev).toBe(1);
      const senza = await apri({ ...a, d: { ...a.d, idb: rotta } });
      expect(senza.archivio.modalita).toBe('solo-mirror');
      await senza.archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'scritto senza IDB'; });
      const con = await apri({ ...a, d: { ...a.d } });
      expect(con.rapporto.mirror).toBe('piu-nuovo-nostro');
      expect(con.archivio.stato.resoconti['1']).toBe('scritto senza IDB');
      expect(((await leggiStore(a.idb, 'kv')).stato as Stato).resoconti['1']).toBe('scritto senza IDB');
    });
    it('avvio → modifica → export e copia manuale (marca riallineata) → avvio senza IDB, una modifica → avvio con IDB', async () => {
      const a = ambiente({ iniziale: { gym_v1: testoTipico() } });
      const { archivio } = await apri(a);
      await archivio.modifica('pref', (s) => { s.pref.geo = false; });
      await archivio.aggiornaMeta({ ultimoExportIl: a.ora.t });
      expect(marca(a.storage)).toBe(((await leggiStore(a.idb, 'kv')).meta as Meta).rev);
      expect(await archivio.creaSnapshot()).toEqual({ slot: 0 });
      await quiete(archivio);
      expect(marca(a.storage)).toBe(((await leggiStore(a.idb, 'kv')).meta as Meta).rev);
      const senza = await apri({ ...a, d: { ...a.d, idb: rotta } });
      await senza.archivio.modifica('resoconto', (s) => { s.resoconti['1'] = 'scritto senza IDB'; });
      const con = await apri({ ...a, d: { ...a.d } });
      expect(con.rapporto.mirror).toBe('piu-nuovo-nostro');
      expect(con.archivio.stato.resoconti['1']).toBe('scritto senza IDB');
      expect(con.archivio.meta.ultimoExportIl).toBe(a.ora.t);                // il meta resta quello di IDB
      await con.archivio.modifica('pref', (s) => { s.pref.geo = true; });
      expect((JSON.parse(a.storage.getItem('gym_v1')!) as { resoconti: Record<string, string> }).resoconti['1']).toBe('scritto senza IDB');
    });
  });
  it('timeout di apertura → solo-mirror', async () => {
    const f = { open: () => ({}) } as unknown as IDBFactory;
    const a = ambiente({ idb: f, d: { timeoutMs: 20 } });
    expect((await apri(a)).archivio.modalita).toBe('solo-mirror');
  });
  it('S13 vista trainer: nessuna chiamata a indexedDB.open, nessuna lettura o scrittura di localStorage (INV-008)', async () => {
    const open = vi.fn();
    const a = ambiente({ idb: { open } as unknown as IDBFactory });
    const pubblicato: Stato = { ...statoVuoto(), sessioni: [chiusa('p', '2026-10-20') as never] };
    const { archivio, rapporto } = await apri(a, { solaLettura: pubblicato });
    expect(open).not.toHaveBeenCalled();
    expect(a.storage.chiamate).toEqual([]);
    expect(archivio.modalita).toBe('sola-lettura');
    expect(archivio.kv).toBeNull();
    expect(archivio.stato).toBe(pubblicato);
    expect(rapporto).toMatchObject({ modalita: 'sola-lettura', origine: 'sito' });
    // anche con idb e storage nulli, come la chiama P12 (§4.5)
    const nulli = ambiente({ d: { idb: null, storage: null } });
    expect((await apri(nulli, { solaLettura: pubblicato })).archivio.stato).toBe(pubblicato);
  });
});

describe('persistenza dello storage (bp-1 §11.5, INV-009)', () => {
  it('installata: persisted() falso → persist(); esito in meta, nessun commit apposta all\'avvio', async () => {
    const persisted = vi.fn(() => Promise.resolve(false)), persist = vi.fn(() => Promise.resolve(true));
    const a = ambiente({ d: { installata: true, persistenzaStorage: { persisted, persist } } });
    const { archivio } = await apri(a);
    await new Promise((r) => setImmediate(r));
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(archivio.meta.persistenza).toEqual({ chiestaIl: ADESSO, concessa: true });
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).persistenza).toBeNull();
    await archivio.modifica('pref', (s) => { s.pref.geo = true; });
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).persistenza).toEqual({ chiestaIl: ADESSO, concessa: true });
  });
  it('errori di persisted()/persist() ignorati (annotati): l\'avvio non si ferma', async () => {
    const ps = { persisted: () => Promise.reject(new Error('negato')), persist: () => Promise.reject(new Error('negato')) };
    const { archivio } = await apri(ambiente({ d: { installata: true, persistenzaStorage: ps } }));
    await new Promise((r) => setImmediate(r));
    expect(archivio.modalita).toBe('idb');
    expect(archivio.meta.persistenza).toBeNull();
  });
  it('non installata: niente all\'avvio; persist() dopo la prima chiusura; negata → non prima di 7 giorni', async () => {
    const persisted = vi.fn(() => Promise.resolve(false)), persist = vi.fn(() => Promise.resolve(false));
    const a = ambiente({ d: { installata: false, persistenzaStorage: { persisted, persist } } });
    const { archivio } = await apri(a);
    expect(persist).not.toHaveBeenCalled();
    await archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('c', '2026-11-25') as never); });
    await quiete(archivio);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(archivio.meta.persistenza).toEqual({ chiestaIl: ADESSO, concessa: false });
    a.ora.t += 864e5;
    await archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('d', '2026-11-26') as never); });
    expect(persist).toHaveBeenCalledTimes(1);
    a.ora.t += 7 * 864e5;
    await archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('e', '2026-12-03') as never); });
    expect(persist).toHaveBeenCalledTimes(2);
  });
});
