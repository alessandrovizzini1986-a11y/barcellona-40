// Modello del Report (contratto §3.13, bp-4 §6.2, D-25; INV-174…184): selettore, «Target vs eseguito» raggruppato in
// O(N) col grassetto MAX per seduta (INV-178), volume per gruppo, blocchi per esercizio, note del periodo (INV-182),
// resoconti, report di una giornata con la scheda compilata iniettata. Dati solo sintetici.
import { describe, expect, it, vi } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import {
  blocchiEsercizi, bloccoGruppi, bloccoNote, bloccoResoconti, bloccoSettimane, giorniAllenati, modelloReport,
  modelloReportGiorno, opzioniPeriodo, selettoreHtml, seriePerEsercizio, valoreScelto,
} from '../../src/ui/report/modello.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { catalogoConS3, contestoA, dominioSu, ms } from './aiuti.ts';

const ORA = '2026-11-20T18:00:00';
const ADESSO = ms(ORA);
const sedutaS2 = (data: string, settimana: number, giorno: string, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ data, settimana, giorno, scheda: 2, esercizi }), ...extra });

describe('selettore (INV-174)', () => {
  it('senza sedute: solo i quattro periodi', () => {
    const g = opzioniPeriodo(dominioSu([]));
    expect(g).toEqual([{ etichetta: 'Periodo', voci: [
      { valore: '28', testo: 'Ultime 4 settimane' }, { valore: '56', testo: 'Ultime 8 settimane' },
      { valore: '84', testo: 'Ultime 12 settimane' }, { valore: '0', testo: 'Tutto lo storico' }] }]);
  });

  it('singoli allenamenti: solo giorni con sedute chiuse con serie, dal più recente, giorni uniti con «+»', () => {
    const d = dominioSu([
      sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(20, 6), S(20, 6)] }),
      sedutaS2('2026-11-17', 6, 'B', { 'dip-assistiti': [S(-30, 8)] }, { inizio: ms('2026-11-17T19:30:00') }),
      sedutaS2('2026-11-19', 6, 'B', { 'dip-assistiti': [S(-30, 8, false)] }),                     // senza serie
      sedutaS2('2026-11-20', 6, 'A', { 'hack-squat': [S(20, 6)] }, { chiusa: false }),             // aperta
      sedutaS2('2026-11-12', 5, 'A', { 'hack-squat': [S(17.5, 6)] }),
    ]);
    expect(giorniAllenati(d).map((g) => g.data)).toEqual(['2026-11-17', '2026-11-12']);
    expect(opzioniPeriodo(d)[1]).toEqual({ etichetta: 'Singolo allenamento', voci: [
      { valore: 'd:2026-11-17', testo: 'mar 17 nov · A+B · 3 serie' },
      { valore: 'd:2026-11-12', testo: 'gio 12 nov · A · 1 serie' }] });
  });

  it('la scelta resta se c\'è ancora, altrimenti 56', () => {
    const g = opzioniPeriodo(dominioSu([sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(20, 6)] })]));
    expect(valoreScelto(g, '84')).toBe('84');
    expect(valoreScelto(g, 'd:2026-11-17')).toBe('d:2026-11-17');
    expect(valoreScelto(g, 'd:2026-11-18')).toBe('56');
    expect(valoreScelto(g, '')).toBe('56');
  });

  it('selettoreHtml: optgroup e option con esc', () => {
    expect(selettoreHtml([{ etichetta: 'P<"', voci: [{ valore: 'd:x"y', testo: 'a<b' }] }]))
      .toBe('<optgroup label="P&lt;&quot;"><option value="d:x&quot;y">a&lt;b</option></optgroup>');
  });
});

