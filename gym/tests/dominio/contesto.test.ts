// calcolaContesto (C-05, D-40, N-08): «la seduta in corso vince sul calendario»; oggi è sempre la data vera.
// dominioSu lavora sull'universo della 1.0 (S1, S2): il «dopo» del 23–25/11 resta vero anche con una Scheda 3 (§7.6).
import { describe, expect, it } from 'vitest';
import type { Catalogo, SchedaDef } from '../../src/types.ts';
import { FIG, GUIDA, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { tuttiEs } from '../../src/dominio/esercizi.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { catalogoV1, dominioSu, ms, schedeV1 } from './aiuti.ts';

const aperta = (data: string, scheda: number, settimana: number, giorno = 'A') =>
  seduta({ data, scheda, settimana, giorno, chiusa: false, esercizi: { 'hack-squat': [S(10, 6)] }, id: 'in-corso-' + data });

describe('senza seduta in corso: il calendario', () => {
  const d = dominioSu([]);
  it('scheda, settimana e fuori periodo di oggi; daSeduta null', () => {
    const c = calcolaContesto(d, ms('2026-10-19T00:10:00'), null);
    expect(c).toMatchObject({ oggi: '2026-10-19', settimana: 2, fuori: '', daSeduta: null, rev: d.rev });
    expect(c.scheda.id).toBe(2);
    expect(c.schedaSettimana).toBe(d.schedaSettimana(2, c.scheda));
    expect(c.adesso).toBe(ms('2026-10-19T00:10:00'));
  });
  it('prima della prima scheda «prima», dopo la fine «dopo» con la settimana limitata', () => {
    expect(calcolaContesto(d, ms('2026-08-20T10:00:00'), null)).toMatchObject({ fuori: 'prima', settimana: 1, scheda: { id: 1 } });
    expect(calcolaContesto(d, ms('2026-11-25T10:00:00'), null)).toMatchObject({ fuori: 'dopo', settimana: 6, scheda: { id: 2 } });
  });
  it('idempotente', () => {
    const t = ms('2026-11-03T18:00:00');
    expect(calcolaContesto(d, t, null)).toEqual(calcolaContesto(d, t, null));
  });
});

describe('con una seduta in corso: scheda e settimana sono quelle della seduta', () => {
  it('domenica 23:50 → lunedì 00:10: stessa settimana, stessa scheda, stessi target; oggi cambia', () => {
    const s = aperta('2026-10-18', 2, 1);
    const d = dominioSu([s]);
    const dom = calcolaContesto(d, ms('2026-10-18T23:50:00'), s);
    const lun = calcolaContesto(d, ms('2026-10-19T00:10:00'), s);
    expect(dom).toMatchObject({ oggi: '2026-10-18', settimana: 1, daSeduta: s.id, fuori: '' });
    expect(lun).toMatchObject({ oggi: '2026-10-19', settimana: 1, daSeduta: s.id, fuori: '' });
    expect(lun.scheda).toBe(dom.scheda);
    expect(lun.schedaSettimana).toBe(dom.schedaSettimana);
    // il calendario da solo sarebbe già alla settimana 2
    expect(calcolaContesto(d, ms('2026-10-19T00:10:00'), null).settimana).toBe(2);
  });
  it('11/10 23:50 su S1 (E-PQ-03): dopo mezzanotte resta S1 settimana 6; senza seduta è S2 settimana 1', () => {
    const s = aperta('2026-10-11', 1, 6, 'B');
    const d = dominioSu([s]);
    const c = calcolaContesto(d, ms('2026-10-12T00:10:00'), s);
    expect(c).toMatchObject({ oggi: '2026-10-12', settimana: 6, fuori: '', daSeduta: s.id });
    expect(c.scheda.id).toBe(1);
    expect(c.schedaSettimana.id).toBe(1);
    const cal = calcolaContesto(d, ms('2026-10-12T00:10:00'), null);
    expect([cal.scheda.id, cal.settimana, cal.daSeduta]).toEqual([2, 1, null]);
  });
  it('fuori = \'\' quando la seduta tiene il Contesto (dopo la fine della scheda)', () => {
    const s = aperta('2026-11-22', 2, 6);
    const d = dominioSu([s]);
    expect(calcolaContesto(d, ms('2026-11-23T00:30:00'), null).fuori).toBe('dopo');
    expect(calcolaContesto(d, ms('2026-11-23T00:30:00'), s).fuori).toBe('');
  });
  it('scheda sconosciuta → quella di oggi; settimana limitata a [1, settimane]', () => {
    const d = dominioSu([]);
    const c = calcolaContesto(d, ms('2026-10-20T18:00:00'), { ...aperta('2026-10-20', 99, 9), id: 'x' });
    expect([c.scheda.id, c.settimana, c.daSeduta]).toEqual([2, 6, 'x']);
    expect(calcolaContesto(d, ms('2026-10-20T18:00:00'), aperta('2026-10-20', 2, 0)).settimana).toBe(1);
  });
  it('rev del dominio da cui è calcolato', () => {
    const d = dominioSu([]);
    const prima = calcolaContesto(d, ms('2026-10-20T18:00:00'), null).rev;
    d.invalida();
    expect(calcolaContesto(d, ms('2026-10-20T18:00:00'), null).rev).toBe(prima + 1);
  });
});

describe('nessuna ipotesi «due schede»: catalogo con una Scheda 3 sintetica', () => {
  function conScheda3(): Catalogo {
    const s2 = catalogoV1.schedaPerId(2);
    if (!s2) throw new Error('manca S2');
    const s3 = structuredClone(s2) as { -readonly [k in keyof SchedaDef]: SchedaDef[k] };
    s3.id = 3; s3.nome = 'Scheda 3'; s3.inizio = '2026-11-23'; s3.fine = '2027-01-03';
    s3.giorni = s3.giorni.map((g) => ({ ...g, esercizi: g.esercizi.map((e) => ({ ...e, id: e.id + '-3', ...(e.ss ? { ss: e.ss + '-3' } : {}) })) }));
    return creaCatalogo([...schedeV1(), s3], FIG, GUIDA);
  }
  const cat = conScheda3();
  it('il calendario passa alla Scheda 3; la seduta in corso su S2 tiene S2', () => {
    const s = aperta('2026-11-22', 2, 6);
    const d = creaDominio(cat, () => [s]);
    expect(calcolaContesto(d, ms('2026-11-30T18:00:00'), null)).toMatchObject({ scheda: { id: 3 }, settimana: 2, fuori: '' });
    expect(calcolaContesto(d, ms('2026-11-23T00:10:00'), s)).toMatchObject({ scheda: { id: 2 }, settimana: 6 });
  });
  it('tuttiEs: prima la Scheda 3, poi le schede precedenti con storico (dalla più recente)', () => {
    const chiusa = seduta({ data: '2026-11-20', scheda: 2, settimana: 6, giorno: 'A', esercizi: { 'hack-squat': [S(20, 6)] } });
    const vecchia = seduta({ data: '2026-09-01', scheda: 1, settimana: 1, giorno: 'A', esercizi: { 'leg-press': [S(60, 12)] } });
    const d = creaDominio(cat, () => [vecchia, chiusa]);
    const ids = tuttiEs(d, calcolaContesto(d, ms('2026-11-30T18:00:00'), null)).map((e) => e.id);
    expect(ids.slice(-2)).toEqual(['hack-squat', 'leg-press']);
    expect(ids.filter((id) => id.endsWith('-3'))).toHaveLength(16);
  });
});
