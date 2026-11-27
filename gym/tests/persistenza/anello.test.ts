// Anello bak_0..bak_4 (bp-1 §9, §18 R1–R10): funzione pura più integrazione con l'archivio. INV-006 (D-37).
import { describe, expect, it, vi } from 'vitest';
import { contaChiuse, scegliSlot } from '../../src/persistenza/anello.ts';
import type { InfoSlot, MotivoSnapshot, Sessione, Snapshot, Stato } from '../../src/types.ts';
import { S, istante, seduta, stato } from '../fabbrica/sintetico.ts';
import { ambiente, apri, guastaCommit, leggiStore, quiete, scriviStore } from './fabbrica.ts';

const info = (slot: number, il: number, chiuse: number, firma = 'f' + String(slot)): InfoSlot =>
  ({ slot, il, motivo: 'chiusura', rev: 1, chiuse, serieFatte: chiuse, firma, app: 'prova' });
const chiusa = (n: number): Sessione => seduta({ id: 'c' + String(n), data: '2026-10-' + String(13 + n).padStart(2, '0'), settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] } });
const conChiuse = (n: number): Stato => stato(Array.from({ length: n }, (_, i) => chiusa(i)));

describe('scegliSlot (bp-1 §9.2)', () => {
  it('R1 slot vuoti riempiti in ordine', () => {
    expect(scegliSlot([null, null, null, null, null], { chiuse: 1, firma: 'a' }, false)).toEqual({ slot: 0 });
    expect(scegliSlot([info(0, 1, 1), null, null, null, null], { chiuse: 1, firma: 'a' }, false)).toEqual({ slot: 1 });
    expect(scegliSlot([info(0, 1, 1)], { chiuse: 1, firma: 'a' }, false)).toEqual({ slot: 1 });   // anelli corti: il resto è vuoto
  });
  it('R2 crescita normale → sovrascrive il più vecchio', () => {
    const pieni = [info(0, 50, 5), info(1, 10, 3), info(2, 30, 4), info(3, 40, 5), info(4, 20, 4)];
    expect(scegliSlot(pieni, { chiuse: 6, firma: 'n' }, false)).toEqual({ slot: 1 });
  });
  it('R3 stessa firma → duplicato', () => {
    expect(scegliSlot([info(0, 1, 1, 'uguale'), null, null, null, null], { chiuse: 9, firma: 'uguale' }, true)).toEqual({ salta: 'duplicato' });
  });
  it('R4 meno chiuse di tutti gli slot → calo', () => {
    const pieni = [0, 1, 2, 3, 4].map((i) => info(i, i, 10));
    expect(scegliSlot(pieni, { chiuse: 3, firma: 'n' }, false)).toEqual({ salta: 'calo' });
  });
  it('R5 con consentiCalo → il più vecchio non custode; il custode resta', () => {
    const pieni = [info(0, 1, 20), info(1, 2, 10), info(2, 3, 10), info(3, 4, 12), info(4, 5, 11)];
    expect(scegliSlot(pieni, { chiuse: 0, firma: 'n' }, true)).toEqual({ slot: 1 });
    // custode a pari merito: il più recente
    const pari = [info(0, 1, 20), info(1, 2, 20), info(2, 3, 5), info(3, 4, 5), info(4, 5, 5)];
    expect(scegliSlot(pari, { chiuse: 0, firma: 'n' }, true)).toEqual({ slot: 0 });
  });
  it('R6 azzeramento → 3 chiusure: la vita nuova ruota su un solo slot, 4 copie vecchie intatte', () => {
    let anelli: (InfoSlot | null)[] = [0, 1, 2, 3, 4].map((i) => info(i, 100 + i, 20 + i));
    const post = scegliSlot(anelli, { chiuse: 0, firma: 'post' }, true);
    expect(post).toEqual({ slot: 0 });
    anelli = anelli.map((a, i) => (i === 0 ? info(0, 200, 0, 'post') : a));
    for (let k = 1; k <= 3; k++) {
      const s = scegliSlot(anelli, { chiuse: k, firma: 'vita' + String(k) }, false);
      expect(s).toEqual({ slot: 0 });
      anelli = anelli.map((a, i) => (i === 0 ? info(0, 200 + k, k, 'vita' + String(k)) : a));
    }
    expect(anelli.slice(1).map((a) => a?.chiuse)).toEqual([21, 22, 23, 24]);
  });
  it('C-07 slot esclusi (il «pre» dello stesso commit): mai restituiti, ma contano per duplicato e custode', () => {
    // il pre (0 chiuse) è finito nello slot 4, l'unico con chiuse <= 0: il post (0 chiuse) non lo riprende
    const anelli = [info(0, 1, 3), info(1, 2, 4), info(2, 3, 5), info(3, 4, 6), info(4, 100, 0, 'pre')];
    expect(scegliSlot(anelli, { chiuse: 0, firma: 'post' }, true)).toEqual({ slot: 4 });            // senza esclusi: il difetto
    expect(scegliSlot(anelli, { chiuse: 0, firma: 'post' }, true, [4])).toEqual({ slot: 0 });       // il più vecchio non custode
    expect(scegliSlot(anelli, { chiuse: 0, firma: 'post' }, false, [4])).toEqual({ salta: 'calo' }); // senza consenso: salta il post
    expect(scegliSlot(anelli, { chiuse: 0, firma: 'pre' }, true, [4])).toEqual({ salta: 'duplicato' });
    // il custode resta protetto anche quando l'escluso è un altro slot
    const conCustode = [info(0, 1, 9), info(1, 2, 2), info(2, 3, 2), info(3, 4, 2), info(4, 100, 0, 'pre')];
    expect(scegliSlot(conCustode, { chiuse: 0, firma: 'post' }, true, [4])).toEqual({ slot: 1 });
    // uno slot vuoto escluso non si sceglie come vuoto
    expect(scegliSlot([null, null, null, null, null], { chiuse: 0, firma: 'post' }, true, [0])).toEqual({ slot: 1 });
  });
});

