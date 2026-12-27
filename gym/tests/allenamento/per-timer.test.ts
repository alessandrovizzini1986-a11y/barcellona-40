// AllenamentoPerTimer (P08; contratto §2, §3.10; C-13, C-14, C-16; INV-128, INV-129, INV-138; N-11): seduta in corso
// = sessioneInCorso, prossima serie dal dominio, segnaPlank che non scrive mai senza una seduta valida.
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { COSTANTI } from '../../src/costanti.ts';
import { prossimaSerie, testoProssima, fraseProssima } from '../../src/dominio/prossima.ts';
import { azioni } from '../../src/ui/allenamento/azioni.ts';
import { modelloGuida } from '../../src/ui/allenamento/guida.ts';
import { corrente, rampeManuali } from '../../src/ui/allenamento/modello.ts';
import { ORA_S1, S, aperta, banco, ms, scheda, tutteFatte } from './aiuti.ts';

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

describe('il prossimo passo è uno solo per guida, voce, Focus Bar e timer nativo: l\'avvicinamento, dove la guida lo mostra', () => {
  const ORA_S3 = '2026-12-28T18:00:00', LP = 'vertical-leg-press', PD = 'push-down-mono';
  const bancoA = (esercizi: Parameters<typeof aperta>[0]['esercizi'] = {}) => banco({
    cat: catalogo, ora: ORA_S3, giorno: 'A',
    sessioni: [aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, esercizi, inizio: ms(ORA_S3), id: 'oggi' })],
  });

  it('Scheda 3, esercizio da cominciare con la rampa consigliata: testo e frase dicono il passo che la guida mostra', async () => {
    const b = bancoA(), al = b.s.allenamento;
    expect(modelloGuida(b.s, 'oggi')).toMatchObject({ stato: 'rampa', rampa: { k: 0, n: 3, kg: 75, rip: 6 } });
    expect(al.testoProssima()).toBe('rampa 75 × 6 · Vertical leg press');
    expect(al.fraseProssima()).toBe('Vertical leg press. Passo di rampa: 75 per 6');
    await azioni.rampaSpunta(b.s, LP, 0);                           // il passo dopo, come la guida
    expect(modelloGuida(b.s, 'oggi')?.rampa).toMatchObject({ k: 1, kg: 105 });
    expect(al.testoProssima()).toBe('rampa 105 × 4 · Vertical leg press');
    expect(al.fraseProssima()).toBe('Vertical leg press. Passo di rampa: 105 per 4');
    expect(al.prossimaSerie()).toMatchObject({ exId: LP, idx: 0 });  // la serie di lavoro resta quella del dominio
  });

  it('a fine esercizio, se quello dopo comincia dall\'avvicinamento: lo si annuncia col nome, non la prima serie di lavoro', () => {
    const tutti = tutteFatte(bancoA().dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = bancoA({ ...tutti, [PD]: [] }), al = b.s.allenamento, m = modelloGuida(b.s, 'oggi');
    expect(m).toMatchObject({ stato: 'rampa', p: { exId: PD, idx: 0 }, rampa: { k: 0, n: 2, kg: 5, rip: 8 } });
    expect(al.testoProssima()).toBe('rampa 5 × 8 · Push down monobraccio al cavo');   // col nome, come la frase
    expect(al.fraseProssima()).toBe('Push down monobraccio al cavo. Passo di rampa: 5 per 8');
  });

  it('rampa chiusa a mano («Salta l\'avvicinamento»), finita, o serie dopo la prima: la serie di lavoro, come sempre', async () => {
    const b = bancoA(), al = b.s.allenamento;
    rampeManuali(b.s.ui).set(LP, false);
    expect(modelloGuida(b.s, 'oggi')?.stato).toBe('serie');
    expect(al.testoProssima()).toBe(testoProssima(al.prossimaSerie()!));
    expect(al.fraseProssima()).toBe(fraseProssima(al.prossimaSerie()));
    expect(al.fraseProssima()).toMatch(/^Vertical leg press, serie 1, 150 chili/);
    const fatta = bancoA(), k = modelloGuida(fatta.s, 'oggi')?.rampa?.n ?? 0;
    for (let i = 0; i < k; i++) await azioni.rampaSpunta(fatta.s, LP, i);
    expect(fatta.s.allenamento.fraseProssima()).toMatch(/^Vertical leg press, serie 1,/);
    const seconda = bancoA({ [LP]: [S(150, 6)] });
    expect(seconda.s.allenamento.testoProssima()).toMatch(/^Vertical leg press · S2\/5/);
  });

  it('Schede 1 e 2: sempre la serie, anche con la rampa aperta a mano (come la 1.0)', () => {
    const b = banco();
    rampeManuali(b.s.ui).set('hack-squat', true);
    expect(modelloGuida(b.s)?.rampa).not.toBeNull();                // la guida la mostra, perché l'elenco la mostra
    expect(b.s.allenamento.testoProssima()).toBe('Hack squat · S1/4 · 10+10 × 6');
    expect(b.s.allenamento.fraseProssima()).toBe('Hack squat, serie 1, 10 per lato, 6 ripetizioni');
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
