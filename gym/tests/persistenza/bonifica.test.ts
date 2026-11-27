// Bonifica, seduta corrente e seduta in corso (bp-1 §6, §18 B1–B9; C-05, C-16, C-35). INV-015 (parte pura), 063, 064,
// 065, N-08 (sessioneInCorso).
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { mezzogiornoDi } from '../../src/catalogo/calendario.ts';
import {
  assicuraSessione, bonifica, chiudiDimenticata, classifica, ordinaSessioni, segnali, sessioneInCorso, trovaSessioneAperta, uidSeduta,
} from '../../src/persistenza/bonifica.ts';
import { migraAV4 } from '../../src/persistenza/migrazioni.ts';
import { validaStato } from '../../src/persistenza/valida.ts';
import type { Contesto, GiornoPiatto, SchedaDef, Sessione, Stato } from '../../src/types.ts';
import { S, istante, seduta, stato } from '../fabbrica/sintetico.ts';
import { ADESSO, statoV3Tipico } from './fabbrica.ts';

const ORA = istante('2026-11-25', '18:00');
const aperta = (o: Partial<Sessione> = {}): Sessione => ({
  ...seduta({ data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [S(null, null, false), S(null, null, false)] } }),
  ...o,
});
const st = (...s: Sessione[]): Stato => stato(s);

function tipico(): Stato {
  const m = migraAV4(statoV3Tipico(), 'stato-v3', catalogo);
  const v = validaStato(m.stato, 'prova').stato;
  if (!v) throw new Error('fatale');
  return v;
}

describe('segnali e classifica (bp-1 §6.1)', () => {
  it('niente segnali in una seduta creata dalla 1.0 e mai toccata', () => {
    expect(segnali(aperta({ warm: {}, ptEx: {}, warmOpen: true, luogoId: 'l1', luogoNome: 'P', inizio: ORA - 864e5 * 3 }))).toEqual({
      fatte: 0, scritte: 0, rt: false, note: false, warm: false, pt: false, rir: false, rampa: false,
    });
  });
  it('chiusa → chiusa; recente → in-corso; fatte → dimenticata; contenuto → bozza; nulla → fantasma', () => {
    expect(classifica(aperta({ chiusa: true }), ORA)).toBe('chiusa');
    expect(classifica(aperta({ data: '2026-11-25' }), ORA)).toBe('in-corso');
    expect(classifica(aperta({ esercizi: { x: [S(10, 5)] } }), ORA)).toBe('dimenticata');
    expect(classifica(aperta({ note: 'nota di prova' }), ORA)).toBe('bozza');
    expect(classifica(aperta(), ORA)).toBe('fantasma');
  });
});

