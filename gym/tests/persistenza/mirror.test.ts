// Mirror gym_v1 compatibile con la 1.0 (bp-1 §10, §18 X1–X6; D-37, C-25). INV-004, 005, 006 (sostituita da D-37), 007, 211.
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { azzera } from '../../src/persistenza/azzera.ts';
import { fnv1a } from '../../src/persistenza/firma.ts';
import { applicaPiano, pianificaImport, preparaImport } from '../../src/persistenza/importa.ts';
import { CHIAVE_MIRROR, aFormatoV3, leggiMirror, scriviMirror, valutaMirror } from '../../src/persistenza/mirror.ts';
import { migraAV4 } from '../../src/persistenza/migrazioni.ts';
import { validaStato } from '../../src/persistenza/valida.ts';
import type { Meta, Stato } from '../../src/types.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';
import { ADESSO, ambiente, apri, statoV3Tipico } from './fabbrica.ts';

const st = (): Stato => ({
  ...stato([
    seduta({ data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(-2.5, 8)] } }),
    { ...seduta({ data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }), ancora: 1.762e12 },
  ]),
  resoconti: { '1': 'resoconto uno', '2': 'resoconto due' },
  quarantena: [{ tipo: 'sessione', motivi: ['rotta'], grezzo: { x: 1 }, sorgente: 'prova' }],
  legacy: { schedaV1: { a: 1 } },
});
const meta = (o: Partial<Meta> = {}): Meta => ({
  schema: 4, rev: 5, creatoIl: 1, aggiornatoIl: 1, origine: 'nuovo', noAutoRipristino: false, anelli: [null, null, null, null, null],
  registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [], firmaMirrorAdottato: null, ...o,
});

/** carica() della 1.0 (r.1589–1614), copiata come riferimento; toast e setTimeout tolti, uid fisso. */
function caricaV1(localStorage: Pick<Storage, 'getItem'>): Record<string, unknown> {
  const K_DATI = 'gym_v1', K_BAK = 'gym_v1_bak';
  const uid = (): string => 'uid';
  const statoVuoto = (): Record<string, unknown> => ({ v: 3, sessioni: [], luoghi: [], pref: { geo: null }, note: {}, resoconto: '' });
  /* eslint-disable */
  let g: any = null;
  try { g = JSON.parse(localStorage.getItem(K_DATI) || 'null'); } catch (e) { g = null; }
  if (!g || !Array.isArray(g.sessioni)) {
    try { const bak = JSON.parse(localStorage.getItem(K_BAK) || 'null'); if (bak && Array.isArray(bak.sessioni)) g = bak; } catch (e) { g = g; }
  }
  if (!g || !g.scheda || !Array.isArray(g.sessioni)) {
    try {
      const old = JSON.parse(localStorage.getItem('palestra_dati_v1') || 'null');
      if (old && Array.isArray(old.sessioni)) {
        g = statoVuoto();
        g.sessioni = old.sessioni.map((s: any) => ({ id: s.id || uid(), data: s.data, giorno: 'A', chiusa: !!s.chiusa, esercizi: s.esercizi || {} }));
      }
    } catch (e) { g = g; }
  }
  if (!g || !Array.isArray(g.sessioni)) g = statoVuoto();
  if (!Array.isArray(g.luoghi)) g.luoghi = [];
  if (!g.pref) g.pref = { geo: null };
  if (!g.note) g.note = {};
  if (typeof g.resoconto !== 'string') g.resoconto = '';
  delete g.scheda;
  return g;
  /* eslint-enable */
}

