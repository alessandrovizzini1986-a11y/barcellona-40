// Modelli puri dello Storico (contratto §3.12, bp-4 §6.2, §6.4; INV-159, INV-163…166): sommari delle sedute, memo
// dell'aderenza (una volta per seduta fra due invalidazioni), soglie dei colori, settimane e scheda di una seduta.
import { describe, expect, it } from 'vitest';
import type { Dominio, Sessione } from '../../src/types.ts';
import { schedaDiSessione, settDi as settDiP01, settimanaDi as settimanaDiP01 } from '../../src/catalogo/calendario.ts';
import { colpoDOcchio } from '../../src/ui/storico/colpo-occhio.ts';
import {
  chiuseRecenti, classeAderenza, durataMin, schedaDi, settDi, settimanaDi, sommariStorico,
} from '../../src/ui/storico/modello.ts';
import { riepilogoTop } from '../../src/ui/storico/sedute.ts';
import { S, istante, seduta, storiaCasuale } from '../fabbrica/sintetico.ts';
import { SCHEDE_V1, contestoA, dominioSu, ms } from './aiuti.ts';

const sedute = (): Sessione[] => [
  { ...seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] } }),
    luogoNome: 'Palestra <Prova>', pt: true },
  seduta({ data: '2026-11-12', settimana: 5, giorno: 'B', scheda: 2, inizio: null, esercizi: { 'dip-assistiti': [S(-30, 6)] } }),
  seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(22.5, 6)] } }),
  seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } }),
];

/** Conta le volte che la memo del dominio calcola davvero la chiave `chiave`. */
function contaMemo(d: Dominio, chiave: string): Map<string, number> {
  const conti = new Map<string, number>();
  const originale = d.memoSeduta.bind(d);
  d.memoSeduta = <T>(s: Sessione, k: string, calcola: () => T): T => originale(s, k, () => {
    if (k === chiave) conti.set(s.id, (conti.get(s.id) ?? 0) + 1);
    return calcola();
  });
  return conti;
}

describe('sommariStorico (INV-166, bp-4 §6.1)', () => {
  it('le sole chiuse, dalla più recente, coi campi del <summary>', () => {
    const d = dominioSu(sedute());
    const ctx = contestoA(d, '2026-11-20T18:00:00');
    const m = sommariStorico({ dominio: d, contesto: () => ctx });
    expect(m.map((x) => x.id)).toEqual(['2026-11-12-B', '2026-11-10-A', '2026-09-01-A']);
    expect(m[1]).toEqual({
      id: '2026-11-10-A', data: '2026-11-10', giornoTxt: 'Giorno A', pt: true, aderenzaPct: 100, schedaNome: 'Scheda 2',
      settimana: 5, serie: 4, vol: 20 * 6 * 3 + 20 * 9, oraInizio: '18:00', durataMin: 60, luogoNome: 'Palestra <Prova>',
    });
    expect(m[0]).toMatchObject({ oraInizio: null, durataMin: null, luogoNome: null, pt: false, vol: 0 });
    expect(m[2]).toMatchObject({ schedaNome: 'Scheda 1', settimana: 1, giornoTxt: 'Giorno A' });
  });

  it('bp-4 §6.4: aderenza calcolata una volta per seduta fra due invalidazioni, di nuovo dopo invalida()', () => {
    const d = dominioSu(storiaCasuale(4, 30, SCHEDE_V1));
    const conti = contaMemo(d, 'aderenza');
    const ctx = contestoA(d, '2026-11-20T18:00:00');
    const s = { dominio: d, contesto: () => ctx };
    sommariStorico(s);
    sommariStorico(s);
    colpoDOcchio(d, ctx);
    riepilogoTop(d, ms('2026-11-20T18:00:00'));
    const chiuse = chiuseRecenti(d);
    expect(chiuse.length).toBeGreaterThan(10);
    for (const x of chiuse) expect(conti.get(x.id), x.id).toBe(1);
    d.invalida();
    sommariStorico(s);
    for (const x of chiuse) expect(conti.get(x.id), x.id).toBe(2);
  });

  it('una seduta aperta non si memorizza (si ricalcola sempre) e non entra nei sommari', () => {
    const d = dominioSu(sedute());
    const ctx = contestoA(d, '2026-11-20T18:00:00');
    expect(sommariStorico({ dominio: d, contesto: () => ctx }).some((x) => x.id === '2026-11-17-A')).toBe(false);
  });
});

describe('piccoli calcoli', () => {
  it('durataMin (r.2865): almeno 1 minuto, null senza inizio o fine', () => {
    expect(durataMin({ inizio: 1000, fine: 1000 + 61 * 60000 })).toBe(61);
    expect(durataMin({ inizio: 1000, fine: 1000 + 10_000 })).toBe(1);
    expect(durataMin({ inizio: null, fine: 5000 })).toBeNull();
    expect(durataMin({ inizio: 5000, fine: null })).toBeNull();
  });

  it('INV-159/166: soglie di colore dell\'aderenza (≥ 95 a target, 75–94 quasi, < 75 sotto, null a target)', () => {
    expect([null, 100, 95, 94, 75, 74, 0].map(classeAderenza)).toEqual(['', '', '', 'mid', 'mid', 'low', 'low']);
  });

  it('schedaDi, settDi e settimanaDi coincidono con quelli di catalogo/calendario.ts (copie locali, §3.0)', () => {
    const d = dominioSu([]);
    const casi: Sessione[] = [
      ...storiaCasuale(9, 40, SCHEDE_V1),
      { ...seduta({ data: '2026-10-20', settimana: 0, giorno: 'A', scheda: 0, esercizi: { 'leg-press': [S(60, 10, false)], 'hack-squat': [S(10, 6)] } }) },
      { ...seduta({ data: '2026-09-02', settimana: 0, giorno: 'A', scheda: 0, esercizi: {} }), rt: { 'push-up-ginocchia': { reps: 1, sec: 1, start: null } } },
      seduta({ data: '2026-12-01', settimana: 0, giorno: 'A', scheda: 0, esercizi: { 'ignoto': [S(1, 1)] } }),
    ];
    for (const x of casi) {
      expect(schedaDi(d, x).id, x.id).toBe(schedaDiSessione(x, d.cat));
      expect(settDi(d, x), x.id).toBe(settDiP01(x, d.cat));
    }
    for (const iso of ['2026-08-30', '2026-08-31', '2026-10-11', '2026-10-25', '2026-10-26', '2027-03-29']) {
      for (const sc of SCHEDE_V1) expect(settimanaDi(iso, sc), iso).toBe(settimanaDiP01(iso, sc));
    }
    expect(istante('2026-10-25', '12:00')).toBe(new Date('2026-10-25T12:00').getTime());
  });
});
