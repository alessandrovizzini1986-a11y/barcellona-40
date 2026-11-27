// Azzeramenti (bp-1 §14.3, §18 Z1–Z2): INV-207, 209, 210, 211, N-05, N-10 (pre e post nella stessa transazione).
import { describe, expect, it, vi } from 'vitest';
import { azzera, statoAzzeratoStorico, statoAzzeratoTutto } from '../../src/persistenza/azzera.ts';
import { statoVuoto } from '../../src/persistenza/avvio.ts';
import type { Meta, Sessione, Snapshot, Stato } from '../../src/types.ts';
import { S, seduta, statoV3 } from '../fabbrica/sintetico.ts';
import { ambiente, apri, guastaCommit, leggiStore, spiaTransazioni, statoV3Tipico } from './fabbrica.ts';

async function avviato(): Promise<Awaited<ReturnType<typeof apri>> & ReturnType<typeof ambiente>> {
  const a = ambiente({ iniziale: { gym_v1: JSON.stringify(statoV3Tipico()), gym_voce: '{"lvl":"media"}', gym_tut_v1: '1', gym_timer_v1: '{"fine":1}' } });
  return { ...a, ...(await apri(a)) };
}

describe('stati azzerati', () => {
  it('storico: sessioni vuote; luoghi, pref, resoconti, note restano', () => {
    const s: Stato = { ...statoVuoto(), sessioni: [{ id: 'x' } as never], luoghi: [{ id: 'l', nome: 'P' }], pref: { geo: true }, resoconti: { '1': 'r' }, note: { a: 1 } };
    expect(statoAzzeratoStorico(s)).toEqual({ ...s, sessioni: [] });
    expect(s.sessioni).toHaveLength(1);
  });
  it('tutto: statoVuoto()', () => {
    expect(statoAzzeratoTutto()).toEqual(statoVuoto());
  });
});

