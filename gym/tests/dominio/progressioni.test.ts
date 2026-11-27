// Progressioni indicizzate (bp-4 §5.6, §11, §12; INV-033…039): proprietà contro la 1.0 alla lettera su 2.000 semi,
// oro della 1.0 congelata (scenari A/B/C/R), invarianti T1…T11, infoProg (C-17) coerente con statoProgTxt.
import { describe, expect, it } from 'vitest';
import type { EsConProg, EsRT, EsercizioDef, Sessione, StatoProg, Suggerimento } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { costruisciIndice, infoProg, passoProg } from '../../src/dominio/progressioni.ts';
import { haProg, suggerimento, targetTxt } from '../../src/dominio/target.ts';
import { S, mulberry32, ordina, scenarioA, scenarioB, scenarioC, seduta, storiaCasuale } from '../fabbrica/sintetico.ts';
import { catalogoV1, contestoA, dominioSu, htmlDaInfo, leggiOro } from './aiuti.ts';
import { v1 } from './v1.ts';

const def = (id: string): EsercizioDef => {
  const e = catalogo.defById(id);
  if (!e) throw new Error('esercizio sconosciuto ' + id);
  return e;
};
const prog = (id: string): EsConProg => {
  const e = def(id);
  if (!haProg(e)) throw new Error(id + ' senza prog');
  return e;
};
const rt = (id: string): EsRT => {
  const e = def(id);
  if (e.tipo !== 'rt') throw new Error(id + ' non RT');
  return e;
};
// la proprietà confronta con la 1.0, che conosce solo S1 e S2: una Scheda 3 (§7.6) non allunga né cambia il test
const TUTTI = catalogoV1.schede.flatMap((sc) => sc.giorni.flatMap((g) => g.esercizi));
const CON_PROG = TUTTI.filter(haProg);
const RT = TUTTI.flatMap((e) => (e.tipo === 'rt' ? [e] : []));
/** Dominio sulle sedute NELL'ORDINE DATO: la 1.0 guarda l'ordine dell'array, non la data. */
const nellOrdine = (ss: readonly Sessione[]) => creaDominio(catalogoV1, () => ss);

describe('proprietà: indice + linee del tempo = 1.0 alla lettera (2.000 storie casuali)', () => {
  it('statoProg, targetSerie e targetRT identici per w = 0…8', () => {
    expect(CON_PROG.length).toBeGreaterThan(0);
    expect(RT.length).toBeGreaterThan(0);
    for (let seme = 1; seme <= 2000; seme++) {
      const r = mulberry32(seme * 31 + 7);
      let ss = storiaCasuale(seme, 1 + (seme % 40), catalogoV1.schede);
      // a volte scheda o settimana mancano (si deducono come r.1483–1501); metà delle storie fuori ordine
      for (const s of ss) {
        if (r() < 0.3) s.scheda = 0;
        if (r() < 0.3) s.settimana = 0;
      }
      if (seme % 2) ss = ordina(ss);
      const d = nellOrdine(ss), vecchia = v1(ss, catalogoV1.schede);
      for (const e of CON_PROG) {
        for (let w = 0; w <= 8; w++) {
          const dove = 'seme ' + String(seme) + ' ' + e.id + ' w' + String(w);
          expect(d.statoProg(e, w), dove).toEqual(vecchia.statoProg(e, w));
          expect(d.targetSerie(e, w), dove).toEqual(vecchia.targetSerie(e, w));
        }
      }
      for (const e of RT) for (let w = 0; w <= 8; w++) expect(d.targetRT(w, e), 'rt seme ' + String(seme) + ' w' + String(w)).toBe(vecchia.targetRT(w, e));
    }
  }, 30_000);                                              // circa 4 s da solo: il limite predefinito di 5 s è troppo vicino
});

interface OroProg {
  commit: string;
  ora: Record<string, string>;
  fixture: Record<string, Sessione[]>;
  casi: {
    scenario: string; ora: string; settimanaBoot: number;
    stati: { exId: string; w: number; statoProg: StatoProg; targetTxt: string }[];
    testi: { exId: string; w: number; statoProgTxt: string; suggerimento: Suggerimento }[];
    targetRT: { exId: string; w: number; valore: number }[];
  }[];
}
const oro = leggiOro<OroProg>('progressioni');

