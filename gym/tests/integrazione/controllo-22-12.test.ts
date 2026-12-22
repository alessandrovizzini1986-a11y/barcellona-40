// Controllo generale del 22/12: un caso per ogni difetto trovato (dati sintetici, Scheda 3 vera).
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { esitoEs } from '../../src/dominio/esiti.ts';
import { aderenza, volumeGruppi } from '../../src/dominio/metriche.ts';
import { serieSettimanali } from '../../src/dominio/muscoli.ts';
import { esitoSpunta } from '../../src/dominio/spunta.ts';
import { suggerimento } from '../../src/dominio/target.ts';
import { fraseProssima, prossimaSerie, testoProssima } from '../../src/dominio/prossima.ts';
import { cellaDi, spuntaSerie } from '../../src/ui/allenamento/azioni.ts';
import { corrente } from '../../src/ui/allenamento/modello.ts';
import { virgole } from '../../src/ui/formato.ts';
import { modelloScheda, modelloSettimana, schedaHtml } from '../../src/ui/storico/settimana.ts';
import { S, banco, ms, seduta } from '../allenamento/aiuti.ts';
import { dominioSu } from '../dominio/aiuti.ts';

const LP = 'vertical-leg-press', ALZ = 'alzate-laterali-emom', CURL = 'curl-hammer', SP = 'side-plank';
const n = (k: number, kg: number | null, r: number) => Array.from({ length: k }, () => S(kg, r));
const chiusa = (data: string, giorno: string, settimana: number, esercizi: Sessione['esercizi']): Sessione => seduta({ id: data, data, giorno, settimana, scheda: 3, esercizi });
const aperta = (esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ id: 'oggi', data: '2026-12-22', giorno: 'B', settimana: 4, scheda: 3, esercizi }), chiusa: false, fine: null, inizio: ms('2026-12-22T19:00:00'), ...extra });
const ORA = '2026-12-22T19:30:00';
const ctxDi = (d: ReturnType<typeof dominioSu>, ora = ORA) => calcolaContesto(d, ms(ora), null);

describe('settimane saltate nella tabella di Stefano', () => {
  const ss = [chiusa('2026-12-01', 'A', 2, { [LP]: n(5, 130, 8) }), chiusa('2026-12-07', 'A', 3, { [LP]: n(5, 140, 7) }),
    chiusa('2026-12-21', 'A', 4, { [LP]: n(5, 190, 6) }), chiusa('2026-12-28', 'A', 5, { [LP]: n(5, 191, 6) })];
  const d = dominioSu(ss, catalogo), ctx = ctxDi(d, '2026-12-28T21:00:00');
  it('le date sono quelle delle sedute e il confronto è con la seduta appena prima', () => {
    const m = modelloSettimana(d, ctx, { scheda: 3, settimana: 4 });
    expect([m?.dal, m?.al]).toEqual(['2026-12-21', '2026-12-27']);
    const r = modelloSettimana(d, ctx, { scheda: 3, settimana: 5 })?.gruppi[0]?.righe.find((x) => x.id === LP);
    expect(r?.confronto?.rif).toBe('21/12');
  });
  it('tutta la scheda: lunedì veri, «—» per le settimane non fatte', () => {
    const m = modelloScheda(d, ctx, 3);
    expect(m?.lunedi).toEqual([null, '2026-11-30', '2026-12-07', '2026-12-21', '2026-12-28', null]);
    expect(schedaHtml(m)).toContain('S1<small>—</small>');
  });
});

describe('a target', () => {
  it('più carico con una ripetizione in meno non è «sotto target» se il massimale stimato è più alto', () => {
    const s = chiusa('2026-12-21', 'A', 4, { [LP]: [S(150, 6), S(160, 6), S(170, 6), S(180, 6), S(190, 6)] }), d = dominioSu([s], catalogo);
    expect(esitoEs(d, ctxDi(d), s, LP)?.cls).toBe('up');
    expect(aderenza(d, s).ok).toBe(5);
    const poco = chiusa('2026-12-21', 'A', 4, { [LP]: [S(141, 2), ...n(4, 190, 6)] }), d2 = dominioSu([poco], catalogo);
    expect(esitoEs(d2, ctxDi(d2), poco, LP)?.cls).toBe('down');
  });
  it('AMRAP con l\'elastico: conta come fatto, e di due AMRAP vale il migliore', () => {
    const s = chiusa('2026-12-21', 'A', 4, { 'chin-up-fronte-amrap': [S(null, 12), S(null, 2)] }), d = dominioSu([s], catalogo);
    expect(aderenza(d, s)).toEqual({ ok: 2, tot: 2, pct: 100 });
    expect(esitoEs(d, ctxDi(d), s, 'chin-up-fronte-amrap')?.maxR).toBe(12);
  });
  it('le serie previste e non fatte abbassano la percentuale', () => {
    const s = chiusa('2026-12-22', 'B', 4, { 'stacchi-rumeni-bilanciere': [S(45, 7), S(50, 7), S(55, 7), S(60, 7), S(null, null, false)] });
    expect(aderenza(dominioSu([s], catalogo), s)).toEqual({ ok: 4, tot: 5, pct: 80 });
  });
});

