// Settimane saltate (richiesta del 21/12): «la settimana 4 l'ho saltata e tu questa settimana mi proponevi i pesi della
// settimana 5, devi tenerne conto sempre». Caso vero ricostruito con dati sintetici sulla Scheda 3 (dal 23/11):
// sedute 1 e 4/12 (sett. 2), 7 e 11/12 (sett. 3), niente dal 14 al 20, poi 21/12.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { ricalcolaSettimane, settimanaDi, settimanaEffettiva } from '../../src/catalogo/calendario.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { aggiornaAncora } from '../../src/persistenza/ancora.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, ms } from './aiuti.ts';

const sc3 = catalogo.schedaPerId(3);
if (!sc3) throw new Error('manca la Scheda 3');
const chiusa = (data: string, giorno: string, settimana: number): Sessione =>
  seduta({ id: data, data, giorno, settimana, scheda: 3, esercizi: { 'vertical-leg-press': [S(140, 8)] } });
const storia = (): Sessione[] => [chiusa('2026-12-01', 'A', 2), chiusa('2026-12-04', 'B', 2), chiusa('2026-12-07', 'A', 3), chiusa('2026-12-11', 'B', 3)];

describe('settimana del programma con settimane saltate (Scheda 3)', () => {
  it('21/12: il calendario dice 5, il programma 4 (la settimana dal 14 al 20 è saltata)', () => {
    expect(settimanaDi('2026-12-21', sc3)).toBe(5);
    expect(settimanaEffettiva('2026-12-21', sc3, storia(), catalogo)).toBe(4);
    const d = dominioSu(storia(), catalogo);
    expect(calcolaContesto(d, ms('2026-12-21T18:00:00'), null).settimana).toBe(4);
  });

  it('avanti così: il 28/12 è la 5, l\'8/1 (dopo lo stop) la 6, mai oltre l\'ultima', () => {
    const con21 = [...storia(), chiusa('2026-12-21', 'A', 4)];
    expect(settimanaEffettiva('2026-12-28', sc3, con21, catalogo)).toBe(5);
    const con30 = [...con21, chiusa('2026-12-28', 'B', 5), chiusa('2026-12-30', 'A', 5)];
    expect(settimanaEffettiva('2027-01-08', sc3, con30, catalogo)).toBe(6);
    expect(settimanaEffettiva('2027-01-20', sc3, [...con30, chiusa('2027-01-08', 'B', 6), chiusa('2027-01-13', 'A', 6)], catalogo)).toBe(6);
  });

  it('senza buchi coincide col calendario; chi comincia in ritardo parte dalla settimana del calendario', () => {
    expect(settimanaEffettiva('2026-12-01', sc3, [], catalogo)).toBe(2);
    expect(settimanaEffettiva('2026-12-07', sc3, storia().slice(0, 2), catalogo)).toBe(3);
    expect(settimanaEffettiva('2026-12-14', sc3, storia(), catalogo)).toBe(4);
  });

  it('le sedute salvate con la settimana del calendario si riallineano (solo dalla Scheda 3, idempotente)', () => {
    const ss = [...storia(), chiusa('2026-12-21', 'A', 5),
      seduta({ id: 'vecchia', data: '2026-10-20', giorno: 'A', settimana: 2, scheda: 2, esercizi: { 'hack-squat': [S(12.5, 6)] } })];
    expect(ricalcolaSettimane(ss, catalogo)).toBe(1);
    expect(ss.map((s) => s.settimana)).toEqual([2, 2, 3, 3, 4, 2]);
    expect(ricalcolaSettimane(ss, catalogo)).toBe(0);
  });

  it('la seduta di oggi, alla prima serie, prende la settimana del programma', () => {
    const oggi: Sessione = { ...seduta({ id: 'oggi', data: '2026-12-21', giorno: 'A', settimana: 5, scheda: 3,
      esercizi: { 'vertical-leg-press': [S(150, 6)] } }), chiusa: false, inizio: null };
    aggiornaAncora(oggi, ms('2026-12-21T18:00:00'), catalogo, [...storia(), oggi]);
    expect(oggi.settimana).toBe(4);
  });
});

describe('fine della scheda spostata dalle settimane saltate', () => {
  it('Scheda 3 finisce il 3/1, ma con una settimana saltata l\'8/1 non è «periodo concluso»', () => {
    const ss = [...storia(), chiusa('2026-12-21', 'A', 4), chiusa('2026-12-28', 'B', 5), chiusa('2026-12-30', 'A', 5)];
    const d = dominioSu(ss, catalogo);
    const ctx = calcolaContesto(d, ms('2027-01-08T18:00:00'), null);
    expect(ctx.scheda.id).toBe(3);
    expect(ctx.settimana).toBe(6);
    expect(ctx.fuori).toBe('');
    // finché non si fanno tutte le 6 settimane la scheda non è conclusa, anche se ci si ferma
    expect(calcolaContesto(d, ms('2027-01-20T18:00:00'), null).fuori).toBe('');
    // A venerdì 8, B ancora da fare lunedì 11: è sempre la settimana 6
    const meta = dominioSu([...ss, chiusa('2027-01-08', 'A', 6)], catalogo);
    expect(calcolaContesto(meta, ms('2027-01-11T18:00:00'), null)).toMatchObject({ settimana: 6, fuori: '' });
    const tutte = dominioSu([...ss, chiusa('2027-01-08', 'B', 6), chiusa('2027-01-11', 'A', 6)], catalogo);
    expect(calcolaContesto(tutte, ms('2027-01-20T18:00:00'), null).fuori).toBe('dopo');
  });
});
