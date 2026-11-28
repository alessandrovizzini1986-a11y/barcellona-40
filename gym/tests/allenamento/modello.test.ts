// Modello puro della vista Allenamento (P08; contratto §3.10; INV-060, 066, 068, 070, 074, 076, 077, 081, 082, 084,
// 104, 110; C-05; bp-4 §7.5, §9.1, §9.3). Dominio vero sul catalogo della 1.0, dati sintetici.
import { describe, expect, it } from 'vitest';
import { FIG, GUIDA, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import type { SchedaDef } from '../../src/types.ts';
import { costruisciModelloAllenamento, corrente, firmaStruttura, modelloRampa, rampeManuali } from '../../src/ui/allenamento/modello.ts';
import { listaHtml } from '../../src/ui/allenamento/card.ts';
import { ORA_S1, S, aperta, banco, ms, scheda, seduta, tutteFatte } from './aiuti.ts';

const OGGI = '2026-11-16';

describe('senza sedute: giorno, chip, hero, prossimo (INV-060, 066, 068, 070)', () => {
  const b = banco();
  const m = costruisciModelloAllenamento(b.s);

  it('il giorno corrente è il primo, chip «on» e «consigliato» su A; nessuna scrittura', () => {
    expect(m.giorno?.id).toBe('A');
    expect(m.chip).toEqual([{ id: 'A', nome: 'Giorno A', on: true, sugg: true }, { id: 'B', nome: 'Giorno B', on: false, sugg: false }]);
    expect(m.sessione).toBeNull();
    expect(b.modifiche).toEqual([]);
    expect(b.stato.sessioni).toEqual([]);
  });

  it('hero: 0 serie su 27 previste, pronto, barra della scheda', () => {
    expect(m.hero).toMatchObject({ giorno: 'A', nome: 'Giorno A', pct: 0, fatte: 0, tot: 27, vol: 0, minuti: 0, inizio: null, schedaNome: 'Scheda 2' });
    expect(m.hero?.prog.previste).toBe(12);
  });

  it('prossimo: 8 esercizi, 27 serie, stima (rec 0 vale 60 s), «mai fatto prima», una riga per esercizio', () => {
    expect(m.prossimo).toMatchObject({ giorno: 'A', esercizi: 8, serie: 27, quando: 'mai fatto prima' });
    // Σ serie·((rec||60)+40)/60: 4·190 + 4·145 + 3·80 + 4·160 + 3·100 + 3·130 + 3·100 + 3·130
    expect(m.prossimo?.minuti).toBe(Math.round((760 + 580 + 240 + 640 + 300 + 390 + 300 + 390) / 60));
    expect(m.prossimo?.righe.map((r) => r.id)).toEqual(m.giorno?.esercizi.map((e) => e.id));
    expect(m.prossimo?.righe.filter((r) => r.ss).map((r) => r.id)).toEqual(['australian-pull-up', 'push-up-sbarra', 'curl-ez', 'french-press-ez']);
  });

  it('un esercizio alla volta: aperto solo l\'attivo, gli altri chiusi senza righe (INV-074, §4.6)', () => {
    expect(m.attivo).toBe('hack-squat');
    expect(m.card.filter((c) => c.aperto).map((c) => c.ex.id)).toEqual(['hack-squat']);
    expect(m.card.filter((c) => !c.aperto).every((c) => c.righe.length === 0)).toBe(true);
    const hs = m.card[0];
    expect(hs?.righe.map((r) => [r.i, r.next, r.max, r.kg, r.reps])).toEqual([
      [0, true, false, { valore: 10, origine: 'target' }, { valore: 6, origine: 'target' }],
      [1, false, false, { valore: 10, origine: 'target' }, { valore: 6, origine: 'target' }],
      [2, false, false, { valore: 10, origine: 'target' }, { valore: 6, origine: 'target' }],
      [3, false, true, { valore: 10, origine: 'target' }, { valore: null, origine: 'vuoto' }],
    ]);
    expect(hs?.target).toBe('3× 10+10 kg×6 · 10+10 kg×max');
    expect(hs?.gruppo).toBe('Gambe');
  });

  it('niente testata quando il Contesto segue il calendario (C-05)', () => {
    expect(m.testata).toBeNull();
  });

  it('riscaldamento e stretching dalla scheda del Contesto (INV-104, INV-106)', () => {
    expect(m.warm).toMatchObject({ fatti: 0, minuti: 15, completo: false, ridotto: false });
    expect(m.warm?.voci.map((v) => v.n)).toEqual(['Aerobico', 'Mobilità']);
    expect(m.stretch).toMatchObject({ min: 10, ok: false });
  });
});

describe('seduta in corso', () => {
  const ses = aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:40:00'),
    esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(null, null, false), S(null, null, false)] } });

  it('testata «Scheda 2 · settimana 6 · seduta in corso» quando il Contesto è tenuto dalla seduta (C-05)', () => {
    const m = costruisciModelloAllenamento(banco({ sessioni: [ses] }).s);
    expect(m.testata).toBe('Scheda 2 · settimana 6 · seduta in corso');
  });

  it('hero: serie fatte, volume dei soli kg sollevati, minuti dall\'inizio; prossimo nascosto (INV-068, INV-070)', () => {
    const m = costruisciModelloAllenamento(banco({ sessioni: [ses] }).s);
    expect(m.hero).toMatchObject({ fatte: 2, tot: 27, vol: 120, minuti: 20 });
    expect(m.hero?.pct).toBeCloseTo(2 / 27);
    expect(m.prossimo).toBeNull();
    expect(m.card[0]?.righe.map((r) => r.next)).toEqual([false, false, true, false]);
  });

  it('il luogo viene dalla seduta, o dal luogo riconosciuto se la seduta non c\'è ancora', () => {
    const b = banco();
    b.s.ui.luogoAttuale = { id: 'l1', nome: 'Palestra Uno' };
    expect(costruisciModelloAllenamento(b.s).hero?.luogo).toBe('Palestra Uno');
  });
});

