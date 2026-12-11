// Prossima serie dal modello (D-09, INV-078, INV-137, INV-138, bp-3 §8.3): oro frasi.json (fraseProssima della 1.0
// letta dal DOM della card attiva) e casi unitari di valoreMostrato, prossimaSerie, testoProssima, numVoce.
import { describe, expect, it } from 'vitest';
import type { ProssimaSerie, Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { giornoCorrente } from '../../src/dominio/esercizi.ts';
import { fraseProssima, numVoce, prossimaSerie, testoProssima, valoreMostrato } from '../../src/dominio/prossima.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, leggiOro, ms } from './aiuti.ts';

interface OroFrasi {
  commit: string;
  /** storico e aperta sono la fixture data alla 1.0 (storiaCasuale(seme, 14, [scheda]) chiuse prima di ieri). */
  casi: { seme: number; scheda: number; ora: string; giorno: string; storico: Sessione[]; aperta: Sessione | null; frase: string }[];
  numVoce: { n: number; testo: string }[];
}
const oro = leggiOro<OroFrasi>('frasi');

describe('oro frasi.json: fraseProssima del modello = quella letta dal DOM della 1.0', () => {
  it('120 casi su S1 e S2, frasi piene e vuote', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi).toHaveLength(120);
    expect(oro.casi.some((c) => c.frase === '')).toBe(true);
    expect(oro.casi.filter((c) => c.frase !== '').length).toBeGreaterThan(80);
  });
  /** Deviazione voluta dalla 1.0 (11/12, «la voce mi diceva l'esercizio precedente»): in questi casi l'RT dei push up,
   *  mai iniziato, sta prima di un esercizio già cominciato. La 1.0 restava ferma sull'RT (frase vuota); ora lo si
   *  considera superato e la voce annuncia la serie dell'esercizio in corso. */
  const SUPERATI: Readonly<Record<number, string>> = { 95: 'Alzate laterali', 111: 'Curl', 113: 'Alzate laterali', 117: 'Curl' };
  it.each(oro.casi)('caso $seme (scheda $scheda, giorno $giorno)', (c) => {
    const d = dominioSu(c.aperta ? [...c.storico, c.aperta] : c.storico);
    const ctx = calcolaContesto(d, ms(c.ora), c.aperta);
    const g = giornoCorrente(ctx, c.giorno);
    if (!g) throw new Error('giorno ' + c.giorno);
    const frase = fraseProssima(prossimaSerie(d, ctx, g, c.aperta));
    const atteso = SUPERATI[c.seme];
    if (atteso === undefined) expect(frase).toBe(c.frase);
    else {
      expect(c.frase).toBe('');
      expect(frase).toContain(atteso);
    }
  });
  it.each(oro.numVoce)('numVoce($n) = «$testo»', ({ n, testo }) => {
    expect(numVoce(n)).toBe(testo);
  });
});

describe('valoreMostrato (INV-078)', () => {
  const tg = { kg: 20, rip: 8, ripMax: null, max: false };
  const tgMax = { kg: 30, rip: null, ripMax: null, max: true };
  it('kg: scritto → target → ultima volta → vuoto', () => {
    expect(valoreMostrato(S(22.5, null, false), tg, S(15, 6), 'kg')).toEqual({ valore: 22.5, origine: 'scritto' });
    expect(valoreMostrato(S(null, null, false), tg, S(15, 6), 'kg')).toEqual({ valore: 20, origine: 'target' });
    expect(valoreMostrato(undefined, { kg: null, rip: 4, ripMax: null, max: false }, S(15, 6), 'kg')).toEqual({ valore: 15, origine: 'ultima' });
    expect(valoreMostrato(undefined, undefined, null, 'kg')).toEqual({ valore: null, origine: 'vuoto' });
  });
  it('reps: scritto → (MAX: vuoto) → target → ultima volta → vuoto', () => {
    expect(valoreMostrato(S(null, 9, false), tgMax, S(30, 7), 'reps')).toEqual({ valore: 9, origine: 'scritto' });
    expect(valoreMostrato(undefined, tgMax, S(30, 7), 'reps')).toEqual({ valore: null, origine: 'vuoto' });
    expect(valoreMostrato(undefined, tg, S(30, 7), 'reps')).toEqual({ valore: 8, origine: 'target' });
    expect(valoreMostrato(undefined, undefined, S(30, 7), 'reps')).toEqual({ valore: 7, origine: 'ultima' });
    expect(valoreMostrato(undefined, { rt: 30 }, null, 'reps')).toEqual({ valore: null, origine: 'vuoto' });
  });
});

