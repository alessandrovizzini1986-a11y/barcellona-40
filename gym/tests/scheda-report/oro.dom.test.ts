// Differenziale contro la 1.0 congelata (contratto §7.3; INV-146…149, 151, 174…184): oro scritto da
// scripts/oracolo/oro-report.mjs sulle stesse fixture sintetiche, confronto dell'HTML normalizzato. Le due deviazioni
// volute (D-25) si confrontano a parte: INV-182 (note del periodo) e INV-178 (grassetto MAX per seduta).
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { disegnaGrafico } from '../../src/ui/componenti/grafici.ts';
import { bloccoSettimane, modelloReport, modelloReportGiorno, opzioniPeriodo, valoreScelto } from '../../src/ui/report/modello.ts';
import { corpoArchivio, listaScheda, testataScheda, testoResocontoInfo } from '../../src/ui/scheda/modello.ts';
import { resocontoDi } from '../../src/ui/scheda/vista.ts';
import { stato } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, leggiOro, ms, normalizza } from './aiuti.ts';

const oro = leggiOro();
const SEGNAPOSTO = (s: Sessione): string => '<i data-sc="' + s.id + '"></i>';
const NOTE = /<div class="card rex"><h2 class="sec">Note delle sedute<\/h2><table>.*?<\/table><\/div>/;
const senzaGrassetto = (h: string): string => h.replace(/<b>([^<]*)<\/b>/g, '$1');

/** true se, nel periodo, l'indice fra le serie fatte della settimana (1.0) e quello nella seduta (2.0) coincidono:
 *  una sola seduta per scheda|settimana|giorno con l'esercizio fatto, e nessuna serie saltata prima di una fatta. */
function grassettoCoincide(sessioni: readonly Sessione[], giorni: number, adesso: number): boolean {
  const lim = giorni ? adesso - giorni * 864e5 : 0;
  const visti = new Set<string>();
  for (const s of sessioni) {
    if (!s.chiusa || (lim && new Date(s.data + 'T12:00').getTime() < lim)) continue;
    for (const [id, arr] of Object.entries(s.esercizi)) {
      if (!arr.some((x) => x.fatta)) continue;
      const k = String(s.scheda) + '|' + String(s.settimana) + '|' + s.giorno + '|' + id;
      if (visti.has(k)) return false;
      visti.add(k);
      if (arr.some((x, i) => !x.fatta && arr.slice(i + 1).some((y) => y.fatta))) return false;
    }
  }
  return true;
}

/** Le righe [data, giorno, nota] della card «Note delle sedute» (vuoto se manca). */
function righeNote(html: string): string[][] {
  const t = document.createElement('template');
  t.innerHTML = html;
  const card = Array.from(t.content.querySelectorAll('.card')).find((c) => c.querySelector('h2')?.textContent === 'Note delle sedute');
  if (!card) return [];
  return Array.from(card.querySelectorAll('tr')).slice(1).map((r) => Array.from(r.querySelectorAll('td')).map((c) => c.textContent ?? ''));
}
const isoDa = (gma: string): string => { const [g, m, a] = gma.split('/'); return '20' + String(a) + '-' + String(m) + '-' + String(g); };

describe('oro della 1.0 (commit 8bb76de)', () => {
  it('è l\'oro della 1.0 congelata, con casi di ogni tipo', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi.length).toBeGreaterThanOrEqual(8);
    expect(oro.casi.some((c) => c.giornate.length > 0)).toBe(true);
    expect(oro.casi.some((c) => c.periodi.some((p) => p.corpo.includes('Note delle sedute')))).toBe(true);
    expect(oro.casi.some((c) => c.periodi.some((p) => p.corpo.includes('Resoconto di Alessandro')))).toBe(true);
    expect(oro.casi.some((c) => c.periodi.some((p) => p.corpo.includes('Nessuna sessione nel periodo scelto.')))).toBe(true);
  });

  it('le due deviazioni D-25 sono davvero esercitate (e il resto si confronta per intero)', () => {
    const fuori = oro.casi.some((c) => c.periodi.some((p) => {
      const giorni = Number(p.periodo), lim = ms(c.ora) - giorni * 864e5;
      return giorni > 0 && righeNote(p.corpo).some((r) => new Date(isoDa(r[0] ?? '') + 'T12:00').getTime() < lim);
    }));
    expect(fuori).toBe(true);                                        // la 1.0 mostrava note fuori dal periodo
    const esiti = oro.casi.flatMap((c) => c.periodi.filter((p) => p.corpo.includes('<b>'))
      .map((p) => grassettoCoincide(c.sessioni, Number(p.periodo), ms(c.ora))));
    expect(esiti).toContain(true);                                   // grassetto confrontato alla lettera
    expect(esiti).toContain(false);                                  // e casi dove la 1.0 sbagliava
  });
});