describe('bonifica (bp-1 §6.2)', () => {
  it('B1 statoV3Tipico → 16 rimosse, 1 bozza, 0 dimenticate, 20 chiuse intatte', () => {
    const s = tipico();
    const b = bonifica(s, ADESSO);
    expect(b.rimosse).toHaveLength(16);
    expect(b.bozze).toHaveLength(1);
    expect(b.bozze[0]).toMatchObject({ data: '2026-10-18', giorno: 'A', serieFatte: 0, valori: 6 });
    expect(b.dimenticate).toHaveLength(0);
    const chiuse = b.stato.sessioni.filter((x) => x.chiusa);
    expect(chiuse).toHaveLength(20);
    for (const c of chiuse) expect(c).toBe(s.sessioni.find((x) => x.id === c.id));   // stessi oggetti: intatte
    expect(b.stato.sessioni).toHaveLength(21);
  });
  it('B2 fantasma con luogoId/warmOpen/ptEx:{}/warm:{} → rimosso', () => {
    const b = bonifica(st(aperta({ luogoId: 'l1', luogoNome: 'P', warmOpen: true, ptEx: {}, warm: {} })), ORA);
    expect(b.rimosse).toHaveLength(1);
    expect(b.stato.sessioni).toEqual([]);
  });
  it('B3 solo inizio di 3 giorni fa → rimossa; inizio di 2 ore fa → in-corso, tenuta', () => {
    expect(bonifica(st(aperta({ inizio: ORA - 3 * 864e5 })), ORA).rimosse).toHaveLength(1);
    const b = bonifica(st(aperta({ inizio: ORA - 2 * 3600e3 })), ORA);
    expect(b.rimosse).toHaveLength(0);
    expect(b.stato.sessioni).toHaveLength(1);
  });
  it('B4 aperta di oggi vuota → tenuta', () => {
    expect(bonifica(st(aperta({ data: '2026-11-25' })), ORA).stato.sessioni).toHaveLength(1);
  });
  it('B5 ognuno dei segnali da solo → bozza, tenuta', () => {
    const casi: Partial<Sessione>[] = [
      { esercizi: { x: [S(10, null, false)] } }, { rt: { x: { reps: null, sec: null, start: ORA - 864e5 * 4 } } },
      { note: 'nota di prova' }, { warm: { w0: true } }, { pt: true }, { ptEx: { x: true } }, { rir: { x: 2 } },
      { rampa: { x: [{ kg: 10, rip: 5, fatta: true }] } },
    ];
    for (const c of casi) {
      const b = bonifica(st(aperta(c)), ORA);
      expect(b.bozze, JSON.stringify(c)).toHaveLength(1);
      expect(b.stato.sessioni).toHaveLength(1);
    }
  });
  it('B6 aperta di ieri sera con serie fatte e ancora oltre 12 h → dimenticata, tenuta, ancora intatta', () => {
    const s = aperta({ data: '2026-11-24', inizio: istante('2026-11-24', '04:00'), ancora: istante('2026-11-24', '04:10'), esercizi: { x: [S(10, 5)] } });
    const b = bonifica(st(s), ORA);
    expect(b.dimenticate).toHaveLength(1);
    expect(b.stato.sessioni[0]).toEqual(s);
  });
  it('C-06: completaAncora su ogni seduta aperta con lavoro: ancora = inizio ?? mezzogiorno, data e settimana intatte', () => {
    const conInizio = aperta({ id: 'a', data: '2026-10-10', settimana: 1, inizio: istante('2026-10-10', '19:00'), esercizi: { x: [S(10, 5), S(10, 5), S(10, 5)] } });
    const senza = aperta({ id: 'b', data: '2026-10-11', settimana: 1, esercizi: { x: [S(10, 5)] } });
    const vuota = aperta({ id: 'c', data: '2026-11-25' });
    const b = bonifica(st(conInizio, senza, vuota), ORA);
    const [a, s2, c] = ['a', 'b', 'c'].map((id) => b.stato.sessioni.find((x) => x.id === id));
    expect(a).toEqual({ ...conInizio, ancora: istante('2026-10-10', '19:00') });
    expect(s2).toEqual({ ...senza, ancora: mezzogiornoDi('2026-10-11') });
    expect(c).toBe(vuota);
    expect(conInizio.ancora).toBeUndefined();                            // input intatto
  });
  it('B7 idempotenza; B8 input non mutato', () => {
    const s = tipico();
    const copia = structuredClone(s);
    const uno = bonifica(s, ADESSO);
    expect(s).toEqual(copia);
    const due = bonifica(uno.stato, ADESSO);
    expect(due.stato).toEqual(uno.stato);
    expect(due.rimosse).toEqual([]);
  });
  it('B9 chiudiDimenticata → chiusa, fine null, chiusaIl, serie invariate', () => {
    const s = aperta({ data: '2026-11-20', esercizi: { x: [S(10, 5), S(10, 5, false)] } });
    const serie = structuredClone(s.esercizi);
    chiudiDimenticata(s, ORA);
    expect(s).toMatchObject({ chiusa: true, fine: null, chiusaIl: ORA });
    expect(s.esercizi).toEqual(serie);
  });
});