describe('fisarmonica e superset (INV-073, INV-074, INV-082)', () => {
  it('a giorno B, finiti i primi quattro, si apre la coppia del superset B5', () => {
    const b = banco({ giorno: 'B' });
    const es = tutteFatte(b.dominio, scheda(2), 6, 'B', 4);
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'B', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:00:00'), esercizi: es }));
    const m = costruisciModelloAllenamento(b.s);
    expect(m.attivo).toBe('shoulder-press');
    expect(m.card.filter((c) => c.aperto).map((c) => c.ex.id)).toEqual(['shoulder-press', 'rematore-inclinata']);
    expect(m.card.slice(0, 4).every((c) => c.finito && !c.aperto)).toBe(true);
    expect(m.card[0]?.sommario).toBe('✓ 4× 10+10×8');
    const html = listaHtml(m.card, { plankInCorso: null, schermoSupportato: true, fig: FIG });
    expect(html).toContain('<div class="ssgroup" data-ss="B5"><div class="sshead">⇄ Superset · 3 giri <span>nessuna pausa tra i due · rec 1&#39;30–2&#39; tra i giri</span></div>');
  });

  it('le scelte manuali valgono finché l\'esercizio attivo non cambia (r.2276)', () => {
    const b = banco();
    b.s.ui.attivoPrima = 'hack-squat';
    b.s.ui.aperti.add('leg-curl-mono');
    b.s.ui.chiusi.add('hack-squat');
    const m = costruisciModelloAllenamento(b.s);
    expect(m.cambioAttivo).toBe(false);
    expect(m.card.filter((c) => c.aperto).map((c) => c.ex.id)).toEqual(['leg-curl-mono']);
    b.s.ui.attivoPrima = 'chin-up';
    const m2 = costruisciModelloAllenamento(b.s);
    expect(m2.cambioAttivo).toBe(true);
    expect(m2.card.filter((c) => c.aperto).map((c) => c.ex.id)).toEqual(['hack-squat']);
  });

  it('la firma della struttura cambia con l\'esercizio attivo, non con un valore scritto', () => {
    const b = banco();
    const f0 = firmaStruttura(costruisciModelloAllenamento(b.s));
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: { 'hack-squat': [S(12.5, null, false)] } }));
    expect(firmaStruttura(costruisciModelloAllenamento(b.s))).toBe(f0);
    b.stato.sessioni[0]!.esercizi['hack-squat']![0]!.fatta = true;
    expect(firmaStruttura(costruisciModelloAllenamento(b.s))).not.toBe(f0);
  });
});

