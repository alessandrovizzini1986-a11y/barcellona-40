// Calendario (contratto §3.2): INV-029, 030, 031, 032; date locali Europe/Rome, cambi d'ora del 29/03/2026 e del
// 25/10/2026, domeniche, mezzogiornoDi.
import { describe, expect, it } from 'vitest';
import {
  aggiungiGiorni, dataLocale, fuoriPeriodo, giorniTra, mezzogiornoDi, prossimaMezzanotte, schedaDiSessione,
  settDi, settimanaDi,
} from '../../src/catalogo/calendario.ts';
import { SCHEDE, catalogo } from '../../src/catalogo/catalogo.ts';
import type { SchedaMinima, Serie, SessioneLike } from '../../src/types.ts';

const S1 = SCHEDE[0]!, S2 = SCHEDE[1]!;
const serie = (fatta: boolean): Serie => ({ kg: 10, reps: 8, fatta });
const sed = (o: Partial<SessioneLike> & { data: string }): SessioneLike => ({ esercizi: {}, ...o });

describe('fuso', () => {
  it('i test girano in Europe/Rome (vitest.config.ts)', () => {
    expect(process.env.TZ).toBe('Europe/Rome');
    expect(new Date(Date.UTC(2026, 6, 1, 12)).getHours()).toBe(14);
    expect(new Date(Date.UTC(2026, 0, 1, 12)).getHours()).toBe(13);
  });
});

describe('dataLocale (r.1057 su un istante)', () => {
  it('usa il giorno locale, non quello UTC', () => {
    expect(dataLocale(Date.UTC(2026, 9, 24, 22, 30))).toBe('2026-10-25');   // 00:30 CEST
    expect(dataLocale(Date.UTC(2026, 9, 25, 22, 59))).toBe('2026-10-25');   // 23:59 CET
    expect(dataLocale(Date.UTC(2026, 9, 25, 23, 0))).toBe('2026-10-26');    // 00:00 CET
    expect(dataLocale(Date.UTC(2026, 2, 28, 23, 0))).toBe('2026-03-29');    // 00:00 CET
    expect(dataLocale(new Date(2026, 0, 5, 9).getTime())).toBe('2026-01-05');
  });
});

describe('mezzogiornoDi (C-06)', () => {
  it('12:00 locali, anche nei giorni del cambio d\'ora', () => {
    expect(mezzogiornoDi('2026-10-24')).toBe(Date.UTC(2026, 9, 24, 10));      // CEST
    expect(mezzogiornoDi('2026-10-25')).toBe(Date.UTC(2026, 9, 25, 11));      // CET, giorno di 25 ore
    expect(mezzogiornoDi('2026-03-29')).toBe(Date.UTC(2026, 2, 29, 10));      // CEST, giorno di 23 ore
    expect(mezzogiornoDi('2026-03-28')).toBe(Date.UTC(2026, 2, 28, 11));      // CET
    for (const iso of ['2026-03-29', '2026-10-25', '2026-08-31', '2026-12-31']) {
      expect(dataLocale(mezzogiornoDi(iso))).toBe(iso);
      expect(new Date(mezzogiornoDi(iso)).getHours()).toBe(12);
    }
  });
});

describe('aggiungiGiorni e giorniTra', () => {
  it('attraverso i cambi d\'ora, i mesi e gli anni', () => {
    expect(aggiungiGiorni('2026-10-24', 1)).toBe('2026-10-25');
    expect(aggiungiGiorni('2026-10-25', 1)).toBe('2026-10-26');
    expect(aggiungiGiorni('2026-03-28', 1)).toBe('2026-03-29');
    expect(aggiungiGiorni('2026-03-29', 1)).toBe('2026-03-30');
    expect(aggiungiGiorni('2026-12-31', 1)).toBe('2027-01-01');
    expect(aggiungiGiorni('2026-03-01', -1)).toBe('2026-02-28');
    expect(aggiungiGiorni('2026-08-31', 41)).toBe('2026-10-11');
    expect(aggiungiGiorni('2026-10-12', 0)).toBe('2026-10-12');
  });
  it('giorni di calendario, non multipli di 24 ore', () => {
    expect(giorniTra('2026-10-24', '2026-10-27')).toBe(3);
    expect(giorniTra('2026-03-28', '2026-03-30')).toBe(2);
    expect(giorniTra('2026-10-27', '2026-10-24')).toBe(-3);
    expect(giorniTra('2026-08-31', '2026-10-11')).toBe(41);
    expect(giorniTra('2026-01-01', '2027-01-01')).toBe(365);
  });
});

describe('prossimaMezzanotte', () => {
  it('00:00:00.000 locale del giorno dopo, anche intorno ai cambi d\'ora', () => {
    expect(prossimaMezzanotte(new Date(2026, 9, 25, 10).getTime())).toBe(Date.UTC(2026, 9, 25, 23));
    expect(prossimaMezzanotte(new Date(2026, 9, 24, 23).getTime())).toBe(Date.UTC(2026, 9, 24, 22));
    expect(prossimaMezzanotte(new Date(2026, 2, 28, 12).getTime())).toBe(Date.UTC(2026, 2, 28, 23));
    expect(prossimaMezzanotte(new Date(2026, 2, 29, 12).getTime())).toBe(Date.UTC(2026, 2, 29, 22));
    const mezzanotte = new Date(2026, 10, 23).getTime();
    expect(prossimaMezzanotte(mezzanotte)).toBe(new Date(2026, 10, 24).getTime());
    expect(prossimaMezzanotte(mezzanotte - 1)).toBe(mezzanotte);
  });
});

