// Riepilogo dello Storico (riepilogo.ts, richiesta del 01/12): card grandi con ultima seduta, scheda, muscoli, progressi,
// sedute e (solo proprietario) dati; ogni card apre la sua pagina. Dati sintetici sulla Scheda 2.
import { describe, expect, it } from 'vitest';
import { modelloRiepilogo, riepilogoHtml } from '../../src/ui/storico/riepilogo.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, ms } from './aiuti.ts';

const ORA = '2026-10-23T10:00';
const sedute = [
  seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)] } }),
  seduta({ data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'leg-curl-mono': [S(17.5, 12), S(20, 10), S(22.5, 8)] } }),
  seduta({ data: '2026-10-22', settimana: 2, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 8), S(-35, 8)] } }),
];

describe('modello del riepilogo', () => {
  it('ultima seduta, avanzamento della scheda, muscoli dei 7 giorni, volumi, record e sedute', () => {
    const d = dominioSu(sedute);
    const m = modelloRiepilogo(d, contestoA(d, ORA), { trainer: false, adesso: ms(ORA), daSistemare: 1, ultimoBackup: null });
    expect(m.ultima).toMatchObject({ data: '2026-10-22', giorno: 'B', settimana: 2, serie: 2 });
    expect(m.scheda).toEqual({ nome: 'Scheda 2', settimana: 2, settimane: 6, fatte: 3, previste: 12 });
    expect(m.muscoli.map((x) => x.id)).toEqual(['gambe', 'petto']);                 // 3 serie di leg curl, 2 di dip
    expect(m.volumi.map((x) => x.data)).toEqual(['2026-10-13', '2026-10-20', '2026-10-22']);
    expect(m.record).toBe(1);                                                       // 22,5 kg di leg curl il 20/10
    expect(m.sedute).toEqual({ totali: 3, settimana: 2, ultime: [{ data: '2026-10-22', giorno: 'B' }, { data: '2026-10-20', giorno: 'A' },
      { data: '2026-10-13', giorno: 'A' }] });
  });
  it('vista trainer: i 7 giorni finiscono all\'ultima seduta pubblicata', () => {
    const d = dominioSu(sedute);
    const m = modelloRiepilogo(d, contestoA(d, '2026-12-20T10:00'), { trainer: true, adesso: ms('2026-12-20T10:00'), daSistemare: 0, ultimoBackup: null });
    expect(m.sedute.settimana).toBe(2);
    expect(m.muscoli.length).toBeGreaterThan(0);
  });
  it('senza sedute: card vuote ma presenti', () => {
    const d = dominioSu([]);
    const h = riepilogoHtml(modelloRiepilogo(d, contestoA(d, ORA), { trainer: false, adesso: ms(ORA), daSistemare: 0, ultimoBackup: null }), false);
    expect(h).toContain('Ancora nessuna seduta');
    expect((h.match(/data-a="pag"/g) ?? []).length).toBe(6);
  });
});

describe('HTML del riepilogo', () => {
  it('sei card-bottone per il proprietario (cinque al trainer, senza dati), ognuna con la sua pagina; avviso «da sistemare»', () => {
    const d = dominioSu(sedute);
    const m = modelloRiepilogo(d, contestoA(d, ORA), { trainer: false, adesso: ms(ORA), daSistemare: 2, ultimoBackup: null });
    const h = riepilogoHtml(m, false);
    for (const p of ['seduta', 'scheda', 'muscoli', 'progressi', 'sedute', 'dati']) expect(h).toContain('data-p="' + p + '"');
    expect(h).toContain('⚠ 2 da sistemare');
    expect(h).toContain('Nessun backup ancora');
    const t = riepilogoHtml({ ...m, daSistemare: 0 }, true);
    expect(t).not.toContain('data-p="dati"');
    expect((t.match(/<button type="button" class="hcard"/g) ?? []).length).toBe(5);
  });
});