describe('bloccoSettimane (INV-177, INV-178, bp-4 §6.2)', () => {
  it('raggruppa le sedute in un solo giro (O(N)) e chiede un target per riga', () => {
    const d = dominioSu([
      sedutaS2('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6)] }),
      sedutaS2('2026-10-20', 2, 'A', { 'hack-squat': [S(12.5, 6)] }),
      sedutaS2('2026-10-22', 2, 'B', { 'dip-assistiti': [S(-35, 6)] }),
    ]);
    const sessioni = vi.spyOn(d, 'sessioni');
    const piatti = vi.spyOn(d, 'appiattisci');
    const h = bloccoSettimane(d, 0, ADESSO);
    expect(sessioni).toHaveBeenCalledTimes(1);
    const righe = h.match(/<tr><td>/g)?.length ?? 0;
    expect(righe).toBe(8 * 2 + 8);                                    // giorno A: 8 esercizi × 2 settimane; B: 8 × 1
    expect(piatti).toHaveBeenCalledTimes(righe);                      // una lettura per riga, nessun giro in più
  });

  it('testi, colonne, ⇄ per i superset, «—» senza serie fatte; titolo della scheda solo con più schede', () => {
    const d = dominioSu([sedutaS2('2026-11-10', 5, 'A', { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 10)] })]);
    const h = bloccoSettimane(d, 0, ADESSO);
    expect(h).toMatch(/^<div class="card rex"><h2 class="sec">Target vs eseguito · settimana per settimana<\/h2><p class="muted" style="margin-bottom:8px">T = assegnato dal trainer · F = fatto davvero\. In grassetto le serie a ripetizioni massime\.<\/p><h3 style="font-size:15px;font-weight:900;margin:14px 0 4px">Giorno A<\/h3><table><tr><th>Esercizio<\/th><th>Sett\.<\/th><th>Target<\/th><th>Eseguito<\/th><\/tr>/);
    expect(h).toContain('<tr><td>Hack squat</td><td class="tnum">S5</td><td class="tnum">3× 10+10 kg×6 · 10+10 kg×max</td><td class="tnum">3× 20+20×6 · <b>20+20×10</b></td></tr>');
    expect(h).toContain('<tr><td>Australian pull up <span class="muted">⇄</span></td>');
    expect(h).toContain('<td class="tnum">—</td>');
    expect(h).not.toContain('<h3 style="font-size:16px');
    const due = dominioSu([sedutaS2('2026-11-10', 5, 'A', { 'hack-squat': [S(20, 6)] }),
      seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } })]);
    const h2 = bloccoSettimane(due, 0, ADESSO);
    expect(h2.indexOf('Scheda 2 <span class="muted" style="font-size:12px;font-weight:700">12/10/26–22/11/26</span></h3>'))
      .toBeLessThan(h2.indexOf('Scheda 1 <span'));                    // dalla più recente
  });

  it('INV-178: il grassetto MAX segue l\'indice della serie nella sua seduta (serie saltata, due sedute nella settimana)', () => {
    const saltata = dominioSu([sedutaS2('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6), S(null, null, false), S(10, 6), S(10, 8)] })]);
    // la 1.0 contava solo le serie fatte (indici 0, 1, 2) e non metteva in grassetto la MAX
    expect(bloccoSettimane(saltata, 0, ADESSO)).toContain('<td class="tnum">2× 10+10×6 · <b>10+10×8</b></td>');
    const due = dominioSu([
      sedutaS2('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6), S(10, 6)] }),
      sedutaS2('2026-10-14', 1, 'A', { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(12.5, 9)] }),
    ]);
    // la 1.0 avrebbe messo in grassetto la quarta serie fatta della settimana (10+10×6 della seconda seduta)
    expect(bloccoSettimane(due, 0, ADESSO)).toContain('<td class="tnum">5× 10+10×6 · <b>12.5+12.5×9</b></td>');
  });

  it('RT: l\'ultima seduta della settimana col dato, target «N RT»', () => {
    const d = dominioSu([
      { ...seduta({ data: '2026-09-03', settimana: 1, giorno: 'B', scheda: 1, esercizi: {} }), rt: { 'push-up-ginocchia': { reps: 30, sec: 400, start: null } } },
      { ...seduta({ data: '2026-09-05', settimana: 1, giorno: 'B', scheda: 1, esercizi: {} }), rt: { 'push-up-ginocchia': { reps: 33, sec: 365, start: null } } },
    ]);
    expect(bloccoSettimane(d, 0, ADESSO)).toContain('<tr><td>Push up con ginocchia a terra</td><td class="tnum">S1</td><td class="tnum">30 RT</td>' +
      '<td class="tnum">33 RT in 6&#39; 5&quot;</td></tr>');
  });

  it('periodo: solo le sedute chiuse con il mezzogiorno della data dentro gli ultimi N giorni', () => {
    const d = dominioSu([
      sedutaS2('2026-10-24', 2, 'B', { 'dip-assistiti': [S(-35, 6)] }),                      // 24/10 12:00 ≥ 23/10 18:00: dentro
      sedutaS2('2026-10-23', 2, 'B', { 'stacchi-rumeni': [S(16, 6)] }),                      // 23/10 12:00: fuori
      sedutaS2('2026-11-19', 6, 'A', { 'hack-squat': [S(20, 6)] }, { chiusa: false }),       // aperta: fuori
    ]);
    const h = bloccoSettimane(d, 28, ADESSO);
    expect(h).toContain('<td class="tnum">-35×6</td>');
    expect(h).not.toContain('16×6');
    expect(h).not.toContain('Giorno A');
  });
});

describe('volume per gruppo, blocchi per esercizio (INV-179, INV-180)', () => {
  const d = dominioSu([
    sedutaS2('2026-11-10', 5, 'A', { 'hack-squat': [S(20, 6), S(20, 10)], 'curl-ez': [S(10, 10)], 'chin-up': [S(null, 5), S(null, 6)] }),
    sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(22.5, 6)], 'chin-up': [S(null, 7)] }),
    seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { plank: [S(0, 35), S(0, 40)] } }),
  ]);
  const ctx = contestoA(d, ORA);

  it('bloccoGruppi: solo gruppi con volume, dal più grande, con la quota', () => {
    expect(bloccoGruppi(d, 0, ADESSO)).toBe('<div class="card rex"><h2 class="sec">Volume per gruppo muscolare</h2>' +
      '<table><tr><th>Gruppo</th><th>Volume</th><th>Serie</th><th>Quota</th></tr>' +
      '<tr><td>Gambe</td><td class="tnum">455 kg</td><td class="tnum">3</td><td class="tnum">82%</td></tr>' +
      '<tr><td>Braccia</td><td class="tnum">100 kg</td><td class="tnum">1</td><td class="tnum">18%</td></tr></table></div>');
    expect(bloccoGruppi(dominioSu([]), 0, ADESSO)).toBe('');
  });

  it('seriePerEsercizio: il carico migliore, o le ripetizioni per gli esercizi a corpo libero', () => {
    expect(seriePerEsercizio(d, { id: 'hack-squat', corpo: '' }, 0, ADESSO).map((p) => [p.data, p.best, p.vol]))
      .toEqual([['2026-11-10', 20, 320], ['2026-11-17', 22.5, 135]]);
    expect(seriePerEsercizio(d, { id: 'chin-up', corpo: 'Corpo libero' }, 0, ADESSO).map((p) => p.best)).toEqual([6, 7]);
    expect(seriePerEsercizio(d, { id: 'chin-up', corpo: '' }, 0, ADESSO)).toEqual([]);   // kg null: non conta come carico
  });

  it('blocchiEsercizi: KPI, riquadro del grafico (disegnato dopo), tabella; grafici in attesa per esercizio', () => {
    const { html, grafici } = blocchiEsercizi(d, ctx, 0, ADESSO);
    expect(html).toContain('<div class="card rex"><h2 class="sec">Hack squat</h2><div class="kpi"><span><b class="tnum">22.5+22.5 kg</b>miglior carico</span>' +
      '<span><b class="tnum">455 kg</b>volume totale</span><span><b class="tnum">2</b>sessioni</span></div>' +
      '<div id="rep-ch-hack-squat" class="chartwrap"></div>');
    expect(html).toContain('<tr><td class="tnum">10/11/26</td><td class="tnum">20+20×6 · 20+20×10</td><td class="tnum">20</td><td class="tnum">320</td></tr>');
    expect(html).toContain('<span><b class="tnum">7 rip</b>migliori ripetizioni</span>');
    expect(html).toContain('<td class="tnum">35&quot; · 40&quot;</td>');   // plank della Scheda 1 archiviata, con esc
    expect(grafici.map((g) => [g.id, g.unita, g.punti.length])).toEqual([
      ['hack-squat', 'kg', 2], ['chin-up', 'rip', 2], ['curl-ez', 'kg', 1], ['plank', 'kg', 1]]);
  });
});

