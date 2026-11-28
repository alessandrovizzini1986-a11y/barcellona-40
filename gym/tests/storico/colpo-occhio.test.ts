// Colpo d'occhio (contratto §3.12; INV-152, INV-155, INV-157…159, INV-162): percentuale «A TARGET», righe «Da
// sapere», seduta mostrata, tessere, griglia delle sedute, progressi della scheda. La parità completa con la 1.0 è in
// oro.dom.test.ts; qui i casi limite con i numeri.
import { describe, expect, it } from 'vitest';
import type { EsitoEs } from '../../src/types.ts';
import { ESITO, colpoDOcchio, pctATarget, righeDaSapere } from '../../src/ui/storico/colpo-occhio.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu } from './aiuti.ts';

const es = (o: Partial<EsitoEs>): EsitoEs => ({
  id: 'x', fatte: 3, tot: 3, cls: 'ok', up: 0, down: 0, txt: '3× 10×8', maxR: null, maxPrima: null, pr: false, rir: null, ...o,
});

describe('INV-155: percentuale «A TARGET» = ok / max(aderenza.tot, Σ esiti.tot)', () => {
  it('una serie saltata pesa come una sotto target', () => {
    // 6 serie fatte, 5 a target; la scheda ne prevedeva 8 (2 saltate): 5/8, non 5/6
    expect(pctATarget({ ok: 5, tot: 6, pct: 83 }, [es({ tot: 4 }), es({ tot: 4 })])).toBe(63);
  });
  it('se l\'aderenza conta più serie (RT o serie oltre il target) vince lei', () => {
    expect(pctATarget({ ok: 3, tot: 5, pct: 60 }, [es({ tot: 4 })])).toBe(60);
  });
  it('arrotondata all\'intero; null se non calcolabile (l\'anello mostra «—%»)', () => {
    expect(pctATarget({ ok: 2, tot: 3, pct: 67 }, [])).toBe(67);
    expect(pctATarget({ ok: 0, tot: 0, pct: null }, [])).toBeNull();
    expect(pctATarget({ ok: 0, tot: 0, pct: null }, [es({ tot: 0 })])).toBeNull();
  });
});

describe('INV-158: «Da sapere»', () => {
  it('nell\'ordine incompleti/saltati, sotto target, tutte sopra, record, cedimento; al più 4; nomi con escape', () => {
    const righe = righeDaSapere([
      { nome: 'Rec <b>', es: es({ cls: 'ok', pr: true, rir: 0 }) },
      { nome: 'Sopra', es: es({ cls: 'up', up: 2, tot: 3 }) },
      { nome: 'Sotto', es: es({ cls: 'down', down: 1, txt: '3× 8×8' }) },
      { nome: 'Saltato', es: es({ cls: 'skip', fatte: 0 }) },
      { nome: 'Parziale', es: es({ cls: 'part', fatte: 1, tot: 3 }) },
    ]);
    expect(righe).toEqual([
      ['warn', '<b>Saltato</b>: non fatto'],
      ['warn', '<b>Parziale</b>: 1 serie su 3'],
      ['down', '<b>Sotto</b>: sotto target (3× 8×8)'],
      ['up', '<b>Sopra</b>: tutte sopra target → pronto a salire'],
    ]);
    expect(righeDaSapere([{ nome: 'Rec <b>', es: es({ pr: true, rir: 0 }) }])).toEqual([
      ['pr', '<b>Rec &lt;b&gt;</b>: nuovo record di carico 🏆'], ['warn', '<b>Rec &lt;b&gt;</b>: a cedimento (RIR 0)'],
    ]);
  });
  it('«pronto a salire» solo senza serie sotto e con up ≥ max(1, tot − 1)', () => {
    expect(righeDaSapere([{ nome: 'A', es: es({ cls: 'up', up: 1, tot: 3 }) }])).toEqual([]);
    expect(righeDaSapere([{ nome: 'A', es: es({ cls: 'up', up: 3, down: 1, tot: 3 }) }])).toEqual([]);
    expect(righeDaSapere([{ nome: 'A', es: es({ cls: 'up', up: 1, tot: 1 }) }])).toHaveLength(1);
    expect(righeDaSapere([{ nome: 'A', es: es({ cls: 'up', up: 0, maxR: 10, maxPrima: 8, tot: 4 }) }])).toEqual([]);
  });
  it('le icone degli esiti (INV-157)', () => {
    expect(ESITO).toEqual({ ok: ['✓', 'a target'], up: ['▲', 'sopra target'], down: ['▼', 'sotto target'], part: ['◐', 'incompleto'], skip: ['—', 'saltato'] });
  });
});