describe('aFormatoV3 e scriviMirror (bp-1 §10.1)', () => {
  it('X1 v:3, scheda stub, resoconto e resoconti, niente quarantena, legacy e campi v4 conservati', () => {
    const v3 = aFormatoV3(st(), 2);
    expect(v3).toMatchObject({ v: 3, scheda: { id: 2, giorni: [] }, resoconto: 'resoconto uno', resoconti: { '1': 'resoconto uno', '2': 'resoconto due' }, legacy: { schedaV1: { a: 1 } } });
    expect('quarantena' in v3).toBe(false);
    expect((v3.sessioni as Record<string, unknown>[])[1]!.ancora).toBe(1.762e12);
    expect(aFormatoV3({ ...st(), resoconti: {} }, 1).resoconto).toBe('');
  });
  it('marca _ironhorse {schema, rev, firma del corpo, scrittoIl}', () => {
    const mem = creaStorageFinto();
    const r = scriviMirror(mem, st(), 7, ADESSO, 2);
    expect(r.esito).toBe('ok');
    const testo = mem.getItem(CHIAVE_MIRROR)!;
    expect(r).toEqual({ esito: 'ok', byte: testo.length });
    const o = JSON.parse(testo) as Record<string, unknown>;
    const corpo = { ...o };
    delete corpo._ironhorse;
    expect(o._ironhorse).toEqual({ schema: 4, rev: 7, firma: fnv1a(JSON.stringify(corpo)), scrittoIl: ADESSO });
  });
  it('X2 la carica() della 1.0 accetta il mirror e NON prende palestra_dati_v1 anche se c\'è (regressione D2, INV-007)', () => {
    const mem = creaStorageFinto({ palestra_dati_v1: JSON.stringify({ sessioni: [{ id: 'esca', data: '2026-01-01', chiusa: true, esercizi: {} }] }) });
    scriviMirror(mem, st(), 1, ADESSO, 2);
    const g = caricaV1(mem);
    expect((g.sessioni as { id: string }[]).map((s) => s.id)).toEqual(st().sessioni.map((s) => s.id));
    expect(g.resoconto).toBe('resoconto uno');
    expect(g._ironhorse).toBeDefined();                                  // la 1.0 tiene la marca come campo sconosciuto
    // stesso giro con lo stato vuoto dopo «Azzera tutto»: lo stub di scheda c'è sempre (INV-210)
    scriviMirror(mem, { ...stato([]) }, 2, ADESSO, 2);
    expect(caricaV1(mem).sessioni).toEqual([]);
  });
  it('X4 JSON.stringify(JSON.parse(s)) === s con chiavi numeriche, decimali, negativi', () => {
    const mem = creaStorageFinto();
    scriviMirror(mem, { ...st(), resoconti: { '10': 'a', '2': 'b', '1': 'c' } }, 1, ADESSO, 2);
    const s = mem.getItem(CHIAVE_MIRROR)!;
    expect(JSON.stringify(JSON.parse(s))).toBe(s);
    const l = leggiMirror(mem);
    expect(l.firmaCalcolata).toBe(l.marca?.firma);
  });
  it('X5 quota piena (Storage che lancia) → esito quota, nessuna eccezione', () => {
    const mem = creaStorageFinto({}, { quota: 10 });
    expect(scriviMirror(mem, st(), 1, ADESSO, 2)).toMatchObject({ esito: 'quota' });
    const rotto = { setItem: () => { throw new Error('altro'); } } as unknown as Storage;
    expect(scriviMirror(rotto, st(), 1, ADESSO, 2)).toEqual({ esito: 'errore', messaggio: 'altro' });
  });
});

describe('leggiMirror e valutaMirror (bp-1 §10.2)', () => {
  it('X3 allineato, piu-nuovo-nostro, modificato-fuori, assente, illeggibile', () => {
    const mem = creaStorageFinto();
    expect(valutaMirror(leggiMirror(mem), meta())).toBe('assente');
    mem.setItem('gym_v1', '{rotto');
    expect(leggiMirror(mem).erroreParse).not.toBeNull();
    expect(valutaMirror(leggiMirror(mem), meta())).toBe('illeggibile');
    mem.setItem('gym_v1', '[1,2]');
    expect(valutaMirror(leggiMirror(mem), meta())).toBe('illeggibile');
    scriviMirror(mem, st(), 5, ADESSO, 2);
    expect(valutaMirror(leggiMirror(mem), meta({ rev: 5 }))).toBe('allineato');
    expect(valutaMirror(leggiMirror(mem), meta({ rev: 9 }))).toBe('allineato');
    expect(valutaMirror(leggiMirror(mem), meta({ rev: 4 }))).toBe('piu-nuovo-nostro');
    // la 1.0 riscrive il corpo e tiene la marca come campo sconosciuto → firma diversa
    const o = JSON.parse(mem.getItem('gym_v1')!) as { sessioni: unknown[] };
    o.sessioni.push({ id: 'nuova-1.0' });
    mem.setItem('gym_v1', JSON.stringify(o));
    expect(valutaMirror(leggiMirror(mem), meta({ rev: 5 }))).toBe('modificato-fuori');
  });
  it('senza marca: allineato solo con la firma adottata alla migrazione (bp-1 §11.2 punto 6)', () => {
    const mem = creaStorageFinto({ gym_v1: JSON.stringify(statoV3Tipico()) });
    const l = leggiMirror(mem);
    expect(l.marca).toBeNull();
    expect(valutaMirror(l, meta())).toBe('modificato-fuori');
    expect(valutaMirror(l, meta({ firmaMirrorAdottato: l.firmaCalcolata }))).toBe('allineato');
  });
  it('M7 di ritorno: mirror → migraAV4 → validaStato = stato senza quarantena', () => {
    const mem = creaStorageFinto();
    scriviMirror(mem, st(), 1, ADESSO, 2);
    const l = leggiMirror(mem);
    const v = validaStato(migraAV4(l.oggetto!, 'stato-v3', catalogo).stato, 'gym_v1').stato;
    expect(v).toEqual({ ...st(), quarantena: [] });
  });
});

