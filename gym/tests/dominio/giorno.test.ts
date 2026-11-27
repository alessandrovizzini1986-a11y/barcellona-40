// Giorni ed esercizi (INV-043, INV-044, INV-060…062, INV-070, INV-073, INV-132).
import { describe, expect, it } from 'vitest';
import type { GiornoPiatto, Sessione } from '../../src/types.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { exById, giornoCorrente, nomeGiorno, tuttiEs } from '../../src/dominio/esercizi.ts';
import {
  esercizioAttivo, esercizioFinito, giornoAlBoot, giornoCompleto, giornoSuggerito, partnerDi, serieFatte, stimaMinuti,
  ultimaVoltaGiorno,
} from '../../src/dominio/giorno.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, ms } from './aiuti.ts';

let n = 0;
const sed = (data: string, giorno: string, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ data, settimana: 1, giorno, scheda: 2, esercizi, seme: n++ }), ...extra });
const giorno = (id: string, ora = '2026-11-03T18:00:00'): GiornoPiatto => {
  const d = dominioSu([]);
  const g = giornoCorrente(contestoA(d, ora), id);
  if (!g) throw new Error(id);
  return g;
};

describe('giornoSuggerito (INV-061) e giornoAlBoot (INV-062)', () => {
  it('nessuna seduta → il primo; ultima chiusa A → B; B → A; altre schede ignorate', () => {
    expect(giornoSuggerito(dominioSu([]), contestoA(dominioSu([]), '2026-11-03T18:00:00'))).toBe('A');
    const conA = dominioSu([sed('2026-10-13', 'A', {}), sed('2026-10-14', 'B', {}, { chiusa: false })]);
    expect(giornoSuggerito(conA, contestoA(conA, '2026-11-03T18:00:00'))).toBe('B');
    const conB = dominioSu([sed('2026-10-13', 'B', {}), seduta({ data: '2026-10-14', settimana: 6, giorno: 'B', scheda: 1, esercizi: {} })]);
    expect(giornoSuggerito(conB, contestoA(conB, '2026-11-03T18:00:00'))).toBe('A');
  });
  it('al boot: la seduta aperta di oggi con serie fatte; poi quella con un tick di riscaldamento; altrimenti il suggerito', () => {
    const chiusaA = sed('2026-11-01', 'A', {});
    const ctx = (d: ReturnType<typeof dominioSu>) => contestoA(d, '2026-11-03T18:00:00');
    const conSerie = dominioSu([chiusaA, sed('2026-11-03', 'A', { 'hack-squat': [S(10, 6)] }, { chiusa: false })]);
    expect(giornoAlBoot(conSerie, ctx(conSerie))).toBe('A');
    const conWarm = dominioSu([chiusaA, sed('2026-11-03', 'A', {}, { chiusa: false, warm: { w0: true } })]);
    expect(giornoAlBoot(conWarm, ctx(conWarm))).toBe('A');
    const vuota = dominioSu([chiusaA, sed('2026-11-03', 'A', {}, { chiusa: false, warm: { w0: false } })]);
    expect(giornoAlBoot(vuota, ctx(vuota))).toBe('B');
  });
  it('al boot: fra due aperte di oggi vince quella con serie fatte anche se dopo; un giorno che non è nella scheda → il suggerito', () => {
    const chiusaB = sed('2026-11-01', 'B', {});                                 // suggerito: A
    const ctx = (d: ReturnType<typeof dominioSu>) => contestoA(d, '2026-11-03T18:00:00');
    const due = dominioSu([chiusaB,
      sed('2026-11-03', 'A', {}, { chiusa: false, inizio: ms('2026-11-03T17:00:00'), warm: { w0: true } }),
      sed('2026-11-03', 'B', { 'hack-squat': [S(10, 6)] }, { chiusa: false, inizio: ms('2026-11-03T17:30:00') })]);
    expect(giornoAlBoot(due, ctx(due))).toBe('B');
    const ignoto = dominioSu([chiusaB, sed('2026-11-03', 'X', { 'hack-squat': [S(10, 6)] }, { chiusa: false })]);
    expect(giornoAlBoot(ignoto, ctx(ignoto))).toBe('A');
  });
  it('al boot: la seduta di ieri vale solo se iniziata da meno di 12 ore', () => {
    const ieri = (ora: string) => sed('2026-11-02', 'A', { 'hack-squat': [S(10, 6)] }, { chiusa: false, inizio: ms(ora) });
    const ok = dominioSu([sed('2026-11-01', 'A', {}), ieri('2026-11-02T23:00:00')]);
    expect(giornoAlBoot(ok, contestoA(ok, '2026-11-03T00:30:00'))).toBe('A');
    const vecchia = dominioSu([sed('2026-11-01', 'A', {}), ieri('2026-11-02T10:00:00')]);
    expect(giornoAlBoot(vecchia, contestoA(vecchia, '2026-11-03T00:30:00'))).toBe('B');
  });
});