describe('contaChiuse', () => {
  it('chiuse = chiuse con almeno una serie fatta', () => {
    const vuota = seduta({ id: 'v', data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: { x: [S(1, 1, false)] } });
    const aperta = { ...chiusa(5), id: 'a', chiusa: false };
    expect(contaChiuse(stato([chiusa(1), chiusa(2), vuota, aperta]))).toEqual({ chiuse: 2, serieFatte: 2 });
  });
});

describe('anello con l\'archivio (integrazione)', () => {
  const aperta = (data: string): Sessione => seduta({ id: 'oggi', data, settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [S(10, 6, false)] } });
  async function conStato(s: Stato, ora = istante('2026-11-25', '18:00')): Promise<ReturnType<typeof ambiente>> {
    const a = ambiente({ ora });
    await scriviStore(a.idb, 'kv', { stato: s, meta: { schema: 4, rev: 1, creatoIl: 1.7e12, aggiornatoIl: 1.7e12, origine: 'nuovo', noAutoRipristino: false, anelli: [null, null, null, null, null], registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [], firmaMirrorAdottato: null } });
    return a;
  }
  it('R7 chiusura di una seduta → snapshot «chiusura» (post) nella stessa transazione del commit', async () => {
    const a = await conStato(stato([chiusa(1), aperta('2026-11-25')]));
    const { archivio } = await apri(a);
    await archivio.modifica('serie-fatta', (s) => { s.sessioni.find((x) => x.id === 'oggi')!.esercizi['hack-squat']![0]!.fatta = true; });
    const p = archivio.modifica('chiusura', (s) => { const x = s.sessioni.find((y) => y.id === 'oggi')!; x.chiusa = true; x.fine = a.ora.t; });
    await p;
    const snap = await leggiStore(a.idb, 'snapshot');
    const v = snap.bak_0 as Snapshot;
    expect(v.motivo).toBe<MotivoSnapshot>('chiusura');
    expect(v.chiuse).toBe(2);
    expect(v.stato.sessioni.find((x) => x.id === 'oggi')?.chiusa).toBe(true);
    expect(archivio.meta.anelli[0]).toMatchObject({ slot: 0, motivo: 'chiusura', chiuse: 2, rev: archivio.meta.rev });
    expect((await leggiStore(a.idb, 'kv')).meta).toMatchObject({ rev: archivio.meta.rev, anelli: archivio.meta.anelli });
  });
  it('R8 import → snapshot «pre-import» con lo stato precedente', async () => {
    const a = await conStato(conChiuse(3));
    const { archivio } = await apri(a);
    const prima = structuredClone(archivio.stato);
    await archivio.sostituisci(conChiuse(5), 'import');
    const v = (await leggiStore(a.idb, 'snapshot')).bak_0 as Snapshot;
    expect(v.motivo).toBe('pre-import');
    expect(v.stato).toEqual(prima);
    expect(Object.keys(await leggiStore(a.idb, 'snapshot'))).toEqual(['bak_0']);   // senza calo niente «post»
  });
  it('R9 avvio normale → nessuno snapshot scritto', async () => {
    const a = await conStato(conChiuse(3));
    await apri(a);
    await apri(a);
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
  });
  it('R4 integrazione: creaSnapshot con meno chiuse di tutte le copie → calo, niente scritto, avviso', async () => {
    const a = await conStato(conChiuse(1));
    const { archivio, eventi } = await apri(a);
    const anelli = [0, 1, 2, 3, 4].map((i) => info(i, i, 10));
    await scriviStore(a.idb, 'kv', { stato: conChiuse(1), meta: { ...archivio.meta, anelli } });
    const { archivio: b, eventi: ev2 } = await apri(a);
    const rev = b.meta.rev;
    expect(await b.creaSnapshot()).toEqual({ salta: 'calo' });
    expect(b.meta.rev).toBe(rev);
    expect(await leggiStore(a.idb, 'snapshot')).toEqual({});
    expect(ev2.some((e) => e.tipo === 'avviso' && e.testo.startsWith('Copia di sicurezza non aggiornata'))).toBe(true);
    expect(await b.creaSnapshot({ consentiCalo: true })).toEqual({ slot: 0 });
    expect(eventi).toEqual([]);
    await quiete(b);
  });
  it('R4 con il commit che fallisce: niente avviso di calo né righe di registro; arrivano solo col commit riuscito (C-07)', async () => {
    const a = await conStato(conChiuse(1));
    const { archivio } = await apri(a);
    await scriviStore(a.idb, 'kv', { stato: conChiuse(1), meta: { ...archivio.meta, anelli: [0, 1, 2, 3, 4].map((i) => info(i, i, 10)) } });
    const { archivio: b, eventi } = await apri(a);
    const calo = (): number => eventi.filter((e) => e.tipo === 'avviso' && e.testo.startsWith('Copia di sicurezza non aggiornata')).length;
    const righe = (): string[] => b.meta.registro.filter((v) => v.tipo === 'snapshot' || v.tipo === 'import').flatMap((v) => v.righe);
    guastaCommit('QuotaExceededError', 1);
    await expect(b.sostituisci(conChiuse(2), 'import')).rejects.toMatchObject({ tipo: 'quota' });
    vi.restoreAllMocks();
    expect(calo()).toBe(0);
    expect(righe()).toEqual([]);
    await b.sostituisci(conChiuse(2), 'import');
    expect(calo()).toBe(1);
    const attese = ['Copia «pre-import» non scritta: meno sedute chiuse (1) di tutte le copie.', 'import: 1 → 2 sedute chiuse.'];
    expect(righe()).toEqual(attese);
    expect(((await leggiStore(a.idb, 'kv')).meta as { registro: { righe: string[] }[] }).registro.slice(-2).flatMap((v) => v.righe)).toEqual(attese);
  });
  it('R10 snapshot rivalidato in lettura; uno corrotto a mano vale come assente; il ripristino d\'emergenza lo salta', async () => {
    const a = await conStato(conChiuse(2));
    const { archivio } = await apri(a);
    expect(await archivio.creaSnapshot()).toEqual({ slot: 0 });
    expect((await archivio.leggiSnapshot(0))?.stato.sessioni).toHaveLength(2);
    const buono = (await leggiStore(a.idb, 'snapshot')).bak_0 as Snapshot;
    await scriviStore(a.idb, 'snapshot', { bak_1: { ...buono, slot: 1, il: buono.il + 10, stato: { v: 4, sessioni: 'rotto' } } });
    expect(await archivio.leggiSnapshot(1)).toBeNull();
    expect(await archivio.leggiSnapshot(3)).toBeNull();
    // stato IDB rotto: si riparte dallo snapshot valido più recente, saltando quello corrotto
    await scriviStore(a.idb, 'kv', { stato: { v: 4, sessioni: 'rotte' } });
    const { archivio: b, rapporto } = await apri(ambiente({ idb: a.idb }));
    expect(b.stato.sessioni).toHaveLength(2);
    expect(rapporto.avvisi.some((t) => t.startsWith('Ripristinata la copia del'))).toBe(true);
    const legacy = await leggiStore(a.idb, 'legacy');
    expect(Object.keys(legacy).some((k) => k.startsWith('stato-illeggibile-'))).toBe(true);
  });
});