describe('azzera()', () => {
  it('Z1 azzera storico → sedute vuote, noAutoRipristino, gym_noauto=1, snapshot pre e post, store legacy intatto', async () => {
    const a = await avviato();
    const legacy = await leggiStore(a.idb, 'legacy');
    const luoghi = structuredClone(a.archivio.stato.luoghi);
    const scarica = vi.fn(() => Promise.resolve(true));
    expect(await azzera(a.archivio, 'storico', { scaricaBackup: scarica, storage: a.storage })).toBe('fatto');
    expect(scarica).toHaveBeenCalledTimes(1);
    expect(a.archivio.stato.sessioni).toEqual([]);
    expect(a.archivio.stato.luoghi).toEqual(luoghi);
    expect(a.archivio.stato.pref).toEqual({ geo: true });
    expect(a.archivio.meta.noAutoRipristino).toBe(true);
    expect(((await leggiStore(a.idb, 'kv')).meta as Meta).noAutoRipristino).toBe(true);
    expect(a.storage.getItem('gym_noauto')).toBe('1');
    const snap = await leggiStore(a.idb, 'snapshot') as Record<string, Snapshot>;
    expect(Object.values(snap).map((s) => s.motivo).sort()).toEqual(['post-azzeramento', 'pre-azzeramento']);
    expect(await leggiStore(a.idb, 'legacy')).toEqual(legacy);
    expect(a.eventi.filter((e) => e.tipo === 'cambiato')).toEqual([{ tipo: 'cambiato', motivo: 'azzera-storico', struttura: true, gen: a.archivio.gen }]);
  });
  it('pre e post nella stessa transazione; il post non sovrascrive il pre', async () => {
    const a = await avviato();
    const log = spiaTransazioni();
    await azzera(a.archivio, 'tutto', { scaricaBackup: () => Promise.resolve(true), storage: a.storage });
    const scritture = log.filter((l) => l.modo === 'readwrite');
    expect(scritture).toHaveLength(1);
    expect(scritture[0]).toMatchObject({ stores: ['kv', 'snapshot'], durability: 'strict' });
    const snap = await leggiStore(a.idb, 'snapshot') as Record<string, Snapshot>;
    expect(snap.bak_0).toMatchObject({ slot: 0, motivo: 'pre-azzeramento', chiuse: 20 });
    expect(snap.bak_1).toMatchObject({ slot: 1, motivo: 'post-azzeramento', chiuse: 0 });
    expect(snap.bak_0?.stato.sessioni).toHaveLength(21);
    expect(a.archivio.meta.anelli.slice(0, 2).map((x) => x?.motivo)).toEqual(['pre-azzeramento', 'post-azzeramento']);
  });
  it('C-07 due azzeramenti di fila con l\'anello pieno: il post del secondo non prende lo slot del pre appena scritto', async () => {
    const chiusa = (id: string, data: string): Sessione => seduta({ id, data, settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(15, 6), S(15, 6)] } });
    const a = ambiente({ iniziale: { gym_v1: JSON.stringify(statoV3([chiusa('c1', '2026-11-03'), chiusa('c2', '2026-11-05')], { luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }] })) } });
    const { archivio } = await apri(a);
    for (let i = 0; i < 4; i++) {
      a.ora.t += 3600e3;
      await archivio.modifica('chiusura', (s) => { s.sessioni.push(chiusa('x' + String(i), '2026-11-1' + String(i))); });
    }
    const ok = (): Promise<boolean> => Promise.resolve(true);
    a.ora.t += 3600e3;
    expect(await azzera(archivio, 'storico', { scaricaBackup: ok, storage: a.storage })).toBe('fatto');
    // anello pieno: 4 chiusure e il post-azzeramento, l'unico con 0 chiuse
    expect(archivio.meta.anelli.map((x) => x?.chiuse).sort()).toEqual([0, 3, 4, 5, 6]);
    a.ora.t += 3600e3;
    await archivio.modifica('serie-fatta', (s) => {
      s.sessioni.push(seduta({ id: 'aperta', data: '2026-11-25', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, inizio: a.ora.t, esercizi: { 'hack-squat': [S(30, 6)] } }));
    });
    a.ora.t += 3600e3;
    expect(await azzera(archivio, 'tutto', { scaricaBackup: ok, storage: a.storage })).toBe('fatto');
    const snap = await leggiStore(a.idb, 'snapshot') as Record<string, Snapshot>;
    const pre = Object.values(snap).filter((x) => x.motivo === 'pre-azzeramento' && x.stato.sessioni.some((y) => y.id === 'aperta'));
    expect(pre).toHaveLength(1);
    expect(pre[0]?.stato.luoghi).toEqual([{ id: 'l1', nome: 'Palestra Prova 1' }]);
    const motivi = archivio.meta.anelli.map((x) => x?.motivo);
    expect(motivi.filter((m) => m === 'pre-azzeramento')).toHaveLength(1);
    expect(motivi.filter((m) => m === 'post-azzeramento')).toHaveLength(1);
    // il custode (6 chiuse) resta
    expect(archivio.meta.anelli.some((x) => x?.chiuse === 6)).toBe(true);
    expect(archivio.meta.anelli.map((x) => x?.slot)).toEqual([0, 1, 2, 3, 4]);
  });
  it('Z2 azzera tutto → statoVuoto, nessuna eccezione (regressione D1/INV-210), copia ripristinabile', async () => {
    const a = await avviato();
    expect(await azzera(a.archivio, 'tutto', { scaricaBackup: () => Promise.resolve(true), storage: a.storage })).toBe('fatto');
    expect(a.archivio.stato).toEqual(statoVuoto());
    expect(JSON.parse(a.storage.getItem('gym_v1')!)).toMatchObject({ v: 3, sessioni: [], scheda: { id: 2, giorni: [] } });
    const pre = await a.archivio.leggiSnapshot(0);
    expect(pre?.motivo).toBe('pre-azzeramento');
    await a.archivio.sostituisci(pre!.stato, 'ripristino-snapshot');
    expect(a.archivio.stato.sessioni).toHaveLength(21);
  });
  it('INV-211: gym_voce, gym_tut_v1, gym_v1_bak e gym_timer_v1 non si toccano (il timer lo ferma la UI)', async () => {
    const a = await avviato();
    await azzera(a.archivio, 'tutto', { scaricaBackup: () => Promise.resolve(true), storage: a.storage });
    expect(a.storage.getItem('gym_voce')).toBe('{"lvl":"media"}');
    expect(a.storage.getItem('gym_tut_v1')).toBe('1');
    expect(a.storage.getItem('gym_timer_v1')).toBe('{"fine":1}');
    expect(a.storage.chiamate.filter((c) => c.metodo === 'removeItem' || c.metodo === 'clear')).toEqual([]);
  });
  it('N-05 backup automatico fallito (false o eccezione) → nulla cambia', async () => {
    for (const scaricaBackup of [() => Promise.resolve(false), () => Promise.reject(new Error('download negato'))]) {
      const a = await avviato();
      const prima = structuredClone(a.archivio.stato), rev = a.archivio.meta.rev;
      expect(await azzera(a.archivio, 'storico', { scaricaBackup, storage: a.storage })).toBe('backup-fallito');
      expect(a.archivio.stato).toEqual(prima);
      expect(a.archivio.meta.rev).toBe(rev);
      expect(a.storage.getItem('gym_noauto')).toBeNull();
      expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    }
  });
  it('commit fallito → l\'errore arriva al chiamante, nulla cambia e gym_noauto non si scrive', async () => {
    const a = await avviato();
    const prima = structuredClone(a.archivio.stato);
    guastaCommit('QuotaExceededError');
    await expect(azzera(a.archivio, 'storico', { scaricaBackup: () => Promise.resolve(true), storage: a.storage })).rejects.toMatchObject({ tipo: 'quota' });
    expect(a.archivio.stato).toEqual(prima);
    expect(a.storage.getItem('gym_noauto')).toBeNull();
  });
});