describe('esercizio attivo (INV-073) e completamento (INV-132)', () => {
  it('superset A5: sei spunte alternate A, B, A, B, A, B', () => {
    const g = giorno('A');
    const fatto = (k: number, tot: number) => Array.from({ length: tot }, (_, i) => S(null, 8, i < k));
    const base: Sessione['esercizi'] = {};
    for (const e of g.esercizi.slice(0, 4)) base[e.id] = fatto(e.serie, e.serie);
    const s = sed('2026-11-03', 'A', { ...base, 'australian-pull-up': fatto(0, 3), 'push-up-sbarra': fatto(0, 3) }, { chiusa: false });
    const sequenza: string[] = [];
    for (let i = 0; i < 6; i++) {
      const id = esercizioAttivo(g, s);
      if (!id) break;
      sequenza.push(id);
      const arr = s.esercizi[id] ?? [];
      const x = arr.find((y) => !y.fatta);
      if (x) x.fatta = true;
    }
    expect(sequenza).toEqual(['australian-pull-up', 'push-up-sbarra', 'australian-pull-up', 'push-up-sbarra', 'australian-pull-up', 'push-up-sbarra']);
    expect(esercizioAttivo(g, s)).toBe('curl-ez');
  });
  it('senza seduta il primo; tutto fatto → null', () => {
    const g = giorno('A');
    expect(esercizioAttivo(g, null)).toBe('hack-squat');
    const tutto = sed('2026-11-03', 'A', Object.fromEntries(g.esercizi.map((e) => [e.id, Array.from({ length: e.serie }, () => S(1, 1))])));
    expect(esercizioAttivo(g, tutto)).toBeNull();
    expect(giornoCompleto(g, tutto)).toBe(true);
    expect(giornoCompleto(g, null)).toBe(false);
  });
  it('RT completo con sec > 0 (INV-132): S1 giorno B può dirsi completo', () => {
    const d = dominioSu([]);
    const b = giornoCorrente(calcolaContesto(d, ms('2026-09-22T18:00:00'), null), 'B');
    if (!b) throw new Error('B');
    const rt = b.esercizi.find((e) => e.tipo === 'rt');
    if (!rt) throw new Error('rt');
    const es = Object.fromEntries(b.esercizi.filter((e) => e.tipo !== 'rt').map((e) => [e.id, Array.from({ length: e.serie }, () => S(1, 1))]));
    const s = seduta({ data: '2026-09-22', settimana: 4, giorno: 'B', scheda: 1, esercizi: es, chiusa: false });
    expect(esercizioFinito(rt, s)).toBe(false);
    expect(esercizioAttivo(b, s)).toBe(rt.id);
    s.rt = { [rt.id]: { reps: 30, sec: 0, start: 1 } };
    expect(giornoCompleto(b, s)).toBe(false);
    s.rt = { [rt.id]: { reps: 30, sec: 410, start: null } };
    expect(esercizioFinito(rt, s)).toBe(true);
    expect(giornoCompleto(b, s)).toBe(true);
  });
  it('RT ripreso dopo una pausa (sec > 0, cronometro in corsa): non finito, resta l\'esercizio attivo', () => {
    const d = dominioSu([]);
    const b = giornoCorrente(calcolaContesto(d, ms('2026-09-22T18:00:00'), null), 'B');
    if (!b) throw new Error('B');
    const k = b.esercizi.findIndex((e) => e.tipo === 'rt');
    const rt = b.esercizi[k];
    if (!rt) throw new Error('rt');
    const es = Object.fromEntries(b.esercizi.slice(0, k).map((e) => [e.id, Array.from({ length: e.serie }, () => S(1, 1))]));
    const s = seduta({ data: '2026-09-22', settimana: 4, giorno: 'B', scheda: 1, esercizi: es, chiusa: false });
    s.rt = { [rt.id]: { reps: null, sec: 95, start: ms('2026-09-22T18:30:00') } };
    expect(esercizioFinito(rt, s)).toBe(false);
    expect(esercizioAttivo(b, s)).toBe(rt.id);
    s.rt = { [rt.id]: { reps: null, sec: 95, start: null } };
    expect(esercizioFinito(rt, s)).toBe(true);
  });
  it('serieFatte e partnerDi', () => {
    const g = giorno('A');
    const s = sed('2026-11-03', 'A', { 'hack-squat': [S(10, 6), S(10, 6, false), S(10, 6)] });
    expect([serieFatte(s, 'hack-squat'), serieFatte(s, 'chin-up'), serieFatte(null, 'hack-squat')]).toEqual([2, 0, 0]);
    const aus = g.esercizi.find((e) => e.id === 'australian-pull-up'), push = g.esercizi.find((e) => e.id === 'push-up-sbarra');
    const hack = g.esercizi.find((e) => e.id === 'hack-squat');
    if (!aus || !push || !hack) throw new Error('esercizi');
    expect(partnerDi(g, aus)?.id).toBe('push-up-sbarra');
    expect(partnerDi(g, push)?.id).toBe('australian-pull-up');
    expect(partnerDi(g, hack)).toBeNull();
  });
});

