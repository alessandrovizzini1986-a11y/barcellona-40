// Formati e migrazioni (bp-1 §5, §18 M1–M13). INV-001, 002, 011 (parte pura), 016, 203, 248, N-07.
import { describe, expect, it } from 'vitest';
import { SCHEDE, catalogo, congela } from '../../src/catalogo/catalogo.ts';
import { schedaDiSessione } from '../../src/catalogo/calendario.ts';
import { costruisciBackup, costruisciArchivioPubblico } from '../../src/persistenza/esporta.ts';
import { riconosciFormato } from '../../src/persistenza/formati.ts';
import { migraAV4 } from '../../src/persistenza/migrazioni.ts';
import { aFormatoV3 } from '../../src/persistenza/mirror.ts';
import { validaStato } from '../../src/persistenza/valida.ts';
import type { Sessione, Stato, TipoFormato } from '../../src/types.ts';
import { S, mulberry32, seduta, stato } from '../fabbrica/sintetico.ts';
import { bozzaV1, statoV3Tipico, storicoV2Tipico } from './fabbrica.ts';

const tipo = (x: unknown): string => {
  const r = riconosciFormato(x);
  return r.ok ? r.tipo : r.motivo;
};
const migra = (x: Record<string, unknown>): ReturnType<typeof migraAV4> => {
  const r = riconosciFormato(x);
  if (!r.ok) throw new Error('non riconosciuto');
  return migraAV4(r.grezzo, r.tipo, catalogo);
};
const v4 = (x: Record<string, unknown>): Stato => {
  const s = validaStato(migra(x).stato, 'prova').stato;
  if (!s) throw new Error('fatale');
  return s;
};

describe('M1 riconosciFormato (bp-1 §5.1)', () => {
  it('tutti i casi, nell\'ordine', () => {
    expect(tipo(null)).toBe('non-oggetto');
    expect(tipo([1])).toBe('non-oggetto');
    expect(tipo({ formato: 'ironhorse-cifrato', v: 9 })).toBe('busta');
    expect(tipo({ formato: 'ironhorse-salvagente', v: 1 })).toBe('salvagente');
    expect(tipo({ v: 5, sessioni: [] })).toBe('futuro');
    expect(tipo({ formato: 'ironhorse-backup', v: 4, sessioni: [] })).toBe('backup-v4');
    expect(tipo({ formato: 'ironhorse-archivio', v: 4, sessioni: [] })).toBe('archivio-v4');
    expect(tipo({ v: 4, sessioni: [] })).toBe('stato-v4');
    expect(tipo({ v: 3, sessioni: [] })).toBe('stato-v3');
    expect(tipo({ v: 2, aggiornato: 'x', sessioni: [] })).toBe('archivio-v2');
    expect(tipo({ v: 2, sessioni: [] })).toBe('stato-v2');
    expect(tipo({ sessioni: [] })).toBe('bozza-v1');
    expect(tipo({ v: '3', sessioni: [] })).toBe('sconosciuto');
    expect(tipo({ ciao: 1 })).toBe('sconosciuto');
  });
  it('messaggi in italiano', () => {
    const f = riconosciFormato({ v: 5 });
    expect(!f.ok && f.messaggio).toBe('Questo file arriva da una versione più nuova di IronHorse (v=5): aggiorna l\'app e riprova.');
    const s = riconosciFormato({ x: 1 });
    expect(!s.ok && s.messaggio).toBe('Non sembra un backup di IronHorse (manca "sessioni" o la versione).');
  });
});

describe('M2 v3 tipico → v4', () => {
  const grezzo = statoV3Tipico();
  const m = migra(grezzo);
  const s = v4(grezzo);
  it('37 sedute, scheda radice tolta, resoconto → resoconti, v 4', () => {
    expect(m.daVersione).toBe(3);
    expect(s.sessioni).toHaveLength(37);
    expect('scheda' in s).toBe(false);
    expect('resoconto' in s).toBe(false);
    expect(s.resoconti).toEqual({});
    expect(s.v).toBe(4);
    expect(s.quarantena).toEqual([]);
    expect(m.registro).toContain('Tolta la scheda calcolata salvata nei dati: si ricalcola dal codice.');
  });
  it('10 sedute con scheda 1 dedotta e riga di registro', () => {
    const dedotte = m.registro.filter((r) => r.includes('scheda 1 dedotta'));
    expect(dedotte).toHaveLength(10);
    const senza = (grezzo.sessioni as Record<string, unknown>[]).filter((x) => !('scheda' in x)).map((x) => x.id as string);
    expect(senza).toHaveLength(10);
    for (const id of senza) expect(s.sessioni.find((x) => x.id === id)?.scheda).toBe(1);
  });
  it('nessun campo di seduta o serie cambiato (confronto campo per campo)', () => {
    for (const g of grezzo.sessioni as Record<string, unknown>[]) {
      const n = s.sessioni.find((x) => x.id === g.id) as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(g)) expect(n[k], String(g.id) + '.' + k).toEqual(v);
      const extra = Object.keys(n).filter((k) => !(k in g));
      expect(extra.every((k) => k === 'scheda'), extra.join()).toBe(true);
    }
  });
  it('l\'input non è stato toccato', () => {
    expect(grezzo).toEqual(statoV3Tipico());
  });
});