describe('card: record, la volta scorsa, Live PR, RIR (INV-076, 081, 110; bp-4 §9.1, §9.3)', () => {
  const prima = seduta({ data: '2026-11-09', giorno: 'A', scheda: 2, settimana: 5,
    esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)] } });

  it('riga «record» e confronto con la volta scorsa sulla stessa serie; PR solo sul valore scritto', () => {
    const b = banco({ sessioni: [prima] });
    b.s.ui.attivoPrima = 'hack-squat';
    b.s.ui.aperti.add('leg-curl-mono');
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
      esercizi: { 'leg-curl-mono': [S(22.5, null, false), S(null, null, false), S(null, null, false)] } }));
    const c = costruisciModelloAllenamento(b.s).card.find((x) => x.ex.id === 'leg-curl-mono');
    expect(c?.ultima).toEqual({ record: '20', max: null });
    const [r0, r1] = c?.righe ?? [];
    expect(r0?.kg).toEqual({ valore: 22.5, origine: 'scritto' });
    expect(r0?.prec).toMatchObject({ testo: 'prima 15 × 12', segno: 'su' });
    expect(r0?.live?.carico).toBe(true);
    // la seconda riga mostra il target (22,5) ma non è scritta: niente PR
    expect(r1?.kg).toEqual({ valore: 22.5, origine: 'target' });
    expect(r1?.live).toBeNull();
    expect(r1?.prec).toMatchObject({ testo: 'prima 17,5 × 10', segno: 'su' });
  });

  it('badge RECORD su una serie fatta oltre il record; RIR solo a esercizio finito e non a tempo', () => {
    const b = banco({ sessioni: [prima] });
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, rir: { 'leg-curl-mono': 1 },
      esercizi: { 'leg-curl-mono': [S(25, 8), S(22.5, 10), S(20, 12)] } }));
    const c = costruisciModelloAllenamento(b.s).card.find((x) => x.ex.id === 'leg-curl-mono');
    expect(c?.record).toBe(true);
    expect(c?.finito).toBe(true);
    expect(c?.rir).toEqual({ v: 1 });
    const plank = costruisciModelloAllenamento(banco({ ora: ORA_S1 }).s).card.find((x) => x.ex.id === 'plank');
    expect(plank?.rir).toBeNull();
    expect(plank?.plank).toEqual({ idx: 0, sec: 35 });
    expect(plank?.ultima).toBeNull();
  });
});