describe('X6, C-25: le vecchie chiavi della 1.0 non si scrivono né si cancellano (D-37, INV-004, INV-211)', () => {
  it('gym_v1_bak byte per byte dopo avvio, 20 modifiche, import, azzeramento e ripristino; palestra_dati_v1 mai toccata', async () => {
    const bak = JSON.stringify(statoV3Tipico()) + ' ';                    // spazio finale: si vede anche una riscrittura «uguale»
    const bozza = JSON.stringify({ sessioni: [{ id: 'vecchia', data: '2026-08-20', chiusa: true, esercizi: {} }] });
    const a = ambiente({ iniziale: { gym_v1: JSON.stringify(statoV3Tipico()), gym_v1_bak: bak, palestra_dati_v1: bozza, gym_voce: '{"lvl":"bassa"}', gym_tut_v1: '1' } });
    const { archivio } = await apri(a);
    const ctxOggi = '2026-11-25';
    const promesse: Promise<void>[] = [];
    for (let i = 0; i < 20; i++) {
      promesse.push(archivio.modifica(i % 2 ? 'serie-valore' : 'serie-fatta', (s) => {
        let x = s.sessioni.find((q) => q.id === 'oggi');
        if (!x) { x = seduta({ id: 'oggi', data: ctxOggi, settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [] } }); s.sessioni.push(x); }
        x.esercizi['hack-squat']!.push(S(10 + i, 6, i % 2 === 0));
      }));
    }
    await archivio.flush();
    await Promise.all(promesse);
    const e = await preparaImport({ tipo: 'file', nome: 'b.json', testo: JSON.stringify(statoV3Tipico()) }, { cat: catalogo, adesso: ADESSO, decifra: () => Promise.reject(new Error('no')) });
    if (e.esito !== 'pronto') throw new Error('import');
    const piano = pianificaImport(archivio.stato, e.preparato.stato, 'unisci', ADESSO);
    await archivio.sostituisci(applicaPiano(archivio.stato, e.preparato.stato, piano), 'import');
    expect(await azzera(archivio, 'storico', { scaricaBackup: () => Promise.resolve(true), storage: a.storage })).toBe('fatto');
    expect(archivio.stato.sessioni).toEqual([]);
    const pre = archivio.meta.anelli.find((x) => x !== null && x.chiuse > 0);   // il «pre-azzeramento» è un doppione del «pre-import»
    const copia = await archivio.leggiSnapshot(pre!.slot);
    await archivio.sostituisci(copia!.stato, 'ripristino-snapshot');
    expect(archivio.stato.sessioni.length).toBeGreaterThan(0);
    // e un secondo avvio, sullo stesso localStorage
    await apri({ ...a, d: { ...a.d } });
    expect(a.storage.getItem('gym_v1_bak')).toBe(bak);
    expect(a.storage.getItem('palestra_dati_v1')).toBe(bozza);
    expect(a.storage.getItem('gym_voce')).toBe('{"lvl":"bassa"}');
    expect(a.storage.getItem('gym_tut_v1')).toBe('1');
    const toccate = a.storage.chiamate.filter((c) => c.metodo === 'setItem' || c.metodo === 'removeItem' || c.metodo === 'clear');
    expect(toccate.filter((c) => c.chiave !== 'gym_v1' && c.chiave !== 'gym_noauto')).toEqual([]);
    expect(toccate.filter((c) => c.metodo !== 'setItem')).toEqual([]);
    // gym_noauto si scrive solo nell'azzeramento (compatibilità 1.0, r.1857), mai si cancella
    expect(toccate.filter((c) => c.chiave === 'gym_noauto')).toEqual([{ metodo: 'setItem', chiave: 'gym_noauto', valore: '1' }]);
  });
});