describe('M3–M5', () => {
  it('M3 resoconto e resoconti["1"] diversi → legacy.resocontoV3', () => {
    const s = v4({ v: 3, sessioni: [], resoconto: 'vecchio', resoconti: { '1': 'nuovo' } });
    expect(s.resoconti).toEqual({ '1': 'nuovo' });
    expect(s.legacy).toEqual({ resocontoV3: 'vecchio' });
    expect(v4({ v: 3, sessioni: [], resoconto: 'solo' }).resoconti).toEqual({ '1': 'solo' });
  });
  it('M4 bozza v1 → id deterministici v1-…, giorno A solo dove mancava, campi extra conservati, scheda in legacy.schedaV1', () => {
    const m = migra(bozzaV1());
    expect(m.daVersione).toBe(1);
    const s = v4(bozzaV1());
    expect(s.sessioni.map((x) => x.id).sort()).toEqual(['v1-2026-08-22-1', 'vecchia-1', 'vecchia-3']);
    expect(s.sessioni.find((x) => x.id === 'vecchia-3')?.giorno).toBe('B');
    expect(s.sessioni.find((x) => x.id === 'vecchia-1')?.giorno).toBe('A');
    expect((s.sessioni.find((x) => x.id === 'vecchia-1') as unknown as Record<string, unknown>).extra).toBe('campo extra');
    expect(s.legacy).toEqual({ schedaV1: bozzaV1().scheda });
    expect(migra(bozzaV1())).toEqual(m);                         // deterministica: niente uid()
  });
  it('M4 bozza v1: chiusa vera ma non booleana (1, «si») resta chiusa come in r.1603, l\'originale in scartati', () => {
    const grezzo = { sessioni: [
      { id: 'uno', data: '2026-08-20', chiusa: 1, esercizi: { 'leg-press': [S(50, 10)] } },
      { id: 'si', data: '2026-08-21', chiusa: 'si', esercizi: {} },
      { id: 'zero', data: '2026-08-22', chiusa: 0, esercizi: {} },
    ] };
    const s = v4(grezzo);
    const per = (id: string): Record<string, unknown> => s.sessioni.find((x) => x.id === id) as unknown as Record<string, unknown>;
    expect(per('uno')).toMatchObject({ chiusa: true, scartati: { chiusa: 1 } });
    expect(per('si')).toMatchObject({ chiusa: true, scartati: { chiusa: 'si' } });
    expect(per('zero')).toMatchObject({ chiusa: false, scartati: { chiusa: 0 } });
  });
  it('M5 storico v2 → v4: 20 chiuse, aggiornato conservato, scheda calcolata tolta (INV-248)', () => {
    const m = migra(storicoV2Tipico());
    const s = v4(storicoV2Tipico());
    expect(m.daVersione).toBe(2);
    expect(s.sessioni.filter((x) => x.chiusa)).toHaveLength(20);
    expect((s as unknown as Record<string, unknown>).aggiornato).toBe('2026-11-20T17:00:00.000Z');
    expect('scheda' in s).toBe(false);
    expect(s.legacy).toBeUndefined();
    expect(s.pref).toEqual({ geo: null });
  });
  it('stato v2 (scheda dell\'utente) → legacy.schedaV2', () => {
    expect(v4({ v: 2, sessioni: [], scheda: { giorni: [1] } }).legacy).toEqual({ schedaV2: { giorni: [1] } });
  });
  it('backup v4 e archivio v4: via la busta di file (N-07)', () => {
    const st = v4(statoV3Tipico());
    const back = migra(costruisciBackup(st, 'prova', 1.76e12, 2) as unknown as Record<string, unknown>).stato;
    expect(back).toEqual({ ...st });
    const arch = costruisciArchivioPubblico(st, 1.76e12);
    expect('vuoto' in arch).toBe(false);
    const m = migra(arch as unknown as Record<string, unknown>).stato;
    for (const k of ['formato', 'aggiornato', 'scheda', 'resoconto']) expect(k in m).toBe(false);
  });
});

