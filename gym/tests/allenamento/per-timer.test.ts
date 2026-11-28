// AllenamentoPerTimer (P08; contratto §2, §3.10; C-13, C-14, C-16; INV-128, INV-129, INV-138; N-11): seduta in corso
// = sessioneInCorso, prossima serie dal dominio, segnaPlank che non scrive mai senza una seduta valida.
import { describe, expect, it } from 'vitest';
import { COSTANTI } from '../../src/costanti.ts';
import { prossimaSerie, testoProssima, fraseProssima } from '../../src/dominio/prossima.ts';
import { corrente } from '../../src/ui/allenamento/modello.ts';
import { ORA_S1, S, aperta, banco, ms } from './aiuti.ts';

const OGGI_S1 = '2026-09-07';
const plankAperto = (o: { id?: string; chiusa?: boolean; data?: string; inizio?: number | null } = {}) => aperta({
  data: o.data ?? OGGI_S1, giorno: 'A', scheda: 1, settimana: 2, id: o.id ?? 'S1-plank', inizio: o.inizio ?? null,
  esercizi: { plank: [S(null, null, false), S(null, null, false), S(null, null, false)] }, ...(o.chiusa ? { chiusa: true } : {}),
});

describe('sedutaInCorso (C-16)', () => {
  it('nessuna seduta → null; una «dimenticata» di giorni fa → null', () => {
    expect(banco().s.allenamento.sedutaInCorso()).toBeNull();
    const dimenticata = aperta({ data: '2026-11-13', giorno: 'A', scheda: 2, settimana: 5, inizio: ms('2026-11-13T18:00:00'),
      esercizi: { 'hack-squat': [S(10, 6)] } });
    const b = banco({ sessioni: [dimenticata] });
    expect(b.s.allenamento.sedutaInCorso()).toBeNull();
  });

  it('la seduta di oggi con lavoro: id e inizio (inizio ?? ancora)', () => {
    const ses = aperta({ data: '2026-11-16', giorno: 'A', scheda: 2, settimana: 6, id: 'oggi', inizio: null, ancora: ms('2026-11-16T17:30:00'),
      esercizi: { 'hack-squat': [S(10, 6)] } });
    expect(banco({ sessioni: [ses] }).s.allenamento.sedutaInCorso()).toEqual({ id: 'oggi', inizio: ms('2026-11-16T17:30:00') });
  });

  it('rtInCorsa solo con un cronometro che corre', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    expect(b.s.allenamento.rtInCorsa()).toBe(false);
    b.stato.sessioni.push(aperta({ data: OGGI_S1, giorno: 'B', scheda: 1, settimana: 2, esercizi: {}, inizio: ms(ORA_S1),
      rt: { 'push-up-ginocchia': { reps: null, sec: 0, start: ms(ORA_S1) } } }));
    expect(b.s.allenamento.rtInCorsa()).toBe(true);
  });
});

describe('prossima serie dal dominio (C-14, D-09)', () => {
  it('testoProssima e fraseProssima = quelle del dominio sulla stessa prossimaSerie', () => {
    const b = banco();
    const c = corrente(b.s);
    const p = prossimaSerie(b.dominio, c.ctx, c.giorno!, null);
    expect(b.s.allenamento.prossimaSerie()).toEqual(p);
    expect(b.s.allenamento.testoProssima()).toBe(testoProssima(p!));
    expect(b.s.allenamento.testoProssima()).toBe('Hack squat · S1/4 · 10+10 × 6');
    expect(b.s.allenamento.fraseProssima()).toBe(fraseProssima(p));
    expect(b.s.allenamento.fraseProssima()).toBe('Hack squat, serie 1, 10 per lato, 6 ripetizioni');
  });

  it('a giorno completo: nessuna prossima, testo null e frase vuota', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    b.stato.sessioni.push(aperta({ data: OGGI_S1, giorno: 'B', scheda: 1, settimana: 2, esercizi: {}, rt: {} }));
    const g = corrente(b.s).giorno!;
    for (const e of g.esercizi) {
      if (e.tipo === 'rt') b.stato.sessioni[0]!.rt![e.id] = { reps: 30, sec: 300, start: null };
      else b.stato.sessioni[0]!.esercizi[e.id] = Array.from({ length: e.serie }, () => S(5, 5));
    }
    expect(b.s.allenamento.testoProssima()).toBeNull();
    expect(b.s.allenamento.fraseProssima()).toBe('');
  });
});