describe.each(oro.casi.map((c) => [c.nome, c] as const))('caso %s', (_nome, caso) => {
  const d = dominioSu(caso.sessioni);
  const ctx = contestoA(d, caso.ora);
  const adesso = ms(caso.ora);

  it('stessa scheda e settimana del boot della 1.0', () => {
    expect([ctx.scheda.id, ctx.settimana]).toEqual([caso.scheda.scheda, caso.scheda.settimana]);
  });

  it('selettore dei periodi e dei singoli allenamenti (INV-174)', () => {
    const gruppi = opzioniPeriodo(d);
    expect(gruppi).toEqual(caso.selettore);
    expect(valoreScelto(gruppi, '')).toBe(caso.predefinito);
  });

  it.each(caso.periodi.map((p) => [p.periodo, p] as const))('report di periodo %s (INV-175…183)', (_p, p) => {
    const giorni = Number(p.periodo);
    const m = modelloReport(d, ctx, giorni, adesso, caso.resoconti);
    expect(m.printScheda).toBe(p.printScheda);
    expect(m.printPeriod).toBe(p.printPeriod);
    expect(Object.fromEntries(m.grafici.map((g) => [g.id, disegnaGrafico(g.punti, { unita: g.unita })]))).toEqual(p.grafici);

    let mio = normalizza(m.corpo), suo = normalizza(p.corpo);
    // INV-182 [Q] (D-25): nella 2.0 le note seguono il periodo; la 1.0 le mostrava tutte
    const lim = giorni ? adesso - giorni * 864e5 : 0;
    const attese = righeNote(p.corpo).filter((r) => !lim || new Date(isoDa(r[0] ?? '') + 'T12:00').getTime() >= lim);
    expect(righeNote(m.corpo)).toEqual(attese);
    mio = mio.replace(NOTE, '');
    suo = suo.replace(NOTE, '');
    // INV-178 [Q] (D-25): il grassetto coincide solo se l'indice della 1.0 e quello per seduta coincidono
    if (!grassettoCoincide(caso.sessioni, giorni, adesso)) {
      mio = senzaGrassetto(mio);
      suo = senzaGrassetto(suo);
    }
    expect(mio).toBe(suo);
  });

  it.each(caso.periodi.filter((p) => p.corpo.startsWith('<div class="card rex">')).map((p) => [p.periodo, p] as const))(
    'bloccoSettimane, periodo %s: «Target vs eseguito» raggruppato in O(N) = il blocco della 1.0 (INV-177)', (_p, p) => {
      const giorni = Number(p.periodo);
      // nella 1.0 è il primo blocco del corpo: finisce dove comincia la card rex successiva
      const suo = p.corpo.slice(0, p.corpo.indexOf('<div class="card rex">', 1));
      expect(suo).toContain('Target vs eseguito');
      const mio = bloccoSettimane(d, giorni, adesso);
      const pari = grassettoCoincide(caso.sessioni, giorni, adesso);
      expect(pari ? normalizza(mio) : senzaGrassetto(normalizza(mio))).toBe(pari ? normalizza(suo) : senzaGrassetto(normalizza(suo)));
    });

  it.each(caso.giornate.map((g) => [g.data, g] as const))('report della giornata %s (INV-184)', (_data, g) => {
    const m = modelloReportGiorno(d, ctx, g.data, adesso, SEGNAPOSTO);
    expect(m.printPeriod).toBe(g.printPeriod);
    expect(normalizza(m.corpo)).toBe(normalizza(g.corpo));
  });

  it('tab Scheda: testata, giorni, archivio aperto, resoconto (INV-146…149, 151)', () => {
    expect(normalizza(testataScheda(ctx))).toBe(normalizza(caso.scheda.testata));
    const box = document.createElement('div');
    box.innerHTML = listaScheda(d, ctx);
    for (const el of Array.from(box.querySelectorAll<HTMLElement>('details.arch'))) {
      const k = d.cat.schedaPerId(Number(el.dataset['id']));
      if (!k) throw new Error('scheda archiviata sconosciuta');
      el.insertAdjacentHTML('beforeend', corpoArchivio(d, ctx, k));
    }
    // 2.0: data-a="come" data-ex al posto di data-fig (§5.4), data-a/data-id sulla tendina pigra
    const togli = ['data-a', 'data-ex', 'data-id', 'data-fig'];
    expect(normalizza(box.innerHTML, togli)).toBe(normalizza(caso.scheda.lista, togli));
    expect(testoResocontoInfo(ctx.scheda)).toBe(caso.scheda.info);
    expect(resocontoDi(stato([], { resoconti: caso.resoconti }), ctx.scheda.id)).toBe(caso.scheda.resoconto);
  });
});