describe('prossimaSerie', () => {
  const sc2 = catalogo.schedaPerId(2), sc1 = catalogo.schedaPerId(1);
  if (!sc2 || !sc1) throw new Error('mancano S1/S2');
  const ora = '2026-11-03T18:30:00';
  const aperta = (esercizi: Record<string, ReturnType<typeof S>[]>, giorno = 'A'): Sessione =>
    seduta({ data: '2026-11-03', settimana: 4, giorno, scheda: 2, esercizi, chiusa: false, inizio: null });
  const prossima = (s: Sessione | null, giorno = 'A', storico: Sessione[] = []): ProssimaSerie | null => {
    const d = dominioSu(s ? [...storico, s] : storico);
    const ctx = calcolaContesto(d, ms(ora), s);
    const g = giornoCorrente(ctx, giorno);
    return g ? prossimaSerie(d, ctx, g, s) : null;
  };
  it('senza seduta: prima serie del primo esercizio coi valori del target', () => {
    expect(prossima(null)).toEqual({
      exId: 'hack-squat', nome: 'Hack squat', idx: 0, nSerie: 4, superset: null, kg: 10, reps: 6, max: false,
      tipo: 'carico', assist: false, doppio: 'lato', corpo: '', corpoBreve: '',
    });
  });
  it('serie MAX: reps vuote, max vero', () => {
    const fatte = [S(10, 6), S(10, 6), S(10, 6)];
    expect(prossima(aperta({ 'hack-squat': fatte }))).toMatchObject({ idx: 3, max: true, reps: null, kg: 10 });
  });
  it('corpo (elastico): nessun carico; valori scritti vincono sul target', () => {
    const hack = [S(10, 6), S(10, 6), S(10, 6), S(10, 8)];
    const p = prossima(aperta({ 'hack-squat': hack, 'chin-up': [S(null, 5, false)] }));
    expect(p).toMatchObject({ exId: 'chin-up', idx: 0, kg: null, reps: 5, corpo: 'Elastico arancione + giallo', corpoBreve: 'elastico' });
  });
  it('superset: alternanza A, B con il giro', () => {
    const fatto = (n: number, tot: number) => Array.from({ length: tot }, (_, i) => S(null, 8, i < n));
    const prima = { 'hack-squat': fatto(4, 4), 'chin-up': fatto(4, 4), 'leg-curl-mono': fatto(3, 3), 'distensioni-manubri': fatto(4, 4) };
    expect(prossima(aperta({ ...prima, 'australian-pull-up': fatto(1, 3), 'push-up-sbarra': fatto(0, 3) })))
      .toMatchObject({ exId: 'push-up-sbarra', idx: 0, superset: { giro: 1, giri: 3 } });
    expect(prossima(aperta({ ...prima, 'australian-pull-up': fatto(1, 3), 'push-up-sbarra': fatto(1, 3) })))
      .toMatchObject({ exId: 'australian-pull-up', idx: 1, superset: { giro: 2, giri: 3 } });
  });
  it('giorno finito → null; RT attivo → null (nella 1.0 la card RT non è mai «.active»)', () => {
    const g = sc2.giorni[0];
    if (!g) throw new Error('giorno');
    const tutto = Object.fromEntries(g.esercizi.map((e) => [e.id, Array.from({ length: 6 }, () => S(10, 8))]));
    expect(prossima(aperta(tutto))).toBeNull();
    const b = sc1.giorni[1];
    if (!b) throw new Error('giorno B');
    const s1 = seduta({ data: '2026-09-22', settimana: 4, giorno: 'B', scheda: 1, chiusa: false, inizio: null,
      esercizi: Object.fromEntries(b.esercizi.slice(0, 4).map((e) => [e.id, Array.from({ length: 6 }, () => S(10, 8))])) });
    const d = dominioSu([s1]), ctx = calcolaContesto(d, ms('2026-09-22T18:30:00'), s1), gb = giornoCorrente(ctx, 'B');
    if (!gb) throw new Error('giorno B');
    expect(prossimaSerie(d, ctx, gb, s1)).toBeNull();
    // INV-132: con l'RT chiuso (sec > 0) si passa all'esercizio dopo
    s1.rt = { 'push-up-ginocchia': { reps: 30, sec: 420, start: null } };
    expect(prossimaSerie(d, ctx, gb, s1)?.exId).toBe('curl-manubri');
  });
  it('i valori proposti sono quelli della settimana del Contesto, anche con uno storico diverso', () => {
    const prima = seduta({ data: '2026-10-29', settimana: 3, giorno: 'B', scheda: 2, esercizi: { 'leg-ext-mono': [S(21, 9), S(23, 7)] } });
    const d = dominioSu([prima]);
    const ctx = calcolaContesto(d, ms(ora), null), g = giornoCorrente(ctx, 'B');
    if (!g) throw new Error('giorno B');
    const s = aperta({ 'stacchi-rumeni': Array.from({ length: 4 }, () => S(16, 8)), 'dip-assistiti': Array.from({ length: 4 }, () => S(-35, 8)) }, 'B');
    expect(prossimaSerie(d, ctx, g, s)).toMatchObject({ exId: 'leg-ext-mono', kg: 27.5, reps: 6 });
  });
});