describe('oro progressioni.json (1.0 congelata, scenari A/B/C di bp-4 §12 e R dei push up a tempo)', () => {
  it('è la 1.0 di 8bb76de con i quattro scenari', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi.map((c) => c.scenario)).toEqual(['A', 'B', 'C', 'R']);
    // la fabbrica produce ancora le stesse sedute
    expect(oro.fixture.A).toEqual(scenarioA().sessioni);
    expect(oro.fixture.B).toEqual(scenarioB().sessioni);
    expect(oro.fixture.C).toEqual(scenarioC().sessioni);
  });
  describe.each(oro.casi)('scenario $scenario', (c) => {
    const sessioni = oro.fixture[c.scenario] ?? [];
    const d = dominioSu(sessioni);
    it('settimana del Contesto = SETT della 1.0 al boot', () => {
      expect(contestoA(d, c.ora).settimana).toBe(c.settimanaBoot);
    });
    it('statoProg (storia compresa) e targetTxt per w = 1…7', () => {
      for (const x of c.stati) {
        expect(d.statoProg(prog(x.exId), x.w), x.exId + ' w' + String(x.w)).toEqual(x.statoProg);
        expect(targetTxt(d.appiattisci(def(x.exId), x.w))).toBe(x.targetTxt);
      }
    });
    it('infoProg ricostruisce statoProgTxt; suggerimento uguale (w = 1…6)', () => {
      for (const x of c.testi) {
        const ctx = contestoA(d, c.ora, x.w);
        expect(htmlDaInfo(infoProg(d, ctx, x.exId)), x.exId + ' w' + String(x.w)).toBe(x.statoProgTxt);
        expect(suggerimento(d, ctx, d.appiattisci(def(x.exId), x.w))).toEqual(x.suggerimento);
      }
    });
    it('targetRT per w = 1…7', () => {
      for (const x of c.targetRT) expect(d.targetRT(x.w, rt(x.exId))).toBe(x.valore);
    });
  });
});

