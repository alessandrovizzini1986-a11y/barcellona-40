// La rampa di riscaldamento non conta mai (bp-4 §7.4, §7.6, T13): con passi da 999 kg in sessione.rampa ogni conto
// della 2.0 resta identico a quello della stessa storia senza rampa.
import { describe, expect, it } from 'vitest';
import type { Dominio, EsConProg, EsRT, PassoRampaFatto, Sessione } from '../../src/types.ts';
import { creaBriefing, proietta } from '../../src/dominio/briefing.ts';
import { esitoEs } from '../../src/dominio/esiti.ts';
import { serieDirette } from '../../src/dominio/landmark.ts';
import { aderenza, statSessione, volumeGruppi } from '../../src/dominio/metriche.ts';
import { serieSettimanali } from '../../src/dominio/muscoli.ts';
import { haProg } from '../../src/dominio/target.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { scenarioB, storiaCasuale } from '../fabbrica/sintetico.ts';
import { catalogoV1, contestoA, dominioSu, ms, scheda, sedutaCompleta } from './aiuti.ts';

const ENORME: PassoRampaFatto[] = [{ kg: 999, rip: 8, fatta: true }, { kg: 999, rip: 4, fatta: true }, { kg: 999, rip: 2, fatta: false }];

/** La stessa seduta con una rampa enorme su ogni esercizio (anche su uno che non c'è nella seduta). */
const conRampa = (s: Sessione): Sessione => ({
  ...s, rampa: Object.fromEntries([...Object.keys(s.esercizi), 'leg-press'].map((id) => [id, ENORME.map((p) => ({ ...p }))])),
});

const ORA = '2026-11-20T18:00:00';

function storia(): Sessione[] {
  const d0 = dominioSu([]);
  const complete = [
    sedutaCompleta(d0, 1, 'A', 6, '2026-10-05'), sedutaCompleta(d0, 1, 'B', 6, '2026-10-08'),
    sedutaCompleta(d0, 2, 'A', 6, '2026-11-17'), sedutaCompleta(d0, 2, 'B', 6, '2026-11-19'),
  ];
  return [...scenarioB().sessioni, ...complete, ...storiaCasuale(20261127, 60, [scheda(1), scheda(2)])];
}

/** Tutti i conti, come dati confrontabili (le sedute si riducono all'id). */
function conti(d: Dominio, inCorso: Sessione | null): unknown {
  const ctx = contestoA(d, ORA);
  const r = d.record();
  const ids = catalogoV1.schede.flatMap((sc) => sc.giorni.flatMap((g) => g.esercizi));
  const settimane = [1, 2, 3, 4, 5, 6];
  const rif = ['2026-10-08', '2026-10-25', '2026-11-19', '2026-11-20'];
  return {
    stat: d.sessioni().map((s) => [s.id, statSessione(s)]),
    aderenza: d.sessioni().map((s) => [s.id, aderenza(d, s)]),
    esiti: d.sessioni().map((s) => Object.keys(s.esercizi).map((id) => esitoEs(d, ctx, s, id))),
    volumeGruppi: [volumeGruppi(d, 28, ms(ORA)), volumeGruppi(d, 0, ms(ORA))],
    record: ids.map((e) => {
      const x = r.es(e.id);
      return [r.recordCarico(e.id), r.recordRip(e.id), x.kg, x.ripMax, x.e1rm, x.precedente?.id ?? null];
    }),
    volume: [r.recordVolume(), ...d.sessioni().map((s) => r.recordVolume(s.id))],
    prima: d.sessioni().flatMap((s) => ids.map((e) => [r.primaPerEsito(e.id, s), r.primaPerCompilata(e.id, s)])),
    statoProg: ids.filter((e): e is EsConProg => haProg(e)).map((e) => settimane.map((w) => d.statoProg(e, w))),
    targetRT: ids.filter((e): e is EsRT => e.tipo === 'rt').map((e) => settimane.map((w) => d.targetRT(w, e))),
    mappe: rif.flatMap((x) => (['7g', 'media4'] as const).map((f) => serieSettimanali(d, x, f, inCorso))),
    dirette: rif.map((x) => serieDirette(serieSettimanali(d, x, '7g', inCorso))),
    briefing: (['scheda-corrente', 'ultime-8-settimane', 'tutto'] as const).map((a) => creaBriefing(proietta(d, ctx, a))),
  };
}

describe('invarianza con una rampa da 999 kg (bp-4 §7.6)', () => {
  it('statSessione, volumeGruppi, aderenza, esitoEs, record, statoProg, targetRT, serieSettimanali, serieDirette, creaBriefing', () => {
    const senza = storia();
    const con = senza.map(conRampa);
    const inCorso = sedutaCompleta(dominioSu([]), 2, 'A', 6, '2026-11-20', { id: 'in-corso', chiusa: false });
    const a = conti(dominioSu(senza), inCorso);
    const b = conti(dominioSu(con), conRampa(inCorso));
    expect(b).toEqual(a);
    // la storia ha davvero dentro qualcosa da contare
    expect(con.every((s) => s.rampa?.['leg-press']?.length === 3)).toBe(true);
    expect((a as { volume: number[] }).volume[0]).toBeGreaterThan(0);
  });
  it('anche sul catalogo completo (con eventuali schede nuove) i conti non vedono la rampa', () => {
    const senza = storia();
    const da = dominioSu(senza, catalogo), db = dominioSu(senza.map(conRampa), catalogo);
    const ctx = contestoA(da, ORA);
    expect(creaBriefing(proietta(db, contestoA(db, ORA), 'tutto'))).toBe(creaBriefing(proietta(da, ctx, 'tutto')));
    expect(serieSettimanali(db, '2026-11-20', '7g', null)).toEqual(serieSettimanali(da, '2026-11-20', '7g', null));
  });
});