describe('settimanaDi (INV-029, r.1495–1500)', () => {
  it('valori verificati sulla 1.0 per la Scheda 2', () => {
    expect(['2026-10-11', '2026-10-12', '2026-10-18', '2026-10-19', '2026-12-25'].map((d) => settimanaDi(d, S2)))
      .toEqual([1, 1, 1, 2, 6]);
  });
  it('domeniche e lunedì di S1 e S2: la domenica chiude la settimana', () => {
    const domenicheS1 = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11'];
    const domenicheS2 = ['2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'];
    const lunediS2 = ['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16'];
    expect(domenicheS1.map((d) => settimanaDi(d, S1))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(domenicheS2.map((d) => settimanaDi(d, S2))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lunediS2.map((d) => settimanaDi(d, S2))).toEqual([1, 2, 3, 4, 5, 6]);
    for (const d of domenicheS2) expect(new Date(d + 'T12:00').getDay()).toBe(0);
  });
  it('cambio d\'ora del 25/10/2026 (fine dell\'ora legale) dentro S2', () => {
    expect(settimanaDi('2026-10-24', S2)).toBe(2);
    expect(settimanaDi('2026-10-25', S2)).toBe(2);
    expect(settimanaDi('2026-10-26', S2)).toBe(3);
  });
  it('cambio d\'ora del 29/03/2026 (inizio dell\'ora legale) in una scheda di prova', () => {
    const marzo: SchedaMinima = { id: 9, inizio: '2026-03-16', settimane: 6 };
    expect(settimanaDi('2026-03-22', marzo)).toBe(1);
    expect(settimanaDi('2026-03-23', marzo)).toBe(2);
    expect(settimanaDi('2026-03-29', marzo)).toBe(2);
    expect(settimanaDi('2026-03-30', marzo)).toBe(3);
    const dalCambio: SchedaMinima = { id: 9, inizio: '2026-03-29', settimane: 2 };
    expect(settimanaDi('2026-03-29', dalCambio)).toBe(1);
    expect(settimanaDi('2026-04-04', dalCambio)).toBe(1);
    expect(settimanaDi('2026-04-05', dalCambio)).toBe(2);
  });
  it('limitata a [1, settimane]', () => {
    expect(settimanaDi('2026-01-01', S2)).toBe(1);
    expect(settimanaDi('2027-06-01', S2)).toBe(6);
    expect(settimanaDi('2026-11-23', S2)).toBe(6);
  });
});

describe('schedaDiSessione (INV-031, r.1483–1493)', () => {
  it('1) campo scheda se è un id esistente', () => {
    expect(schedaDiSessione(sed({ data: '2026-09-01', scheda: 2, esercizi: { 'leg-press': [serie(true)] } }), catalogo)).toBe(2);
  });
  it('2) scheda del primo esercizio con una serie fatta (ordine delle chiavi)', () => {
    const s = sed({ data: '2026-10-20', scheda: 99, esercizi: { 'leg-press': [serie(false)], 'hack-squat': [serie(true)], 'chest-press': [serie(true)] } });
    expect(schedaDiSessione(s, catalogo)).toBe(2);
    expect(schedaDiSessione(sed({ data: '2026-10-20', esercizi: { 'chest-press': [serie(true)], 'hack-squat': [serie(true)] } }), catalogo)).toBe(1);
  });
  it('3) primo id rt noto, se nessuna serie è fatta', () => {
    const s = sed({ data: '2026-10-20', esercizi: { 'hack-squat': [serie(false)] }, rt: { 'push-up-ginocchia': { reps: 30, sec: 300, start: null } } });
    expect(schedaDiSessione(s, catalogo)).toBe(1);
  });
  it('4) primo id esercizi noto', () => {
    expect(schedaDiSessione(sed({ data: '2026-09-01', esercizi: { sconosciuto: [serie(true)], 'chin-up': [serie(false)] } }), catalogo)).toBe(2);
  });
  it('5) dalla data: l\'ultima iniziata, prima della prima la prima; scheda 0 non conta', () => {
    expect(schedaDiSessione(sed({ data: '2026-10-12' }), catalogo)).toBe(2);
    expect(schedaDiSessione(sed({ data: '2026-10-11' }), catalogo)).toBe(1);
    expect(schedaDiSessione(sed({ data: '2025-01-01', scheda: 0 }), catalogo)).toBe(1);
  });
});

describe('settDi (INV-030, r.1501)', () => {
  it('la settimana scritta vince sempre', () => {
    expect(settDi(sed({ data: '2026-11-20', scheda: 2, settimana: 3 }), catalogo)).toBe(3);
  });
  it('senza settimana (o 0): dalla data, nella scheda della seduta', () => {
    expect(settDi(sed({ data: '2026-10-19', scheda: 2 }), catalogo)).toBe(2);
    expect(settDi(sed({ data: '2026-10-19', scheda: 2, settimana: 0 }), catalogo)).toBe(2);
    // seduta di S1 (serie fatta) con la data già in S2: si calcola nella S1 e si limita a 6
    expect(settDi(sed({ data: '2026-10-13', esercizi: { 'leg-press': [serie(true)] } }), catalogo)).toBe(6);
  });
});

describe('fuoriPeriodo (INV-032, r.1558–1560)', () => {
  it('prima, dentro, dopo', () => {
    expect(fuoriPeriodo('2026-10-11', S2)).toBe('prima');
    expect(fuoriPeriodo('2026-10-12', S2)).toBe('');
    expect(fuoriPeriodo('2026-11-22', S2)).toBe('');
    expect(fuoriPeriodo('2026-11-23', S2)).toBe('dopo');
    expect(fuoriPeriodo('2026-11-26', S2)).toBe('dopo');   // S2 esplicita: una Scheda 3 dal 23/11 non lo cambia (C-12)
  });
});
