// Settimana ancorata alla prima serie completata (bp-1 §7, §18 A1–A8; C-06, D-17, N-09).
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { mezzogiornoDi } from '../../src/catalogo/calendario.ts';
import { aggiornaAncora, completaAncora, haLavoro } from '../../src/persistenza/ancora.ts';
import type { Sessione } from '../../src/types.ts';
import { S, istante, seduta } from '../fabbrica/sintetico.ts';

const aperta = (o: Partial<Sessione> = {}): Sessione => ({
  ...seduta({ data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, inizio: null, chiusa: false, esercizi: { 'hack-squat': [S(10, 6, false), S(10, 6, false)] } }),
  ...o,
});
const spunta = (s: Sessione, i: number, fatta = true): void => { s.esercizi['hack-squat']![i]!.fatta = fatta; };

describe('aggiornaAncora (bp-1 §7.2)', () => {
  it('A1 prima spunta → ancora, data e settimana ricalcolate, inizio riempito se mancava', () => {
    const s = aperta({ data: '2026-11-02', settimana: 3 });
    const t = istante('2026-11-10', '18:30');
    spunta(s, 0);
    expect(aggiornaAncora(s, t, catalogo)).toBe('ancorata');
    expect(s).toMatchObject({ ancora: t, data: '2026-11-10', settimana: 5, inizio: t, scheda: 2 });
    const conInizio = aperta({ inizio: istante('2026-11-03', '18:00') });
    spunta(conInizio, 0);
    aggiornaAncora(conInizio, istante('2026-11-03', '18:20'), catalogo);
    expect(conInizio.inizio).toBe(istante('2026-11-03', '18:00'));
  });
  it('A2 seduta creata 23:55 (valore scritto), prima spunta 00:05 → data del giorno dopo', () => {
    const s = aperta({ data: '2026-11-08', settimana: 4 });
    spunta(s, 0);
    aggiornaAncora(s, istante('2026-11-09', '00:05'), catalogo);
    expect(s).toMatchObject({ data: '2026-11-09', settimana: 5 });
  });
  it('A3 prima spunta 23:58, altre serie dopo mezzanotte → data invariata', () => {
    const s = aperta({ data: '2026-11-08' });
    spunta(s, 0);
    aggiornaAncora(s, istante('2026-11-08', '23:58'), catalogo);
    spunta(s, 1);
    expect(aggiornaAncora(s, istante('2026-11-09', '00:20'), catalogo)).toBe('invariata');
    expect(s).toMatchObject({ data: '2026-11-08', settimana: 4, ancora: istante('2026-11-08', '23:58') });
  });
  it('A4 togli tutte le spunte → rilasciata (data resta); rispunta → rifissata', () => {
    const s = aperta();
    spunta(s, 0);
    aggiornaAncora(s, istante('2026-11-03', '18:00'), catalogo);
    spunta(s, 0, false);
    expect(aggiornaAncora(s, istante('2026-11-03', '18:01'), catalogo)).toBe('rilasciata');
    expect(s.ancora).toBeUndefined();
    expect(s.data).toBe('2026-11-03');
    spunta(s, 0);
    expect(aggiornaAncora(s, istante('2026-11-03', '18:03'), catalogo)).toBe('ancorata');
    expect(s.ancora).toBe(istante('2026-11-03', '18:03'));
  });
  it('A5 seduta chiusa → mai toccata', () => {
    const s = aperta({ chiusa: true, data: '2026-11-01' });
    spunta(s, 0);
    const prima = structuredClone(s);
    expect(aggiornaAncora(s, istante('2026-11-20'), catalogo)).toBe('invariata');
    expect(s).toEqual(prima);
  });
  it('A6 cambio scheda a mezzanotte → scheda invariata, settimana limitata a 6', () => {
    const s = aperta({ data: '2026-10-11', settimana: 6, scheda: 1, esercizi: { 'leg-press': [S(60, 12, false)] } });
    s.esercizi['leg-press']![0]!.fatta = true;
    aggiornaAncora(s, istante('2026-10-12', '00:03'), catalogo);
    expect(s).toMatchObject({ scheda: 1, data: '2026-10-12', settimana: 6 });
  });
  it('A7 solo RT chiuso con sec > 0 → ancorata; sec 0 non è lavoro', () => {
    const s = aperta({ rt: { 'push-up-ginocchia': { reps: 30, sec: 0, start: null } } });
    expect(haLavoro(s)).toBe(false);
    s.rt!['push-up-ginocchia']!.sec = 412;
    expect(aggiornaAncora(s, istante('2026-11-03', '19:00'), catalogo)).toBe('ancorata');
  });
  it('idempotente', () => {
    const s = aperta();
    spunta(s, 0);
    aggiornaAncora(s, istante('2026-11-03', '18:00'), catalogo);
    const uno = structuredClone(s);
    aggiornaAncora(s, istante('2026-11-04', '18:00'), catalogo);
    expect(s).toEqual(uno);
  });
});

describe('completaAncora (C-06): ciò che arriva da fuori non si riancora mai ad «adesso»', () => {
  it('A8 seduta aperta migrata con serie fatte → ancora = inizio, data e settimana intatte', () => {
    const s = aperta({ data: '2026-10-10', settimana: 1, inizio: istante('2026-10-10', '19:00') });
    spunta(s, 0);
    expect(completaAncora(s)).toBe(true);
    expect(s).toMatchObject({ ancora: istante('2026-10-10', '19:00'), data: '2026-10-10', settimana: 1 });
  });
  it('senza inizio → mezzogiorno della data', () => {
    const s = aperta({ data: '2026-10-10', settimana: 1 });
    spunta(s, 0);
    completaAncora(s);
    expect(s.ancora).toBe(mezzogiornoDi('2026-10-10'));
    expect(s.inizio).toBeNull();
  });
  it('chiusa, senza lavoro o già ancorata → niente', () => {
    const chiusa = aperta({ chiusa: true });
    spunta(chiusa, 0);
    expect(completaAncora(chiusa)).toBe(false);
    expect(completaAncora(aperta())).toBe(false);
    const gia = aperta({ ancora: 1.76e12 });
    spunta(gia, 0);
    expect(completaAncora(gia)).toBe(false);
    expect(gia.ancora).toBe(1.76e12);
  });
  it('dopo completaAncora una modifica del lavoro non la sposta: aggiornaAncora vede l\'ancora già fissata', () => {
    const s = aperta({ data: '2026-10-10', settimana: 1 });
    spunta(s, 0);
    completaAncora(s);
    spunta(s, 1);
    expect(aggiornaAncora(s, istante('2026-11-25', '10:00'), catalogo)).toBe('invariata');
    expect(s.data).toBe('2026-10-10');
  });
});