describe('scenari con i numeri di bp-4 §12 (verificati sulla 1.0)', () => {
  const kg = (ss: readonly Sessione[], id: string, w: number): number => dominioSu(ss).statoProg(prog(id), w).kg;
  it('A: hack 10 → 12,5 → 15 → 15 → 20 (dal carico usato); dip −35×6…×9 → −30×6; stacchi 16 → 18 → 18 → 20', () => {
    const ss = scenarioA().sessioni;
    expect([1, 2, 3, 4, 5].map((w) => kg(ss, 'hack-squat', w))).toEqual([10, 12.5, 15, 15, 20]);
    const dip = [1, 2, 3, 4, 5].map((w) => dominioSu(ss).statoProg(prog('dip-assistiti'), w)).map((s) => [s.kg, s.rip]);
    expect(dip).toEqual([[-35, 6], [-35, 7], [-35, 8], [-35, 9], [-30, 6]]);
    expect([1, 2, 3, 4, 5].map((w) => kg(ss, 'stacchi-rumeni', w))).toEqual([16, 18, 18, 20, 20]);
  });
  it('A: testi di statoProgTxt in settimana 5', () => {
    const d = dominioSu(scenarioA().sessioni), ctx = contestoA(d, scenarioA().ora);
    expect(ctx.settimana).toBe(5);
    expect(htmlDaInfo(infoProg(d, ctx, 'hack-squat'))).toBe('<br>Settimana 4: max 9 rip a 17.5+17.5 kg → <b>+2.5+2.5 kg</b>.');
    expect(htmlDaInfo(infoProg(d, ctx, 'dip-assistiti'))).toBe('<br>Settimana 4: max 9 rip a -35 kg → <b>assistenza -30 kg, si riparte da 3×6</b>.');
    expect(infoProg(d, ctx, 'hack-squat')).toEqual({ tipo: 'ultima', w: 4, max: 9, kgTxt: '17.5+17.5', su: '+2.5+2.5 kg' });
    expect(infoProg(d, ctx, 'stacchi-rumeni')).toEqual({ tipo: 'ultima', w: 4, max: 0, kgTxt: '20+20', su: null });
  });
  it('A: suggerimento in settimana 5', () => {
    const d = dominioSu(scenarioA().sessioni), ctx = contestoA(d, scenarioA().ora);
    const sug = (id: string): Suggerimento => suggerimento(d, ctx, d.appiattisci(def(id), 5));
    expect(sug('hack-squat')).toEqual({ txt: '20+20 kg', serieTxt: '4 serie', su: true, delta: '+5+5' });
    expect(sug('dip-assistiti')).toMatchObject({ txt: 'assist. 30 kg', su: true, delta: '−5 assist.' });
    expect(sug('stacchi-rumeni')).toMatchObject({ txt: '20+20 kg', su: false, delta: '+0+0' });
  });
  it('B (audit 3): hack 10·10·15·15·20·22,5, dip −35×6·6·7·8·8·8, stacchi 16·16·18·20·22·22', () => {
    const d = dominioSu(scenarioB().sessioni), w6 = [1, 2, 3, 4, 5, 6];
    expect(w6.map((w) => d.statoProg(prog('hack-squat'), w).kg)).toEqual([10, 10, 15, 15, 20, 22.5]);
    expect(w6.map((w) => d.statoProg(prog('dip-assistiti'), w)).map((s) => [s.kg, s.rip])).toEqual([[-35, 6], [-35, 6], [-35, 7], [-35, 8], [-35, 8], [-35, 8]]);
    expect(w6.map((w) => d.statoProg(prog('stacchi-rumeni'), w).kg)).toEqual([16, 16, 18, 20, 22, 22]);
  });
  it('C: varianti del dip (niente scala fuori dalla settimana 4, kg della serie a max)', () => {
    const d = dominioSu(scenarioC().sessioni);
    expect([2, 3, 4, 5, 6].map((w) => d.statoProg(prog('dip-assistiti'), w)).map((s) => [s.kg, s.rip])).toEqual([[-35, 7], [-30, 8], [-30, 9], [-25, 6], [-25, 7]]);
  });
  it('R: push up a tempo 30 → 35 (479″), 35 (480″), 35 (34 < 35): conta la PRIMA seduta della settimana', () => {
    const r = (reps: number, sec: number) => ({ 'push-up-ginocchia': { reps, sec, start: null } });
    const b = (data: string, settimana: number, x: ReturnType<typeof r>, seme = 'b') => seduta({ data, settimana, giorno: 'B', scheda: 1, esercizi: {}, rt: x, seme });
    const ss = [b('2026-09-03', 1, r(30, 479)), b('2026-09-10', 2, r(35, 480)), b('2026-09-17', 3, r(34, 360)),
      b('2026-09-22', 4, r(35, 300), 'x'), b('2026-09-24', 4, r(20, 600), 'y')];
    const d = dominioSu(ss), e = rt('push-up-ginocchia');
    expect([1, 2, 3, 4, 5].map((w) => d.targetRT(w, e))).toEqual([30, 35, 35, 35, 40]);
  });
});