describe('note e resoconti (INV-181, INV-182, INV-183)', () => {
  const d = dominioSu([
    sedutaS2('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6)] }, { note: 'vecchia <nota>' }),
    sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(20, 6)] }, { note: 'nota & recente' }),
    sedutaS2('2026-11-19', 6, 'B', { 'dip-assistiti': [S(-30, 8)] }, { note: 'aperta', chiusa: false }),
    sedutaS2('2026-11-18', 6, 'B', { 'dip-assistiti': [S(-30, 8)] }, { note: '' }),
  ]);

  it('D-25: le note seguono il periodo (la 1.0 le mostrava tutte); « · S{id}» con più schede', () => {
    expect(bloccoNote(d, 28, ADESSO)).toBe('<div class="card rex"><h2 class="sec">Note delle sedute</h2>' +
      '<table><tr><th>Data</th><th>Giorno</th><th>Nota</th></tr>' +
      '<tr><td class="tnum">17/11/26</td><td>A · S2</td><td>nota &amp; recente</td></tr></table></div>');
    expect(bloccoNote(d, 0, ADESSO)).toContain('<tr><td class="tnum">13/10/26</td><td>A · S2</td><td>vecchia &lt;nota&gt;</td></tr><tr><td class="tnum">17/11/26</td>');
    expect(bloccoNote(d, 0, ADESSO)).not.toContain('aperta');
    expect(bloccoNote(dominioSu([]), 0, ADESSO)).toBe('');
  });

  it('resoconti: dalla scheda più recente, solo quelli con testo, a capo conservati con pre-wrap', () => {
    const h = bloccoResoconti(dominioSu([], catalogoConS3()), { 1: 'uno', 2: '', 3: 'tre\n<due>' });
    expect(h).toBe('<div class="card rex"><h2 class="sec">Resoconto di Alessandro · Scheda 3 di prova</h2>' +
      '<p style="white-space:pre-wrap;font-size:13.5px;line-height:1.6">tre\n&lt;due&gt;</p></div>' +
      '<div class="card rex"><h2 class="sec">Resoconto di Alessandro · Scheda 1</h2>' +
      '<p style="white-space:pre-wrap;font-size:13.5px;line-height:1.6">uno</p></div>');
  });
});

