// «Il percorso di oggi» (22/12): altezze, linea dell'ultima volta, prossima serie, salti e arrivo sul ritmo vero.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { costruisciModelloAllenamento } from '../../src/ui/allenamento/modello.ts';
import { modelloPercorso, percorsoHtml, puntoCavallo, ritmo, type ModelloPercorso } from '../../src/ui/allenamento/percorso.ts';
import { S, banco, ms, seduta } from './aiuti.ts';

const ORA = '2026-12-22T19:30:00', ST = 'stacchi-rumeni-bilanciere';
const stacchi = (n: number, piu = 0) => [45, 50, 55, 60, 65].slice(0, n).map((k) => S(k + piu, 7));
/** Seduta B dell'11/12 durata il doppio del piano: 5 serie di stacchi. */
const passata = (volte: number): Sessione => {
  const rec = catalogo.defById(ST)?.rec ?? 0, inizio = ms('2026-12-11T18:00:00');
  return { ...seduta({ id: 'p', data: '2026-12-11', giorno: 'B', settimana: 3, scheda: 3, esercizi: { [ST]: stacchi(5), 'chin-up-box': [S(null, 3), S(null, 3)] } }),
    inizio, fine: inizio + 5 * (rec + 40) * 1000 * volte + 2 * ((catalogo.defById('chin-up-box')?.rec ?? 0) + 40) * 1000 * volte };
};
function percorso(esercizi: Sessione['esercizi'] | null, extra: Partial<Sessione> = {}, volte = 2): ModelloPercorso {
  const oggi = esercizi ? [{ ...seduta({ id: 'o', data: '2026-12-22', giorno: 'B', settimana: 4, scheda: 3, esercizi }), chiusa: false, fine: null, inizio: ms('2026-12-22T19:00:00'), ...extra }] : [];
  const b = banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [passata(volte), ...oggi] });
  const m = modelloPercorso(b.dominio, costruisciModelloAllenamento(b.s), 3, ms(ORA));
  if (!m) throw new Error('nessun percorso');
  return m;
}

describe('il percorso di oggi', () => {
  it('una cima per serie; il superset è una montagna sola con A e B alternate', () => {
    const m = percorso(null);
    expect(m.passi).toHaveLength(m.passi.filter((p) => !p.fatta).length);
    expect(m.monti).toHaveLength(6);                                        // 7 esercizi, due in superset
    const ss = m.monti[4]?.passi.map((i) => m.passi[i]?.exId);
    expect(ss?.slice(0, 3)).toEqual(['alzate-laterali-emom', 'curl-hammer', 'alzate-laterali-emom']);
    expect(m.passi.every((p, i) => i === 0 || p.x > (m.passi[i - 1]?.x ?? 0))).toBe(true);
    expect(m.passi.every((p) => p.h > 0 && p.h <= 1)).toBe(true);
  });
  it('gli stacchi salgono fino alla serie più pesante; i chin up (4 contro 3) stanno sopra l\'ultima volta', () => {
    const m = percorso(null), h = m.passi.filter((p) => p.exId === ST).map((p) => p.h);
    expect([...h].sort((a, b) => a - b)).toEqual(h);
    expect(h[4]).toBe(1);
    const chin = m.passi.find((p) => p.exId === 'chin-up-box');
    expect(chin?.h).toBe(1);
    expect(chin?.prima).toBeCloseTo(0.75);
  });
  it('il cavallo parte da valle, poi sta sulla prossima serie; le serie più pesanti di prima si contano', () => {
    const fermo = percorso(null);
    expect(puntoCavallo(fermo).x).toBeLessThan(fermo.passi[0]?.x ?? 0);           // non fa mai un passo indietro
    const m = percorso({ [ST]: [...stacchi(2, 5), ...Array.from({ length: 3 }, () => S(null, null, false))] });
    expect(m.passi[m.qui]).toMatchObject({ exId: ST, i: 2 });
    expect(puntoCavallo(m).x).toBe(m.passi[2]?.x);
    expect(m.sopra).toBe(2);
    expect(percorsoHtml(m)).toContain('▲ 2 serie sopra');
    expect(percorsoHtml(m).match(/<rect /g)).toHaveLength(2);
  });
  it('ritmo: durata vera / durata del piano, solo sedute utili; 1 senza storia', () => {
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [passata(2)] });
    expect(ritmo(b.dominio, 'B', 3)).toBeCloseTo(2);
    expect(ritmo(banco({ cat: catalogo, ora: ORA }).dominio, 'B', 3)).toBe(1);
  });
  it('ritmo: conta il lavoro, dalla prima serie fatta; riscaldamento e avvicinamento fra «Inizia» e la prima serie no', () => {
    // la stessa seduta, ma con «Inizia» toccato 20 minuti prima della prima serie (la guida: riscaldamento, poi le serie)
    const p = passata(2), conGuida: Sessione = { ...p, inizio: (p.inizio ?? 0) - 20 * 60_000, ancora: p.inizio ?? 0 };
    expect(ritmo(banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [conGuida] }).dominio, 'B', 3)).toBeCloseTo(2);
    // oggi: tre serie in 12 minuti dalla prima, dopo 18 minuti di riscaldamento; il ritmo di oggi non li conta
    const tre = { [ST]: [...stacchi(3), S(null, null, false), S(null, null, false)] };
    const senza = percorso(tre, { inizio: ms(ORA) - 12 * 60_000 });
    const con = percorso(tre, { inizio: ms(ORA) - 30 * 60_000, ancora: ms(ORA) - 12 * 60_000 });
    expect(con.arrivo).toBe(senza.arrivo);
  });
  it('arrivo: segue il ritmo e un esercizio saltato lo anticipa e non si propone più', () => {
    expect((percorso(null).arrivo - ms(ORA)) / (percorso(null, {}, 1.5).arrivo - ms(ORA))).toBeCloseTo(2 / 1.5);
    const e = { [ST]: stacchi(5) };
    const con = percorso(e, { saltati: { 'dip-elastico-amrap': true } });
    expect(con.arrivo).toBeLessThan(percorso(e).arrivo);
    expect(con.passi[con.qui]?.exId).toBe('chin-up-box');
  });
  it('tutto fatto: traguardo', () => {
    const vuoto = percorso(null);
    const m: ModelloPercorso = { ...vuoto, qui: -1, passi: vuoto.passi.map((p) => ({ ...p, fatta: true })) };
    expect(percorsoHtml(m)).toContain('Arrivato!');
    expect(percorsoHtml(m)).toContain('traguardo');
  });
});