describe('M6–M11', () => {
  const st = v4(statoV3Tipico());
  it('M6 idempotenza: migraAV4 su uno stato v4 dà un oggetto uguale; due esecuzioni uguali', () => {
    const m = migraAV4(st as unknown as Record<string, unknown>, 'stato-v4', catalogo);
    expect(m.stato).toEqual(st);
    expect(m.registro).toEqual([]);
    expect(migra(statoV3Tipico() as unknown as Record<string, unknown>)).toEqual(migra(statoV3Tipico() as unknown as Record<string, unknown>));
  });
  it('M7 mirror scritto da v4 → migraAV4 → stato originale con quarantena []', () => {
    const conQuarantena: Stato = { ...st, quarantena: [{ tipo: 'luogo', motivi: ['x'], grezzo: {}, sorgente: 's' }], resoconti: { '1': 'r1', '2': 'r2' } };
    const mirror = { ...aFormatoV3(conQuarantena, 2), _ironhorse: { schema: 4, rev: 3, firma: 'x', scrittoIl: 1 } };
    const dopo = validaStato(migra(mirror).stato, 'gym_v1').stato;
    expect(dopo).toEqual({ ...conQuarantena, quarantena: [] });
  });
  it('M8 conservazione: campi casuali a ogni livello sopravvivono (seme fisso)', () => {
    const r = mulberry32(2026);
    for (let giro = 0; giro < 30; giro++) {
      const g = structuredClone(statoV3Tipico()) as unknown as Record<string, unknown>;
      const k = 'campo' + String(Math.floor(r() * 1e6));
      const val = { n: Math.floor(r() * 100), t: 'x' + String(giro) };
      g[k] = val;
      const sess = g.sessioni as Record<string, unknown>[];
      const s0 = sess[Math.floor(r() * sess.length)]!;
      s0[k] = val;
      const es = Object.values(s0.esercizi as Record<string, Record<string, unknown>[]>)[0];
      if (es?.[0]) es[0][k] = val;
      (g.pref as Record<string, unknown>)[k] = val;
      ((g.luoghi as Record<string, unknown>[])[0]!)[k] = val;
      const s = v4(g) as unknown as Record<string, unknown>;
      expect(s[k]).toEqual(val);
      const n = (s.sessioni as Record<string, unknown>[]).find((x) => x.id === s0.id)!;
      expect(n[k]).toEqual(val);
      if (es?.[0]) expect(Object.values(n.esercizi as Record<string, Record<string, unknown>[]>)[0]![0]![k]).toEqual(val);
      expect((s.pref as Record<string, unknown>)[k]).toEqual(val);
      expect((s.luoghi as Record<string, unknown>[])[0]![k]).toEqual(val);
    }
  });
  it('M8 conservazione anche nei dati rt', () => {
    const g = structuredClone(statoV3Tipico()) as unknown as { sessioni: { rt?: Record<string, Record<string, unknown>>; id: string }[] };
    const conRt = g.sessioni.find((x) => x.rt)!;
    conRt.rt!['push-up-ginocchia']!.extra = 7;
    const s = v4(g);
    expect((s.sessioni.find((x) => x.id === conRt.id)?.rt?.['push-up-ginocchia'] as unknown as Record<string, unknown>).extra).toBe(7);
  });
  it('M9 purezza: input congelato in profondità, nessuna mutazione', () => {
    for (const x of [statoV3Tipico(), storicoV2Tipico(), bozzaV1()]) {
      const g = congela<Record<string, unknown>>(structuredClone(x));
      expect(() => migra(g)).not.toThrow();
      expect(g).toEqual(x);
    }
  });
  it('M10 id duplicati: identici → uno solo; diversi → id~2 con idOriginale', () => {
    const a = seduta({ id: 'dup', data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] } });
    const b = { ...a, esercizi: { 'hack-squat': [S(12.5, 6)] } };
    const m = migraAV4({ v: 3, sessioni: [a, structuredClone(a), b] }, 'stato-v3', catalogo);
    const ids = (m.stato.sessioni as Sessione[]).map((x) => x.id);
    expect(ids).toEqual(['dup', 'dup~2']);
    expect((m.stato.sessioni as Record<string, unknown>[])[1]!.idOriginale).toBe('dup');
    expect(m.registro.some((r) => r.includes('tenuta una volta sola'))).toBe(true);
  });
  it('M11 settimana presente ma diversa dalla data → non cambiata, riga di registro', () => {
    const s = seduta({ data: '2026-10-20', settimana: 5, giorno: 'A', scheda: 2, esercizi: {} });
    const m = migraAV4({ v: 3, sessioni: [s] }, 'stato-v3', catalogo);
    expect((m.stato.sessioni as Sessione[])[0]!.settimana).toBe(5);
    expect(m.registro).toContain('Seduta ' + s.id + ': settimana 5 diversa da quella della data (2): lasciata com\'è.');
  });
  it('settimana mancante → calcolata dalla data; inizio e fine mancanti → null', () => {
    const m = migraAV4({ v: 3, sessioni: [{ id: 'x', data: '2026-10-20', giorno: 'A', scheda: 2, chiusa: true, esercizi: {} }] }, 'stato-v3', catalogo);
    expect((m.stato.sessioni as Sessione[])[0]).toMatchObject({ settimana: 2, inizio: null, fine: null });
  });
  it('scheda non valida → dedotta, il valore vecchio in scartati', () => {
    const m = migraAV4({ v: 3, sessioni: [{ id: 'x', data: '2026-10-20', giorno: 'A', scheda: 9, settimana: 2, chiusa: true, esercizi: { 'leg-press': [S(10, 5)] } }] }, 'stato-v3', catalogo);
    expect((m.stato.sessioni as Sessione[])[0]).toMatchObject({ scheda: 1, scartati: { scheda: 9 } });
  });
});