describe('modelloReport (INV-175, INV-176)', () => {
  it('testata di stampa e ordine dei blocchi', () => {
    const d = dominioSu([sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(20, 6)] }, { note: 'n' })]);
    const m = modelloReport(d, contestoA(d, ORA), 28, ADESSO, { 2: 'r' });
    expect(m.printScheda).toBe('Scheda 2 · Primo approccio pull up · 12/10/26–22/11/26 · settimana 6/6');
    expect(m.printPeriod).toBe('Periodo: ultime 4 settimane · generato il 20/11/26 alle 18:00');
    const ordine = ['Target vs eseguito', 'Volume per gruppo muscolare', '<h2 class="sec">Hack squat', 'Note delle sedute', 'Resoconto di Alessandro']
      .map((t) => m.corpo.indexOf(t));
    expect(ordine.every((x, i) => x >= 0 && (i === 0 || x > (ordine[i - 1] ?? 0)))).toBe(true);
    expect(modelloReport(d, contestoA(d, ORA), 0, ADESSO, {}).printPeriod).toBe('Periodo: tutto lo storico · generato il 20/11/26 alle 18:00');
  });

  it('senza blocchi per esercizio nel periodo: solo «Nessuna sessione nel periodo scelto.»', () => {
    const d = dominioSu([sedutaS2('2026-10-13', 1, 'A', { 'hack-squat': [S(10, 6)] }, { note: 'n' })]);
    const m = modelloReport(d, contestoA(d, ORA), 28, ADESSO, { 2: 'resoconto' });
    expect(m.corpo).toBe('<div class="empty"><span class="big">🧾</span>Nessuna sessione nel periodo scelto.</div>');
    expect(m.grafici).toEqual([]);
  });
});