describe('invarianti del trainer (bp-4 §11)', () => {
  const hack = prog('hack-squat'), dip = prog('dip-assistiti');
  const max = (kg: number | null, reps: number, fatta = true) => [S(10, 6), S(10, 6), S(10, 6), S(kg, reps, fatta)];
  const una = (es: Record<string, ReturnType<typeof max>>, settimana = 1, giorno = 'A') =>
    seduta({ data: '2026-10-13', settimana, giorno, scheda: 2, esercizi: es });
  it('T1: si riparte dal carico usato nella serie a max', () => {
    const r = passoProg(hack, 1, { kg: 10, rip: 6 }, una({ 'hack-squat': max(17.5, 9) }));
    expect(r.st).toEqual({ kg: 20, rip: 6 });
    expect(r.voce).toEqual({ w: 1, kg: 17.5, rip: 6, max: 9, su: '+2.5+2.5 kg' });
  });
  it('T2: aumento con max ≥ 8, non con 7', () => {
    expect(passoProg(hack, 1, { kg: 10, rip: 6 }, una({ 'hack-squat': max(10, 7) })).st.kg).toBe(10);
    expect(passoProg(hack, 1, { kg: 10, rip: 6 }, una({ 'hack-squat': max(10, 8) })).st.kg).toBe(12.5);
  });
  it('T3: passo 2 per mano negli stacchi con «+2+2 kg» e toFixed(2)', () => {
    const r = passoProg(prog('stacchi-rumeni'), 1, { kg: 16, rip: 6 }, una({ 'stacchi-rumeni': max(16, 8) }));
    expect(r.st.kg).toBe(18);
    expect(r.voce).toMatchObject({ su: '+2+2 kg' });
    expect(passoProg(hack, 1, { kg: 0.1, rip: 6 }, una({ 'hack-squat': max(0.1, 8) })).st.kg).toBe(2.6);
  });
  it('T4: dip +1 rip con max ≥ rip+2, non con rip+1', () => {
    const d = (reps: number) => passoProg(dip, 1, { kg: -35, rip: 6 }, una({ 'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6), S(-35, reps)] }, 1, 'B'));
    expect(d(7).st.rip).toBe(6);
    expect(d(8).st.rip).toBe(7);
    expect(d(8).voce).toMatchObject({ su: '+1 rip a serie' });
  });
  it('T5: la scala solo alla settimana 4 e solo con 3×9; la scala vince sul +1', () => {
    const tre9 = (k: number, ultima: number) => passoProg(dip, k, { kg: -35, rip: 9 },
      una({ 'dip-assistiti': [S(-35, 9), S(-35, 9), S(-35, 9), S(-35, ultima)] }, k, 'B'));
    expect(tre9(4, 12).st).toEqual({ kg: -30, rip: 6 });
    expect(tre9(4, 12).voce).toMatchObject({ su: 'assistenza -30 kg, si riparte da 3×6' });
    expect(tre9(1, 12).st).toEqual({ kg: -35, rip: 10 });
    const r = passoProg(dip, 4, { kg: -35, rip: 8 }, una({ 'dip-assistiti': [S(-35, 9), S(-35, 9), S(-35, 8), S(-35, 9)] }, 4, 'B'));
    expect(r.st).toEqual({ kg: -35, rip: 8 });
  });
  it('T6: kg = mx.kg anche per gli assistiti', () => {
    const r = passoProg(dip, 2, { kg: -35, rip: 7 }, una({ 'dip-assistiti': [S(-35, 7), S(-35, 7), S(-35, 7), S(-30, 9)] }, 2, 'B'));
    expect(r.st).toEqual({ kg: -30, rip: 8 });
  });
  it('T7: settimana senza seduta → voce nulla, target invariato', () => {
    expect(passoProg(hack, 3, { kg: 15, rip: 6 }, null)).toEqual({ st: { kg: 15, rip: 6 }, voce: { w: 3, nulla: true, kg: 15, rip: 6 } });
  });
  it('max non fatta o con kg null: nessun aumento / carico non sostituito', () => {
    expect(passoProg(hack, 1, { kg: 10, rip: 6 }, una({ 'hack-squat': max(30, 12, false) })).st).toEqual({ kg: 10, rip: 6 });
    expect(passoProg(hack, 1, { kg: 10, rip: 6 }, una({ 'hack-squat': max(null, 9) })).st).toEqual({ kg: 12.5, rip: 6 });
  });
  it('T8: conta l\'ULTIMA seduta chiusa della settimana (ordine dell\'array), non quella aperta', () => {
    const a = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': max(10, 9) }, seme: 'a' });
    const b = seduta({ data: '2026-10-15', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': max(10, 5) }, seme: 'b' });
    const aperta = seduta({ data: '2026-10-16', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': max(10, 12) }, chiusa: false });
    expect(nellOrdine([a, b, aperta]).statoProg(hack, 2).kg).toBe(10);
    expect(nellOrdine([b, a]).statoProg(hack, 2).kg).toBe(12.5);
  });
  it('T11: conta la settimana congelata della seduta, non la data', () => {
    const s = seduta({ data: '2026-10-27', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': max(10, 9) } });
    const d = dominioSu([s]);
    expect(d.statoProg(hack, 2).kg).toBe(12.5);
    expect(d.statoProg(hack, 3).storia).toEqual([{ w: 1, kg: 10, rip: 6, max: 9, su: '+2.5+2.5 kg' }, { w: 2, nulla: true, kg: 12.5, rip: 6 }]);
  });
  it('w ≤ 1: stato base e storia vuota; w oltre le settimane: voci nulla', () => {
    const d = dominioSu([]);
    expect(d.statoProg(hack, 0)).toEqual({ kg: 10, rip: 6, storia: [] });
    expect(d.statoProg(hack, 1)).toEqual({ kg: 10, rip: 6, storia: [] });
    expect(d.statoProg(hack, 9).storia).toHaveLength(8);
  });
  it('statoProg restituisce un oggetto nuovo: modificarlo non sporca la cache', () => {
    const d = dominioSu(scenarioA().sessioni);
    const a = d.statoProg(hack, 5);
    (a as { kg: number }).kg = 999;
    (a.storia as unknown[]).length = 0;
    expect(d.statoProg(hack, 5).kg).toBe(20);
    expect(d.statoProg(hack, 5).storia).toHaveLength(4);
    expect(Object.isFrozen(d.statoProg(hack, 5).storia[0])).toBe(true);
  });
});

describe('costruisciIndice', () => {
  it('ultima seduta chiusa per scheda|settimana|esercizio; prima con rt.sec vero; le aperte non contano', () => {
    const a = seduta({ data: '2026-09-01', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10)] }, rt: { 'push-up-ginocchia': { reps: 30, sec: 0, start: null } }, seme: 'a' });
    const b = seduta({ data: '2026-09-02', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10)] }, rt: { 'push-up-ginocchia': { reps: 30, sec: 400, start: null } }, seme: 'b' });
    const c = seduta({ data: '2026-09-03', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10, false)] }, rt: { 'push-up-ginocchia': { reps: 30, sec: 300, start: null } }, seme: 'c' });
    const aperta = seduta({ data: '2026-09-04', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10)] }, chiusa: false });
    const i = costruisciIndice([a, b, c, aperta], catalogo);
    expect(i.ultima.get('1|1|lat-prona')).toBe(b);
    expect(i.primaRT.get('1|1|push-up-ginocchia')).toBe(b);
    expect([...i.ultima.keys()]).toEqual(['1|1|lat-prona']);
  });
  it('scheda e settimana dedotte quando mancano (r.1483–1501)', () => {
    const s = seduta({ data: '2026-10-21', settimana: 0, giorno: 'A', scheda: 0, esercizi: { 'hack-squat': [S(10, 6)] } });
    expect([...costruisciIndice([s], catalogo).ultima.keys()]).toEqual(['2|2|hack-squat']);
  });
});

describe('infoProg (C-17)', () => {
  it('null per esercizi senza prog, sconosciuti o fuori dalla scheda del Contesto', () => {
    const d = dominioSu(scenarioA().sessioni);
    const ctx = contestoA(d, '2026-11-10T18:00:00');
    expect(infoProg(d, ctx, 'leg-press')).toBeNull();
    expect(infoProg(d, ctx, 'chin-up')).toBeNull();
    expect(infoProg(d, ctx, 'non-esiste')).toBeNull();
    const s1 = contestoA(d, '2026-09-20T18:00:00');
    expect(s1.scheda.id).toBe(1);
    expect(infoProg(d, s1, 'hack-squat')).toBeNull();
  });
  it('senza settimane reali: «si parte dal carico base» con la settimana del Contesto', () => {
    const d = dominioSu([]);
    expect(infoProg(d, contestoA(d, '2026-11-03T18:00:00'), 'dip-assistiti')).toEqual({ tipo: 'base', settimana: 4 });
  });
});