describe('colpoDOcchio', () => {
  const ORA = '2026-11-20T18:00:00';

  it('INV-152: nessuna seduta chiusa con serie → niente blocco', () => {
    const d = dominioSu([
      seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6, false)] } }),
      seduta({ data: '2026-11-12', settimana: 5, giorno: 'B', scheda: 2, chiusa: false, esercizi: { 'dip-assistiti': [S(-30, 6)] } }),
    ]);
    expect(colpoDOcchio(d, contestoA(d, ORA))).toBe('');
  });

  it('INV-152, 156, 157: l\'ultima chiusa con serie; testata, tessere nell\'ordine del giorno, poi gli extra', () => {
    const d = dominioSu([
      seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'curl-ez': [S(10, 10)], 'hack-squat': [S(22.5, 6)] } }),
      seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'stacchi-rumeni': [S(20, 6, false)] } }),
    ]);
    const h = colpoDOcchio(d, contestoA(d, ORA));
    expect(h).toContain('Ultima seduta · 17/11/26');
    expect(h).toContain('<div class="gday">Giorno A <span>· settimana 6</span></div>');
    expect(h).toContain('<span>⏱ 60′</span><span>2 serie</span><span>235 kg</span>');
    expect(h.indexOf('<b>Hack squat</b>')).toBeLessThan(h.indexOf('<b>Curl con asta EZ</b>'));
    expect(h).toContain('class="gt skip"');                       // esercizi del giorno non fatti: «— saltato»
    expect(h).toMatch(/<b data-testid="glance-pct">\d+%<\/b><i>A TARGET<\/i>/);
  });

  it('INV-159: griglia con la colonna di oggi, celle passate vuote tratteggiate, contorno PT, data nel tooltip', () => {
    const d = dominioSu([
      { ...seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] } }), pt: true },
      seduta({ data: '2026-10-27', settimana: 3, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 1)] } }),
    ]);
    const h = colpoDOcchio(d, contestoA(d, '2026-10-28T18:00:00'));
    expect(h).toContain('<span class="wh now">S3</span>');
    expect(h).toContain('<i class="on  pt" title="13/10/26"></i>');
    expect(h).toContain('<i class="on low" title="27/10/26"></i>');
    // giorno A: S1 fatta, S2 passata e vuota (miss), S3 di oggi vuota ma non ancora saltata
    expect(h).toContain('<span class="gh">A</span><i class="on  pt" title="13/10/26"></i><i class="miss"></i><i class=""></i>');
  });

  it('INV-162: progressi della scheda con 1RM, assistenza e ripetizioni', () => {
    const d = dominioSu([
      seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)], 'chin-up': [S(null, 4)] } }),
      seduta({ data: '2026-10-15', settimana: 1, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
      seduta({ data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(12.5, 6)], 'chin-up': [S(null, 6)] } }),
      seduta({ data: '2026-10-22', settimana: 2, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-30, 6)] } }),
    ]);
    const h = colpoDOcchio(d, contestoA(d, '2026-10-23T18:00:00'));
    expect(h).toContain('1RM stimato · 12/lato kg → 15/lato kg</span>');
    expect(h).toContain('<em class="su">+25%</em>');
    expect(h).toContain('assistenza (meno è meglio) · -35 kg → -30 kg</span>');
    expect(h).toContain('<em class="su">+5 kg</em>');
    expect(h).toContain('ripetizioni · 4 rip → 6 rip</span>');
    expect(h).toContain('<em class="su">+50%</em>');
  });
});