describe('modelloReportGiorno (INV-184)', () => {
  const sedute = [
    sedutaS2('2026-11-17', 6, 'A', { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] }, { luogoNome: 'Palestra <Prova>', pt: true }),
    { ...sedutaS2('2026-11-17', 6, 'X', { 'dip-assistiti': [S(-30, 8)] }), inizio: ms('2026-11-17T20:00:00'), fine: ms('2026-11-17T20:25:00') },
    sedutaS2('2026-11-17', 6, 'B', {}, { chiusa: false }),
  ];
  const d = dominioSu(sedute);
  const ctx = contestoA(d, ORA);

  it('riepilogo, righe meta per seduta e la scheda compilata iniettata per ogni seduta chiusa', () => {
    const compilata = vi.fn((s: Sessione) => '<i data-sc="' + s.id + '"></i>');
    const m = modelloReportGiorno(d, ctx, '2026-11-17', ADESSO, compilata);
    expect(m.printPeriod).toBe('Allenamento di martedì 17 novembre 2026 · generato il 20/11/26 alle 18:00');
    expect(m.printScheda).toBe('Scheda 2 · Primo approccio pull up · 12/10/26–22/11/26 · settimana 6/6');
    expect(m.corpo).toBe('<div class="card"><h2 class="sec">Martedì 17 novembre 2026</h2><div class="kpi">' +
      '<span><b class="tnum">5</b>serie</span><span><b class="tnum">540 kg</b>volume</span>' +
      '<span><b class="tnum">85′</b>durata</span><span><b class="tnum">100%</b>a target (5/5)</span>' +
      '<span><b class="tnum">2</b>esercizi</span></div>' +
      '<p class="muted" style="margin-top:10px">Giorno A · 18:00–19:00 · 📍 Palestra &lt;Prova&gt; · 🧑‍🏫 seguito dal personal trainer<br>' +
      'Giorno X · 20:00–20:25</p></div>' +
      '<div class="card rex"><h2 class="sec">Giorno A · scheda compilata</h2><i data-sc="2026-11-17-A"></i></div>' +
      '<div class="card rex"><h2 class="sec">Giorno X · scheda compilata</h2><i data-sc="2026-11-17-X"></i></div>');
    expect(compilata.mock.calls.map((c) => c[0].id)).toEqual(['2026-11-17-A', '2026-11-17-X']);
  });

  it('nessuna seduta chiusa in quella data: «Nessun allenamento in questa data.»', () => {
    const m = modelloReportGiorno(d, ctx, '2026-11-18', ADESSO, () => 'mai');
    expect(m.corpo).toBe('<div class="empty"><span class="big">🧾</span>Nessun allenamento in questa data.</div>');
    expect(m.printPeriod).toBe('Allenamento di mercoledì 18 novembre 2026 · generato il 20/11/26 alle 18:00');
  });
});