describe('testoProssima (bp-3 §8.3, virgola) e fraseProssima (INV-138)', () => {
  const p = (x: Partial<ProssimaSerie>): ProssimaSerie => ({
    exId: 'x', nome: 'Hack squat', idx: 1, nSerie: 4, superset: null, kg: 22.5, reps: 6, max: false,
    tipo: 'carico', assist: false, doppio: 'lato', corpo: '', corpoBreve: '', ...x,
  });
  it('i cinque formati', () => {
    expect(testoProssima(p({}))).toBe('Hack squat · S2/4 · 22,5+22,5 × 6');
    expect(testoProssima(p({ nome: 'Dip assistiti', idx: 0, kg: -35, assist: true, doppio: '' }))).toBe('Dip assistiti · S1/4 · assist. 35 × 6');
    expect(testoProssima(p({ nome: 'Chin up', idx: 2, kg: null, reps: 4, doppio: '', corpo: 'Elastico arancione + giallo', corpoBreve: 'elastico' })))
      .toBe('Chin up · S3/4 · elastico × 4');
    expect(testoProssima(p({ nome: 'Plank', idx: 1, nSerie: 3, kg: 0, reps: 35, tipo: 'tempo', doppio: '' }))).toBe('Plank · S2/3 · 35"');
    expect(testoProssima(p({ nome: 'Lat machine presa prona', idx: 3, kg: 30, reps: null, max: true, doppio: '' })))
      .toBe('Lat machine presa prona · S4/4 · 30 × max');
  });
  it('senza carico o senza ripetizioni', () => {
    expect(testoProssima(p({ kg: null, doppio: '' }))).toBe('Hack squat · S2/4 · 6 rip');
    expect(testoProssima(p({ kg: 0, doppio: '' }))).toBe('Hack squat · S2/4 · 6 rip');
    expect(testoProssima(p({ reps: null }))).toBe('Hack squat · S2/4 · 22,5+22,5');
    expect(testoProssima(p({ kg: null, reps: null }))).toBe('Hack squat · S2/4');
  });
  it('fraseProssima', () => {
    expect(fraseProssima(p({}))).toBe('Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni');
    expect(fraseProssima(p({ kg: -35, assist: true, doppio: '' }))).toBe('Hack squat, serie 2, assistenza 35, 6 ripetizioni');
    expect(fraseProssima(p({ kg: 11.25, doppio: '' }))).toBe('Hack squat, serie 2, 11 virgola 25 chili, 6 ripetizioni');
    expect(fraseProssima(p({ kg: 0, reps: 35, tipo: 'tempo', doppio: '' }))).toBe('Hack squat, serie 2, 35 secondi');
    expect(fraseProssima(p({ max: true, reps: null }))).toBe('Hack squat, serie 2, 22 e mezzo per lato, al massimo');
    expect(fraseProssima(p({ kg: null, reps: null }))).toBe('Hack squat, serie 2');
    expect(fraseProssima(null)).toBe('');
  });
  it('numVoce (INV-137)', () => {
    expect([22.5, 11.25, 10, -35].map(numVoce)).toEqual(['22 e mezzo', '11 virgola 25', '10', '35']);
  });
});