describe('segnaPlank (INV-128/129, C-13, N-11)', () => {
  const FINE = ms(ORA_S1);

  it('sessId null, seduta mancante o chiusa, plank di oltre 12 h: nessuna scrittura, segnata false', () => {
    const b = banco({ ora: ORA_S1, sessioni: [plankAperto(), plankAperto({ id: 'chiusa', chiusa: true })] });
    const al = b.s.allenamento;
    expect(al.segnaPlank('plank', 0, 35, FINE, true, null).segnata).toBe(false);
    expect(al.segnaPlank('plank', 0, 35, FINE, true, 'non-esiste').segnata).toBe(false);
    expect(al.segnaPlank('plank', 0, 35, FINE, true, 'chiusa').segnata).toBe(false);
    expect(al.segnaPlank('plank', 0, 35, FINE - COSTANTI.finestraRipresaMs - 1, false, 'S1-plank').segnata).toBe(false);
    expect(b.modifiche).toEqual([]);
    expect(b.toast).toEqual([]);
  });

  it('plank vivo: reps = secondi, kg 0, inizio = fine del plank; toast; esitoSpunta senza vibrazioni né timer', () => {
    const b = banco({ ora: ORA_S1, sessioni: [plankAperto()] });
    b.ora.adesso = FINE + 1000;
    const e = b.s.allenamento.segnaPlank('plank', 0, 35, FINE, true, 'S1-plank');
    expect(e).toEqual({ segnata: true, restano: 2, recSec: 60, nome: 'Plank', ultimo: false });
    expect(b.modifiche).toEqual(['serie-fatta']);
    const ses = b.stato.sessioni[0];
    expect(ses?.esercizi['plank']?.[0]).toEqual(S(0, 35));
    expect(ses?.inizio).toBe(FINE);
    expect(b.toast.map((t) => t.testo)).toEqual(['Plank 35" completato · ne restano 2', 'Sessione iniziata alle 18:00 ⏱️']);
    expect(b.vibra).toEqual([]);
    expect(b.avvii).toEqual([]);
  });

  it('ultimo plank: «· esercizio finito», ultimo = true; un solo toast (niente «✔ Plank completato», 1.0 r.2832)', () => {
    const ses = plankAperto();
    ses.inizio = ms('2026-09-07T17:30:00');
    ses.esercizi['plank'] = [S(0, 35), S(0, 35), S(null, null, false)];
    const b = banco({ ora: ORA_S1, sessioni: [ses] });
    const e = b.s.allenamento.segnaPlank('plank', 2, 35, FINE, true, 'S1-plank');
    expect(e).toMatchObject({ segnata: true, restano: 0, ultimo: true });
    expect(b.toast.map((t) => t.testo)).toEqual(['Plank 35" completato · esercizio finito']);
  });

  it('plank perso (viva = false): la serie si segna in silenzio', () => {
    const b = banco({ ora: ORA_S1, sessioni: [plankAperto()] });
    b.ora.adesso = FINE + 3 * 60_000;
    const e = b.s.allenamento.segnaPlank('plank', 0, 35, FINE, false, 'S1-plank');
    expect(e.segnata).toBe(true);
    expect(b.stato.sessioni[0]?.esercizi['plank']?.[0]?.fatta).toBe(true);
    expect(b.toast).toEqual([]);
    expect(b.feste).toEqual([]);
  });

  it('serie già fatta: nulla da segnare', () => {
    const ses = plankAperto();
    ses.esercizi['plank'] = [S(0, 35), S(null, null, false), S(null, null, false)];
    const b = banco({ ora: ORA_S1, sessioni: [ses] });
    expect(b.s.allenamento.segnaPlank('plank', 0, 35, FINE, true, 'S1-plank').segnata).toBe(false);
    expect(b.modifiche).toEqual([]);
  });

  it('se modifica lancia (es. sola lettura) non segna e non rilancia', () => {
    const b = banco({ ora: ORA_S1, sessioni: [plankAperto()] });
    (b.s.archivio as { modifica: unknown }).modifica = () => { throw new Error('sola lettura'); };
    expect(b.s.allenamento.segnaPlank('plank', 0, 35, FINE, true, 'S1-plank').segnata).toBe(false);
  });
});

describe('vaiAllaSerie e focusAperto', () => {
  it('tab Allenamento e cassetto sulla prossima serie (kg; reps per corpo e tempo)', () => {
    const b = banco();
    b.s.allenamento.vaiAllaSerie();
    expect(b.registro).toContain('mostra:allenamento');
    expect(b.registro).toContain('cassetto.apri:hack-squat:0:kg');
    const b1 = banco({ ora: ORA_S1 });
    b1.stato.sessioni.push(aperta({ data: OGGI_S1, giorno: 'A', scheda: 1, settimana: 2, esercizi: tuttiTranne(b1) }));
    b1.s.allenamento.vaiAllaSerie();
    expect(b1.registro).toContain('cassetto.apri:plank:0:reps');
  });

  it('focusAperto segue StatoUi', () => {
    const b = banco();
    expect(b.s.allenamento.focusAperto()).toBe(false);
    b.s.ui.focus.aperto = true;
    expect(b.s.allenamento.focusAperto()).toBe(true);
  });
});

/** Giorno A della Scheda 1 con tutto fatto tranne il plank. */
function tuttiTranne(b: ReturnType<typeof banco>): Record<string, ReturnType<typeof S>[]> {
  const out: Record<string, ReturnType<typeof S>[]> = {};
  for (const e of corrente(b.s).giorno!.esercizi) if (e.id !== 'plank') out[e.id] = Array.from({ length: e.serie }, () => S(10, 8));
  return out;
}
