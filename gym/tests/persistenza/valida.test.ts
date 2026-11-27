// Validazione (bp-1 §4, §18 V1–V13) e guardie. INV-016 (parte dati), INV-001 (conservazione), INV-002 (id liberi).
import { describe, expect, it } from 'vitest';
import { congela } from '../../src/catalogo/catalogo.ts';
import {
  chiave, eDataISO, eEpochMs, eIntero, eNullOppure, eRecord, eTestoNonVuoto, etichettaSeduta, figlio, indice, uguali,
} from '../../src/persistenza/guardie.ts';
import { formattaProblemi, validaLuogo, validaSerie, validaSessione, validaStato } from '../../src/persistenza/valida.ts';
import type { Sessione, Stato } from '../../src/types.ts';
import { S, mulberry32, seduta, stato } from '../fabbrica/sintetico.ts';

const base = (o: Partial<Sessione> = {}): Sessione => ({
  ...seduta({ data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(12.5, 6), S(12.5, 6)] } }),
  ...o,
});
const conSeduta = (s: unknown): Record<string, unknown> => ({ ...stato([]), sessioni: [s] });

describe('guardie', () => {
  it('eRecord, eTestoNonVuoto, eIntero', () => {
    expect([eRecord({}), eRecord([]), eRecord(null), eRecord('x')]).toEqual([true, false, false, false]);
    expect([eTestoNonVuoto('a'), eTestoNonVuoto(''), eTestoNonVuoto('  '), eTestoNonVuoto(3)]).toEqual([true, false, false, false]);
    expect([eIntero(3), eIntero(3.5), eIntero('3')]).toEqual([true, false, false]);
  });
  it('eDataISO: regex, data reale, anno 2020..2100', () => {
    expect(eDataISO('2026-10-12')).toBe(true);
    expect(eDataISO('2026-02-30')).toBe(false);
    expect(eDataISO('12/10/2026')).toBe(false);
    expect(eDataISO('2019-12-31')).toBe(false);
    expect(eDataISO('2101-01-01')).toBe(false);
    expect(eDataISO('2028-02-29')).toBe(true);
  });
  it('eEpochMs: millisecondi plausibili, non secondi', () => {
    expect(eEpochMs(1.76e12)).toBe(true);
    expect(eEpochMs(1.7e9)).toBe(false);
    expect(eEpochMs(Number.NaN)).toBe(false);
  });
  it('eNullOppure', () => {
    const g = eNullOppure(eIntero);
    expect([g(null), g(2), g('2'), g(undefined)]).toEqual([true, true, false, false]);
  });
  it('percorsi leggibili', () => {
    const p = etichettaSeduta({ data: '2026-10-20', giorno: 'A' }, 12);
    expect(p).toBe('sessioni[12] (20/10/26, Giorno A)');
    expect(figlio(indice(chiave(figlio(p, 'esercizi'), 'hack-squat'), 2), 'kg')).toBe('sessioni[12] (20/10/26, Giorno A) → esercizi["hack-squat"][2].kg');
    expect(etichettaSeduta(5, 3)).toBe('sessioni[3]');
    expect(figlio('', 'pref')).toBe('pref');
  });
  it('uguali: profondo, ordine delle chiavi indifferente, undefined come assente', () => {
    expect(uguali({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(uguali({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(uguali({ a: [1] }, { a: [1, 2] })).toBe(false);
    expect(uguali([], {})).toBe(false);
  });
});

describe('validaSerie', () => {
  it('serie valide, kg negativo (assistenza) e null', () => {
    expect(validaSerie(S(-35, 6), 'p').errori).toEqual([]);
    expect(validaSerie(S(null, null, false), 'p').valore).toEqual(S(null, null, false));
  });
  it('V3 kg "22,5" → 22,5 con avviso e valore originale; "tanto" → errore', () => {
    const r = validaSerie({ kg: '22,5', reps: '8', fatta: true }, 'x');
    expect(r.valore).toEqual({ kg: 22.5, reps: 8, fatta: true });
    expect(r.avvisi[0]?.messaggio).toContain('"22,5"');
    expect(validaSerie({ kg: 'tanto', reps: 8, fatta: true }, 'x').valore).toBeNull();
  });
  it('fuori intervallo, fatta non booleana, campo mancante', () => {
    expect(validaSerie(S(3000, 5), 'x').valore).toBeNull();
    expect(validaSerie({ kg: 10, reps: 5, fatta: 'si' }, 'x').valore).toBeNull();
    expect(validaSerie({ reps: 5, fatta: true }, 'x').valore).toBeNull();
  });
  it('INV-001: campi sconosciuti della serie restano', () => {
    expect(validaSerie({ ...S(10, 5), extra: { a: 1 } }, 'x').valore).toEqual({ ...S(10, 5), extra: { a: 1 } });
  });
});

describe('validaSessione', () => {
  it('seduta valida, id libero (INV-002)', () => {
    const r = validaSessione(base({ id: 'qualunque cosa ✓' }), 'sessioni[0]');
    expect(r.errori).toEqual([]);
    expect(r.valore?.id).toBe('qualunque cosa ✓');
  });
  it('V5 date sbagliate → errore col percorso', () => {
    const r = validaSessione(base({ data: '2026-02-30' }), etichettaSeduta(base(), 4));
    expect(r.errori[0]?.percorso).toBe('sessioni[4] (20/10/26, Giorno A) → data');
    expect(r.errori[0]?.messaggio).toBe('"2026-02-30" non è una data AAAA-MM-GG.');
    expect(validaSessione(base({ data: '12/10/2026' }), 'p').valore).toBeNull();
  });
  it('V6 inizio in secondi → orario non valido', () => {
    const r = validaSessione(base({ inizio: 1.7e9 }), 'p');
    expect(r.errori.map((e) => e.messaggio)).toContain('orario non valido.');
  });
  it('scheda e settimana', () => {
    expect(validaSessione({ ...base(), scheda: 'due' }, 'p').errori[0]?.messaggio).toBe('deve essere un numero intero, trovato "due".');
    expect(validaSessione(base({ settimana: 0 }), 'p').errori[0]?.messaggio).toBe('0 fuori intervallo (1–52).');
  });
  it('V7 note: 12 → avviso e valore in scartati.note', () => {
    const r = validaSessione({ ...base(), note: 12 }, 'p');
    expect(r.errori).toEqual([]);
    expect(r.valore?.note).toBeUndefined();
    expect(r.valore?.scartati).toEqual({ note: 12 });
    expect(r.avvisi[0]?.messaggio).toBe('atteso testo, trovato 12 (spostato in "scartati").');
  });
  it('riparabili: rt, warm, rir, ptEx, ancora, rampa con il tipo sbagliato vanno in scartati', () => {
    const r = validaSessione({
      ...base(), rt: { x: { reps: 'a' } }, warm: { w0: 1 }, rir: { x: 7 }, ptEx: { a: 'si' }, ancora: 12, rampa: { x: [{ kg: 10, rip: -1, fatta: true }] },
    }, 'p');
    expect(r.errori).toEqual([]);
    expect(Object.keys(r.valore?.scartati ?? {}).sort()).toEqual(['ancora', 'ptEx', 'rampa', 'rir', 'rt', 'warm']);
  });
  it('rampa valida resta', () => {
    const r = validaSessione(base({ rampa: { 'hack-squat': [{ kg: 10, rip: 5, fatta: true }] } }), 'p');
    expect(r.valore?.rampa).toEqual({ 'hack-squat': [{ kg: 10, rip: 5, fatta: true }] });
    expect(r.avvisi).toEqual([]);
  });
  it('uno scartato precedente non si sovrascrive', () => {
    const r = validaSessione({ ...base(), note: 5, scartati: { note: 'vecchio' } }, 'p');
    expect(r.valore?.scartati).toEqual({ note: 'vecchio', 'note~2': 5 });
  });
  it('scartati non oggetto + un campo riparabile: entrambi conservati, e rivalidare non cambia nulla', () => {
    const r = validaSessione({ ...base(), note: 12, scartati: 'vecchio' }, 'p');
    expect(r.errori).toEqual([]);
    expect(r.valore?.note).toBeUndefined();
    expect(r.valore?.scartati).toEqual({ scartati: 'vecchio', note: 12 });
    const di = validaSessione(r.valore, 'p');
    expect(di.valore).toEqual(r.valore);
    expect(di.avvisi).toEqual([]);
  });
  it('esercizi non elenco → errore', () => {
    expect(validaSessione({ ...base(), esercizi: { 'leg-press': 3 } }, 'p').errori[0]?.messaggio).toBe('deve essere un elenco di serie.');
  });
});

describe('validaLuogo', () => {
  it('V9 luogo senza nome → errore; coordinate fuori scala → errore', () => {
    expect(validaLuogo({ id: 'l1' }, 'luoghi[0]').valore).toBeNull();
    expect(validaLuogo({ id: 'l1', nome: 'P', lat: 120 }, 'luoghi[0]').valore).toBeNull();
    expect(validaLuogo({ id: 'l1', nome: 'P', lat: 45, lng: 9, x: 1 }, 'luoghi[0]').valore).toEqual({ id: 'l1', nome: 'P', lat: 45, lng: 9, x: 1 });
  });
});

describe('validaStato', () => {
  it('V1 stato valido minimo → nessun problema', () => {
    const r = validaStato(stato([base()]), 'prova');
    expect(r.fatali).toEqual([]);
    expect(r.avvisi).toEqual([]);
    expect(r.quarantenate).toBe(0);
  });
  it('V2 radice non oggetto, sessioni mancanti, v diverso da 4 → fatale in italiano', () => {
    expect(validaStato('x', 's').fatali[0]?.messaggio).toBe('Il contenuto non è un oggetto JSON.');
    expect(validaStato({ v: 4 }, 's').fatali[0]?.messaggio).toBe('Manca l\'elenco delle sedute ("sessioni").');
    expect(validaStato({ ...stato([]), v: 3 }, 's').fatali[0]?.messaggio).toBe('Versione dei dati non gestita: v=3.');
  });
  it('V3 kg "tanto" → seduta in quarantena col percorso completo, il resto si carica', () => {
    const rotta = base({ id: 'rotta', esercizi: { 'hack-squat': [S(10, 5), { kg: 'tanto', reps: 5, fatta: true } as never] } });
    const r = validaStato({ ...stato([base(), rotta]) }, 'file prova.json');
    expect(r.stato?.sessioni.map((s) => s.id)).toEqual([base().id]);
    expect(r.quarantenate).toBe(1);
    const q = r.stato?.quarantena[0];
    expect(q?.tipo).toBe('sessione');
    expect(q?.sorgente).toBe('file prova.json');
    expect(q?.motivi[0]).toBe('sessioni[1] (20/10/26, Giorno A) → esercizi["hack-squat"][1].kg: deve essere un numero o vuoto, trovato "tanto".');
    expect(q?.grezzo).toEqual(rotta);
  });
  it('V4 fatta: "si" → quarantena; il resto dello stato si carica', () => {
    const r = validaStato(conSeduta({ ...base(), esercizi: { x: [{ kg: 1, reps: 1, fatta: 'si' }] } }), 's');
    expect(r.stato?.sessioni).toEqual([]);
    expect(r.stato?.quarantena).toHaveLength(1);
  });
  it('V8 luoghi non array → [] + legacy + avviso', () => {
    const r = validaStato({ ...stato([]), luoghi: 'boh' }, 's');
    expect(r.stato?.luoghi).toEqual([]);
    expect(r.stato?.legacy).toEqual({ luoghi: 'boh' });
    expect(r.avvisi.length).toBe(1);
  });
  it('V9 luogo senza nome → quarantena tipo luogo', () => {
    const r = validaStato({ ...stato([]), luoghi: [{ id: 'l1' }, { id: 'l2', nome: 'Buono' }] }, 's');
    expect(r.stato?.luoghi).toEqual([{ id: 'l2', nome: 'Buono' }]);
    expect(r.stato?.quarantena[0]?.tipo).toBe('luogo');
  });
  it('radice riparabile: pref, note, resoconti non testuali, quarantena', () => {
    const r = validaStato({ ...stato([]), pref: { geo: 'si', altro: 1 }, note: 3, resoconti: { '1': 'ok', '2': 5 }, quarantena: {} }, 's');
    expect(r.stato?.pref).toEqual({ geo: null, altro: 1 });
    expect(r.stato?.note).toEqual({});
    expect(r.stato?.resoconti).toEqual({ '1': 'ok' });
    expect(r.stato?.quarantena).toEqual([]);
    expect(r.stato?.legacy).toEqual({ prefGeo: 'si', note: 3, resocontiScartati: { '2': 5 }, quarantena: {} });
  });
  it('pref.dischi: interi 0–40, base 0–50, sennò in legacy', () => {
    const buono = { inventario: { '20': 4, '1.25': 2 }, verificato: false, attrezzi: { x: { tipo: 'bilanciere-20', base: 20 } } };
    expect(validaStato({ ...stato([]), pref: { geo: true, dischi: buono } }, 's').stato?.pref.dischi).toEqual(buono);
    for (const rotto of [{ ...buono, inventario: { '20': 41 } }, { ...buono, inventario: { '20': 1.5 } },
      { ...buono, attrezzi: { x: { tipo: 'bilanciere-20', base: 60 } } }, { ...buono, attrezzi: { x: { tipo: 'altro', base: 10 } } }]) {
      const r = validaStato({ ...stato([]), pref: { geo: true, dischi: rotto } }, 's');
      expect(r.stato?.pref).toEqual({ geo: true });
      expect(r.stato?.legacy).toEqual({ prefDischi: rotto });
    }
  });
  it('INV-001: campi sconosciuti in radice e in seduta restano', () => {
    const r = validaStato({ ...stato([{ ...base(), sconosciuto: [1, 2] } as Sessione]), extra: { x: 1 } }, 's');
    expect((r.stato as unknown as Record<string, unknown>).extra).toEqual({ x: 1 });
    expect((r.stato?.sessioni[0] as unknown as Record<string, unknown>).sconosciuto).toEqual([1, 2]);
  });
  it('avvisi di coerenza: chiusa senza serie, fine prima dell\'inizio, id ripetuto, due aperte uguali', () => {
    const s0 = base({ id: 'a', esercizi: { x: [S(1, 1, false)] } });
    const s1 = base({ id: 'b', fine: base().inizio! - 1 });
    const s2 = base({ id: 'b' });
    const a1 = base({ id: 'c', chiusa: false }), a2 = base({ id: 'd', chiusa: false });
    const msg = validaStato({ ...stato([]), sessioni: [s0, s1, s2, a1, a2] }, 's').avvisi.map((a) => a.messaggio);
    expect(msg).toEqual(expect.arrayContaining(['seduta chiusa senza serie fatte.', 'la fine viene prima dell\'inizio.', 'id ripetuto "b".',
      'più sedute aperte per lo stesso giorno della scheda.']));
  });
  it('avvisi di coerenza dopo una seduta in quarantena: il percorso è la posizione nell\'input (bp-1 §4.1)', () => {
    const buona = base({ id: 'buona', esercizi: { x: [S(1, 1, false)] } });
    const r = validaStato({ ...stato([]), sessioni: ['rotta', buona] }, 's');
    expect(r.quarantenate).toBe(1);
    const avviso = r.avvisi.find((a) => a.messaggio === 'seduta chiusa senza serie fatte.');
    expect(avviso?.percorso).toBe(etichettaSeduta(buona, 1));
    expect(avviso?.percorso.startsWith('sessioni[1]')).toBe(true);
  });
  it('V10 input congelato in profondità → nessuna eccezione, input invariato', () => {
    const x = congela({ ...stato([base(), base({ id: 'z', note: 5 as never })]), luoghi: 'no' });
    const copia = structuredClone(x);
    expect(() => validaStato(x, 's')).not.toThrow();
    expect(x).toEqual(copia);
  });
  it('V11 idempotenza: rivalidare lo stato validato → zero avvisi, uguaglianza profonda', () => {
    const sporco = { ...stato([base(), base({ id: 'n', note: 3 as never, esercizi: { x: [{ kg: '2,5', reps: 3, fatta: true } as never] } })]), luoghi: 'x', pref: 7 };
    const uno = validaStato(sporco, 's');
    expect(uno.avvisi.length).toBeGreaterThan(0);
    const due = validaStato(uno.stato, 's');
    expect(due.avvisi).toEqual([]);
    expect(due.stato).toEqual(uno.stato);
  });
  it('V12 500 JSON casuali (seme fisso) → mai eccezioni; dove c\'è uno stato, rivalidarlo non cambia nulla', () => {
    const r = mulberry32(42);
    const valore = (prof: number): unknown => {
      const k = r();
      if (prof > 3 || k < 0.2) return [null, true, 3, -1.5, 'x', '22,5', '2026-10-20', 1.76e12][Math.floor(r() * 8)];
      if (k < 0.5) return Array.from({ length: Math.floor(r() * 4) }, () => valore(prof + 1));
      const o: Record<string, unknown> = {};
      for (const c of ['v', 'sessioni', 'id', 'data', 'giorno', 'scheda', 'settimana', 'chiusa', 'inizio', 'fine', 'esercizi', 'kg', 'reps', 'fatta', 'luoghi', 'pref', 'note', 'rt', 'quarantena']) {
        if (r() < 0.3) o[c] = c === 'v' ? 4 : valore(prof + 1);
      }
      return o;
    };
    for (let i = 0; i < 500; i++) {
      const x = i % 5 === 0 ? { v: 4, sessioni: [valore(1), base()], luoghi: valore(1) } : valore(0);
      let e: ReturnType<typeof validaStato> | undefined;
      expect(() => { e = validaStato(x, 's'); }).not.toThrow();
      if (e?.stato) expect(validaStato(e.stato, 's').stato).toEqual(e.stato);
    }
  });
  it('V13 formattaProblemi taglia a 5 righe e scrive «… e altri 7»', () => {
    const ps = Array.from({ length: 12 }, (_, i) => ({ percorso: 'sessioni[' + String(i) + ']', messaggio: 'non è un oggetto.' }));
    const t = formattaProblemi(ps).split('\n');
    expect(t).toHaveLength(6);
    expect(t[0]).toBe('• sessioni[0]: non è un oggetto.');
    expect(t[5]).toBe('… e altri 7');
    expect(formattaProblemi([{ percorso: '', messaggio: 'Radice.' }])).toBe('• Radice.');
  });
  it('lo stato restituito non condivide oggetti con l\'input', () => {
    const x: Stato = stato([base()]);
    const r = validaStato(x, 's');
    r.stato!.sessioni[0]!.esercizi['hack-squat']![0]!.kg = 99;
    expect(x.sessioni[0]!.esercizi['hack-squat']![0]!.kg).toBe(12.5);
  });
});
