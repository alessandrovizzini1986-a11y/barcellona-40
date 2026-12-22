// Addobbi delle feste (richiesta del 05/12): date limite, saluti, conteggio della Sfida e HTML dell'albero.
import { describe, expect, it } from 'vitest';
import type { Dominio, Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { OBIETTIVO_FESTE, conSalti, inFeste, modelloSfida, salutoFeste, sfidaHtml, stagione } from '../../src/ui/feste.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';

const dominio = (ss: Sessione[]): Dominio => ({ sessioni: () => ss, cat: catalogo } as unknown as Dominio);

describe('periodo delle feste', () => {
  it('dal 1° dicembre al 6 gennaio compresi, ogni anno', () => {
    expect(inFeste('2026-11-30')).toBe(false);
    expect(inFeste('2026-12-01')).toBe(true);
    expect(inFeste('2026-12-31')).toBe(true);
    expect(inFeste('2027-01-06')).toBe(true);
    expect(inFeste('2027-01-07')).toBe(false);
    expect(inFeste('2027-07-15')).toBe(false);
    expect(stagione('2027-01-03')).toEqual({ inizio: '2026-12-01', fine: '2027-01-06' });
    expect(stagione('2026-12-20')).toEqual({ inizio: '2026-12-01', fine: '2027-01-06' });
  });
});

describe('saluto', () => {
  it('i giorni di festa hanno il loro, gli altri prendono 🎄; fuori periodo nulla cambia', () => {
    expect(salutoFeste('2026-12-24', 'Buonasera 🌆')).toBe('Buona Vigilia 🎄');
    expect(salutoFeste('2026-12-25', 'Buongiorno ☀️')).toBe('Buon Natale 🎅');
    expect(salutoFeste('2026-12-26', 'Buongiorno ☀️')).toBe('Buon Santo Stefano 🎁');
    expect(salutoFeste('2026-12-31', 'Buonasera 🌆')).toBe('Ciao 2026 🥂');
    expect(salutoFeste('2027-01-01', 'Notturno 🌙')).toBe('Buon 2027 🎆');
    expect(salutoFeste('2027-01-06', 'Buongiorno ☀️')).toBe('Buona Befana 🧦');
    expect(salutoFeste('2026-12-05', 'Buon pomeriggio 💪')).toBe('Buon pomeriggio 🎄');
    expect(salutoFeste('2027-01-07', 'Buongiorno ☀️')).toBe('Buongiorno ☀️');
  });
});

describe('Sfida delle feste', () => {
  const chiusa = (data: string, fatta = true): Sessione =>
    seduta({ id: data, data, settimana: 1, giorno: 'A', scheda: 3, esercizi: { x: [fatta ? S(10, 5) : { kg: null, reps: null, fatta: false }] } });
  const ss = [chiusa('2026-11-30'), chiusa('2026-12-01'), chiusa('2026-12-15', false), chiusa('2027-01-06'), chiusa('2027-01-07')];

  it('conta le sedute chiuse con almeno una serie fatta fra il 1/12 e il 6/1', () => {
    expect(modelloSfida(dominio(ss), '2026-12-20')).toMatchObject({ fatte: 2, obiettivo: OBIETTIVO_FESTE, ultimoGiorno: false });
    expect(modelloSfida(dominio(ss), '2027-01-06')?.ultimoGiorno).toBe(true);
    expect(modelloSfida(dominio(ss), '2027-01-07')).toBeNull();
    expect(sfidaHtml(null)).toBe('');
  });

  it('albero 1+3+4: si accende dal basso, stella e «completo» all\'ottava, conta anche quelle in più', () => {
    expect(OBIETTIVO_FESTE).toBe(8);
    const h3 = sfidaHtml({ fatte: 3, obiettivo: 8, ultimoGiorno: false });
    expect(h3.match(/fs-p on/g)).toHaveLength(3);
    // la riga in basso (4 palline) è l'ultima: le 3 accese sono lì
    expect(h3.split('<span class="fs-riga">').at(-1)?.match(/fs-p on/g)).toHaveLength(3);
    expect(h3).toContain('Ancora 5 per accendere la stella');
    expect(h3).not.toContain('completo');
    const h10 = sfidaHtml({ fatte: 8, obiettivo: 8, ultimoGiorno: false });
    expect(h10.match(/fs-p on/g)).toHaveLength(8);
    expect(h10).toContain('feste-sfida completo');
    expect(h10).toContain('🌟 Albero completo: stella accesa!');
    expect(sfidaHtml({ fatte: 10, obiettivo: 8, ultimoGiorno: false })).toContain('e 2 in più!');
    expect(sfidaHtml({ fatte: 7, obiettivo: 8, ultimoGiorno: true })).toContain('Ultimo giorno: manca 1 seduta');
    expect(sfidaHtml({ fatte: 5, obiettivo: 8, ultimoGiorno: true })).toContain('Ultimo giorno: mancano 3 sedute');
  });
});

describe('pallina che sta per fulminarsi (11/12)', () => {
  const giornoB = (data: string, saltati?: Record<string, boolean>, senza: readonly string[] = []): Sessione => {
    const def = catalogo.schedaPerId(3)?.giorni.find((g) => g.id === 'B');
    const esercizi = Object.fromEntries((def?.esercizi ?? []).filter((e) => !senza.includes(e.id)).map((e) => [e.id, [S(10, 5)]]));
    return { ...seduta({ id: data, data, settimana: 2, giorno: 'B', scheda: 3, esercizi }), ...(saltati ? { saltati } : {}) };
  };
  it('esercizi del giorno senza serie o dichiarati saltati → tremola; giorno intero → no', () => {
    const d = dominio([]);
    expect(conSalti(d, giornoB('2026-12-04'))).toBe(false);
    expect(conSalti(d, giornoB('2026-12-11', undefined, ['dip-elastico-amrap', 'chin-up-box']))).toBe(true);
    expect(conSalti(d, giornoB('2026-12-14', { 'side-plank': true }))).toBe(true);
  });
  it('le palline accese seguono le date: quella della seduta a metà ha .trema, e c\'è la riga di spiegazione', () => {
    const d = dominio([giornoB('2026-12-11', undefined, ['dip-elastico-amrap']), giornoB('2026-12-04')]);
    const m = modelloSfida(d, '2026-12-12');
    expect(m?.tremano).toEqual([false, true]);
    const h = sfidaHtml(m);
    expect(h.match(/fs-p on trema/g)).toHaveLength(1);
    expect(h.match(/fs-p on"/g)).toHaveLength(1);
    expect(h).toContain('⚡ 1 pallina tremola: seduta con esercizi saltati');
    expect(sfidaHtml({ fatte: 2, obiettivo: 8, ultimoGiorno: false })).not.toContain('fs-trema');
  });
});