describe('M12 schedaDiSessione: le 5 precedenze di r.1483–1493', () => {
  const s = (o: Partial<Sessione>): Sessione => ({ id: 'x', data: '2026-10-20', giorno: 'A', scheda: 0, settimana: 1, chiusa: true, inizio: null, fine: null, esercizi: {}, ...o });
  it('campo valido', () => { expect(schedaDiSessione(s({ scheda: 1 }), catalogo)).toBe(1); });
  it('primo esercizio con serie fatta', () => {
    expect(schedaDiSessione(s({ esercizi: { 'hack-squat': [S(1, 1, false)], 'leg-press': [S(1, 1)] } }), catalogo)).toBe(1);
  });
  it('primo id rt', () => { expect(schedaDiSessione(s({ rt: { 'push-up-ginocchia': { reps: 1, sec: 1, start: null } } }), catalogo)).toBe(1); });
  it('primo id di esercizi noto', () => { expect(schedaDiSessione(s({ esercizi: { ignoto: [], 'leg-press': [] } }), catalogo)).toBe(1); });
  it('dalla data', () => {
    expect(schedaDiSessione(s({ data: '2026-10-20' }), catalogo)).toBe(2);
    expect(schedaDiSessione(s({ data: '2026-09-01' }), catalogo)).toBe(1);
  });
});

describe('M13 catalogo: id esercizio unici fra le schede (prerequisito della deduzione)', () => {
  it('nessun id ripetuto', () => {
    const ids = SCHEDE.flatMap((sc) => sc.giorni.flatMap((g) => g.esercizi.map((e) => e.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('ogni formato di ingresso arriva a uno stato v4 valido', () => {
  it.each<[string, Record<string, unknown>, TipoFormato]>([
    ['v3', statoV3Tipico(), 'stato-v3'],
    ['v2', storicoV2Tipico(), 'archivio-v2'],
    ['v1', bozzaV1(), 'bozza-v1'],
    ['v4', stato([]) as unknown as Record<string, unknown>, 'stato-v4'],
  ])('%s', (_n, x, t) => {
    expect(tipo(x)).toBe(t);
    const e = validaStato(migra(x).stato, 's');
    expect(e.fatali).toEqual([]);
    expect(e.quarantenate).toBe(0);
  });
  it('migraAV4 rifiuta busta e salvagente (vanno aperti prima)', () => {
    expect(() => migraAV4({}, 'busta', catalogo)).toThrow();
    expect(() => migraAV4({}, 'salvagente', catalogo)).toThrow();
  });
});