describe('trovaSessioneAperta (INV-063, D-18)', () => {
  it('di oggi, stesso giorno e scheda; mai una chiusa', () => {
    const oggi = aperta({ id: 'oggi', data: '2026-11-25' });
    const altro = aperta({ id: 'b', data: '2026-11-25', giorno: 'B' });
    const chiusa = aperta({ id: 'c', data: '2026-11-25', chiusa: true });
    expect(trovaSessioneAperta(st(chiusa, altro, oggi), 'A', 2, ORA)?.id).toBe('oggi');
    expect(trovaSessioneAperta(st(oggi), 'A', 1, ORA)).toBeNull();
  });
  it('a cavallo della mezzanotte: quella di ieri entro 12 h (anche senza serie fatte)', () => {
    const t = istante('2026-11-26', '00:30');
    const ieri = aperta({ id: 'ieri', data: '2026-11-25', inizio: istante('2026-11-25', '23:40') });
    expect(trovaSessioneAperta(st(ieri), 'A', 2, t)?.id).toBe('ieri');
    expect(trovaSessioneAperta(st(ieri), 'A', 2, istante('2026-11-26', '12:00'))).toBeNull();
  });
  it('più d\'una: più segnali, poi (ancora ?? inizio) più recente', () => {
    const a = aperta({ id: 'a', data: '2026-11-25', esercizi: { x: [S(10, 5)] } });
    const b = aperta({ id: 'b', data: '2026-11-25', esercizi: { x: [S(10, 5), S(10, 5)] } });
    expect(trovaSessioneAperta(st(a, b), 'A', 2, ORA)?.id).toBe('b');
    const c = aperta({ id: 'c', data: '2026-11-25', inizio: ORA - 1000, esercizi: { x: [S(10, 5)] } });
    expect(trovaSessioneAperta(st(c, a), 'A', 2, ORA)?.id).toBe('c');
  });
  it('non crea nulla', () => {
    const s = st();
    expect(trovaSessioneAperta(s, 'A', 2, ORA)).toBeNull();
    expect(s.sessioni).toEqual([]);
  });
});

describe('assicuraSessione (INV-064, INV-065, C-35)', () => {
  const sc = catalogo.schedaPerId(2) as SchedaDef;
  const giorno: GiornoPiatto = {
    id: 'A', nome: 'Giorno A',
    esercizi: [{ id: 'hack-squat', serie: 4 }, { id: 'chin-up', serie: 3 }] as unknown as GiornoPiatto['esercizi'],
  };
  const ctx = { adesso: ORA, oggi: '2026-11-25', scheda: sc, settimana: 6, schedaSettimana: { id: 2, giorni: [] }, fuori: 'dopo', daSeduta: null, rev: 0 } as Contesto;
  it('crea con id oggi-uid, scheda e settimana dal Contesto, serie vuote; luogo se riconosciuto', () => {
    const s = st();
    const n = assicuraSessione(s, giorno, ctx, { id: 'l1', nome: 'Palestra Prova 1' }, () => 'abc1234');
    expect(n).toEqual({
      id: '2026-11-25-abc1234', data: '2026-11-25', scheda: 2, giorno: 'A', settimana: 6, chiusa: false, inizio: null, fine: null,
      esercizi: { 'hack-squat': [S(null, null, false), S(null, null, false), S(null, null, false), S(null, null, false)], 'chin-up': [S(null, null, false), S(null, null, false), S(null, null, false)] },
      luogoId: 'l1', luogoNome: 'Palestra Prova 1',
    });
    expect(s.sessioni).toEqual([n]);
  });
  it('trova quella esistente, allunga le serie senza mai troncare, scrive il luogo mancante (C-35)', () => {
    const es = aperta({ id: 'x', data: '2026-11-25', esercizi: { 'hack-squat': [S(10, 5)], 'chin-up': [S(1, 1), S(1, 1), S(1, 1), S(1, 1), S(1, 1)] } });
    const s = st(es);
    const n = assicuraSessione(s, giorno, ctx, { id: 'l2', nome: 'Palestra Prova 2' }, () => 'mai');
    expect(n).toBe(es);
    expect(n.esercizi['hack-squat']).toHaveLength(4);
    expect(n.esercizi['hack-squat']![0]).toEqual(S(10, 5));
    expect(n.esercizi['chin-up']).toHaveLength(5);
    expect(n).toMatchObject({ luogoId: 'l2', luogoNome: 'Palestra Prova 2' });
    assicuraSessione(s, giorno, ctx, { id: 'l3', nome: 'Altra' }, () => 'mai');
    expect(n.luogoId).toBe('l2');                                          // un luogo già scritto non si cambia
    expect(s.sessioni).toHaveLength(1);
  });
  it('uidSeduta: 7 caratteri base 36 (r.1056)', () => {
    expect(uidSeduta()).toMatch(/^[0-9a-z]{1,7}$/);
  });
});