describe('rampa (bp-4 §7.3–7.5; coordinatore: niente card vuote)', () => {
  it('hack squat 10+10 × 6: pesante, consigliata e aperta da sola, 5×6 · 7,5×4', () => {
    const b = banco();
    const r = costruisciModelloAllenamento(b.s).card[0]?.rampa;
    expect(r).toMatchObject({ exId: 'hack-squat', aperta: true, protocollo: 'pesante', lavoro: 10 });
    expect(r?.passi).toEqual([{ kg: 5, rip: 6, fatta: false }, { kg: 7.5, rip: 4, fatta: false }]);
  });

  it('niente rampa per corpo libero, assistiti, tempo e carichi troppo leggeri', () => {
    const b = banco();
    const c = corrente(b.s);
    const g = c.giorno!;
    const ex = (id: string) => g.esercizi.find((e) => e.id === id)!;
    expect(modelloRampa(b.s, g, ex('chin-up'), null)).toBeNull();
    const bB = banco({ giorno: 'B' });
    const gB = corrente(bB.s).giorno!;
    expect(modelloRampa(bB.s, gB, gB.esercizi.find((e) => e.id === 'dip-assistiti')!, null)).toBeNull();
    const b1 = banco({ ora: ORA_S1, giorno: 'B' });
    const g1 = corrente(b1.s).giorno!;
    expect(modelloRampa(b1.s, g1, g1.esercizi.find((e) => e.id === 'alzate-laterali')!, null)).toBeNull();   // 4 kg < 2·2,5
    const bA = banco({ ora: ORA_S1 });
    const gA = corrente(bA.s).giorno!;
    expect(modelloRampa(bA.s, gA, gA.esercizi.find((e) => e.id === 'plank')!, null)).toBeNull();
  });

  it('in superset la rampa c\'è ma resta chiusa finché non la si apre; la scelta manuale vince', () => {
    const b = banco({ giorno: 'B' });
    const c = corrente(b.s), g = c.giorno!;
    const pd = g.esercizi.find((e) => e.id === 'push-down-corda')!;
    expect(modelloRampa(b.s, g, pd, null)?.aperta).toBe(false);
    rampeManuali(b.s.ui).set('stacchi-rumeni', false);
    // nel disegno in cui l'attivo cambia (qui il primo: attivoPrima null) la scelta manuale non conta
    expect(costruisciModelloAllenamento(b.s).card[0]?.rampa?.aperta).toBe(true);
    // a esercizio attivo invariato la scelta manuale vince sulla consigliata
    b.s.ui.attivoPrima = 'stacchi-rumeni';
    expect(costruisciModelloAllenamento(b.s).card[0]?.rampa?.aperta).toBe(false);
  });

  it('i passi spuntati restano come sono stati fatti, gli altri seguono il carico scritto', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
      esercizi: { 'hack-squat': [S(20, null, false)] }, rampa: { 'hack-squat': [{ kg: 5, rip: 6, fatta: true }] } }));
    const r = costruisciModelloAllenamento(b.s).card[0]?.rampa;
    // lavoro 20+20 × 6: 10×6 · 15×4 · 17,5×2; il primo passo resta 5×6 fatto
    expect(r?.passi).toEqual([{ kg: 5, rip: 6, fatta: true }, { kg: 15, rip: 4, fatta: false }, { kg: 17.5, rip: 2, fatta: false }]);
  });
});

describe('casi limite', () => {
  it('INV-084: giorno senza esercizi → messaggio e nessuna card', () => {
    const vuota: SchedaDef = {
      id: 9, nome: 'Scheda vuota', obiettivo: 'prova', sedute: 1, inizio: '2026-11-01', fine: '2026-12-31', settimane: 8,
      riscaldamento: [], stretching: { min: 5, d: 'x' }, giorni: [{ id: 'A', nome: 'Giorno A', esercizi: [] }],
    };
    const b = banco({ cat: creaCatalogo([vuota], FIG, GUIDA) });
    const m = costruisciModelloAllenamento(b.s);
    expect(m.card).toEqual([]);
    expect(m.prossimo).toBeNull();
    expect(listaHtml(m.card, { plankInCorso: null, schermoSupportato: false, fig: FIG }))
      .toBe('<div class="empty"><span class="big">🗒️</span>Nessun esercizio in questo giorno.<br>Aggiungili dalla tab <b>Scheda</b>.</div>');
  });

  it('riscaldamento tutto spuntato → card ridotta; riaperta con warmOpen (INV-104)', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: {}, warm: { w0: true, w1: true } }));
    expect(costruisciModelloAllenamento(b.s).warm).toMatchObject({ fatti: 2, completo: true, ridotto: true });
    b.stato.sessioni[0]!.warmOpen = true;
    expect(costruisciModelloAllenamento(b.s).warm?.ridotto).toBe(false);
  });

  it('RT della Scheda 1: target, cronometro fermo con i secondi registrati', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    b.stato.sessioni.push(aperta({ data: '2026-09-07', giorno: 'B', scheda: 1, settimana: 2, esercizi: {},
      rt: { 'push-up-ginocchia': { reps: 32, sec: 400, start: null } } }));
    const rt = costruisciModelloAllenamento(b.s).card.find((c) => c.ex.id === 'push-up-ginocchia')?.rt;
    expect(rt).toEqual({ target: 30, sec: 400, corre: false, reps: 32, registrati: 400, limite: 480, passo: 5 });
  });
});