describe('prossimo allenamento (INV-070)', () => {
  it('stima dei minuti: Σ serie·((rec || 60) + 40) / 60', () => {
    const g = giorno('A');
    const atteso = Math.round(g.esercizi.reduce((m, e) => m + e.serie * ((e.rec || 60) + 40), 0) / 60);
    expect(stimaMinuti(g)).toBe(atteso);
    expect(stimaMinuti({ id: 'X', nome: 'X', esercizi: [{ ...g.esercizi[0]!, rec: 0, serie: 3 }] })).toBe(5);
  });
  it('ultima volta: mai fatto prima | già fatto oggi | ieri | N giorni fa (di qualunque scheda)', () => {
    const d = dominioSu([seduta({ data: '2026-09-29', settimana: 5, giorno: 'B', scheda: 1, esercizi: {} }), sed('2026-11-01', 'A', {}), sed('2026-11-03', 'X', {}, { chiusa: false })]);
    expect(ultimaVoltaGiorno(d, 'X', '2026-11-03')).toBe('mai fatto prima');
    expect(ultimaVoltaGiorno(d, 'A', '2026-11-01')).toBe('già fatto oggi');
    expect(ultimaVoltaGiorno(d, 'A', '2026-11-02')).toBe('ieri');
    expect(ultimaVoltaGiorno(d, 'A', '2026-11-05')).toBe('4 giorni fa');
    expect(ultimaVoltaGiorno(d, 'B', '2026-10-30')).toBe('31 giorni fa');
  });
});

describe('esercizi della scheda del Contesto (INV-043, INV-044, INV-060)', () => {
  it('giornoCorrente: quello con l\'id, altrimenti il primo; nomeGiorno r.1771', () => {
    const d = dominioSu([]), ctx = contestoA(d, '2026-11-03T18:00:00');
    expect(giornoCorrente(ctx, 'B')?.id).toBe('B');
    expect(giornoCorrente(ctx, 'Z')?.id).toBe('A');
    expect(giornoCorrente(ctx, null)?.id).toBe('A');
    expect(nomeGiorno(ctx, 'A')).toBe('Giorno A');
    expect(nomeGiorno(ctx, 'Z')).toBe('');
    const finto = { ...ctx, schedaSettimana: { id: 9, giorni: [{ id: 'C', nome: 'Spinta', esercizi: [] }] } };
    expect(nomeGiorno(finto, 'C')).toBe('Giorno C · Spinta');
  });
  it('exById: la scheda del Contesto alla sua settimana; una scheda archiviata alla settimana 1', () => {
    const d = dominioSu([]), ctx = contestoA(d, '2026-11-03T18:00:00');
    expect(exById(d, ctx, 'leg-curl-mono')).toBe(d.appiattisci(d.cat.defById('leg-curl-mono')!, 4));
    expect(exById(d, ctx, 'leg-press')).toBe(d.appiattisci(d.cat.defById('leg-press')!, 1));
    expect(exById(d, ctx, 'non-esiste')).toBeNull();
  });
  it('tuttiEs: prima la scheda corrente, poi le archiviate solo con una serie fatta in una seduta chiusa', () => {
    const d = dominioSu([
      seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)], 'pull-up-ass': [S(-60, 8, false)] } }),
      seduta({ data: '2026-09-02', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10)] }, chiusa: false }),
    ]);
    const es = tuttiEs(d, contestoA(d, '2026-11-03T18:00:00'));
    expect(es).toHaveLength(17);
    expect(es.at(-1)).toBe(d.appiattisci(d.cat.defById('leg-press')!, 1));
  });
});