describe('esercizi saltati', () => {
  it('spuntare una serie di un esercizio saltato lo rimette in lista, senza festa in anticipo', async () => {
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [aperta({ [CURL]: n(1, null, 1).map(() => S(null, null, false)) }, { saltati: { [CURL]: true, [SP]: true } })] });
    await spuntaSerie(b.s, CURL, 0);
    expect(corrente(b.s).sessione?.saltati).toEqual({ [SP]: true });
    expect(b.feste).toEqual([]);
  });
  it('superset col secondo saltato: niente «Subito Curl hammer», nemmeno nel tastierino', () => {
    const s = aperta({ [ALZ]: n(1, 6, 7) }, { saltati: { [CURL]: true } });
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [s] }), g = corrente(b.s).giorno, ex = g?.esercizi.find((e) => e.id === ALZ);
    if (!g || !ex) throw new Error('giorno');
    const out = esitoSpunta(b.dominio, b.s.contesto(), { giorno: g, ex, i: 0, sessione: s, kg: 6, reps: 7, inizioEraVuoto: false, geoConsenso: false,
      luogoNoto: true, focusAperto: true, origine: 'tocco', adesso: ms(ORA) });
    expect(JSON.stringify(out)).not.toContain('Curl');
    expect(out.some((x) => x.tipo === 'focusIdx')).toBe(false);
    expect(cellaDi(b.s, { exId: ALZ, i: 1, campo: 'kg' })?.partner).toBeNull();
  });
});

describe('side plank', () => {
  const s = chiusa('2026-12-22', 'B', 4, { [SP]: n(6, 0, 25) }), d = dominioSu([s], catalogo);
  it('3 per lato valgono 3 serie, non 6', () => {
    expect(volumeGruppi(d, 7, ms(ORA)).core.serie).toBe(3);
    const m = serieSettimanali(d, '2026-12-22', '7g', null);
    expect(JSON.stringify(m)).not.toMatch(/"serie":6\b/);
  });
  it('voce, barra e tastierino dicono il lato', () => {
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'B', sessioni: [aperta({ [SP]: n(1, 0, 25) })] }), c = corrente(b.s);
    if (!c.giorno) throw new Error('giorno');
    const p = prossimaSerie(b.dominio, c.ctx, c.giorno, c.sessione);
    expect(testoProssima(p as never)).toBe('Side plank statico · destro 1 · 25"');
    expect(fraseProssima(p)).toContain('lato destro 1');
    expect(cellaDi(b.s, { exId: SP, i: 3, campo: 'reps' })?.lato).toBe('destro 2');
  });
});

describe('testi', () => {
  it('chin up AMRAP nel prossimo allenamento: «max», non «0 kg»', () => {
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A' }), ex = corrente(b.s).giorno?.esercizi.find((e) => e.id === 'chin-up-fronte-amrap');
    if (!ex) throw new Error('chin up');
    expect(suggerimento(b.dominio, b.s.contesto(), ex).txt).toBe('max');
  });
  it('virgola decimale nei testi, migliaia e attributi intatti; niente «× ×»', () => {
    expect(virgole('<b style="width:3.5%">27.5 kg</b> 16.700 kg · 8.75+8.75×7 · v2.0.1 · 9.1t')).toBe('<b style="width:3.5%">27,5 kg</b> 16.700 kg · 8,75+8,75×7 · v2.0.1 · 9,1t');
    expect(virgole('2× ×max · 3× ×12 · 3 × 25')).toBe('2× max · 3× 12 · 3 × 25');
  });
});