describe('sessioneInCorso (C-05, C-16): unica definizione', () => {
  it('una dimenticata di giorni fa non è in corso', () => {
    const dim = aperta({ data: '2026-11-20', inizio: istante('2026-11-20', '18:00'), esercizi: { x: [S(10, 5)] } });
    expect(sessioneInCorso(st(dim), ORA)).toBeNull();
  });
  it('una bozza vecchia non è in corso; una di oggi senza segnali né inizio nemmeno', () => {
    expect(sessioneInCorso(st(aperta({ data: '2026-11-18', note: 'nota di prova' })), ORA)).toBeNull();
    expect(sessioneInCorso(st(aperta({ data: '2026-11-25' })), ORA)).toBeNull();
  });
  it('di oggi con un segnale o con inizio → in corso', () => {
    expect(sessioneInCorso(st(aperta({ id: 'n', data: '2026-11-25', note: 'nota di prova' })), ORA)?.id).toBe('n');
    expect(sessioneInCorso(st(aperta({ id: 'i', data: '2026-11-25', inizio: ORA - 60e3 })), ORA)?.id).toBe('i');
  });
  it('due candidate: la più recente per (ancora ?? inizio ?? 0), poi più serie fatte, poi l\'ordine', () => {
    const vecchia = aperta({ id: 'v', data: '2026-11-25', inizio: ORA - 3600e3, esercizi: { x: [S(1, 1), S(1, 1), S(1, 1)] } });
    const nuova = aperta({ id: 'n', data: '2026-11-25', inizio: ORA - 600e3, ancora: ORA - 300e3, esercizi: { x: [S(1, 1)] } });
    expect(sessioneInCorso(st(vecchia, nuova), ORA)?.id).toBe('n');
    const p1 = aperta({ id: 'p1', data: '2026-11-25', note: 'a' });
    const p2 = aperta({ id: 'p2', data: '2026-11-25', esercizi: { x: [S(1, 1, false), S(1, 1)] } });
    expect(sessioneInCorso({ ...st(), sessioni: [p1, p2] }, ORA)?.id).toBe('p2');
    const q1 = aperta({ id: 'q1', data: '2026-11-25', note: 'a' }), q2 = aperta({ id: 'q2', data: '2026-11-25', note: 'b' });
    expect(sessioneInCorso({ ...st(), sessioni: [q1, q2] }, ORA)?.id).toBe('q1');
  });
  it('dopo mezzanotte la seduta iniziata ieri sera resta in corso (N-08)', () => {
    const s = aperta({ id: 's', data: '2026-11-25', inizio: istante('2026-11-25', '23:50'), ancora: istante('2026-11-25', '23:52'), esercizi: { x: [S(1, 1)] } });
    expect(sessioneInCorso(st(s), istante('2026-11-26', '00:10'))?.id).toBe('s');
  });
});

describe('ordinaSessioni (INV-012, C-31)', () => {
  it('(data, inizio ?? 0), stabile, senza spareggio per id: a parità resta l\'ordine di inserimento', () => {
    const s = (id: string, data: string, inizio: number | null): Sessione => aperta({ id, data, inizio });
    const x = [s('z', '2026-11-02', null), s('a', '2026-11-01', 5), s('m', '2026-11-02', null), s('b', '2026-11-01', null), s('c', '2026-11-02', 3)];
    expect(ordinaSessioni(x).map((q) => q.id)).toEqual(['b', 'a', 'z', 'm', 'c']);
    expect(x.map((q) => q.id)).toEqual(['z', 'a', 'm', 'b', 'c']);        // nuovo array
    // collisioni come la 1.0 (Array.prototype.sort è stabile): stesso confronto di r.1617
    const unoZero = [...x].sort((p, q) => (p.data !== q.data ? (p.data < q.data ? -1 : 1) : ((p.inizio ?? 0) - (q.inizio ?? 0))));
    expect(ordinaSessioni(x)).toEqual(unoZero);
  });
});
