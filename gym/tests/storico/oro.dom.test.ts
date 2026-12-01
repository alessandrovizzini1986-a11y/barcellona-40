// Differenziale contro la 1.0 congelata (contratto §7.3; INV-152…173): oro scritto da scripts/oracolo/oro-storico.mjs
// sulle stesse fixture sintetiche, confronto dell'HTML normalizzato (spazi compressi, attributi in ordine).
// L'oro su disco resta quello della 1.0. Una sola riscrittura dichiarata, D-54 (CONTRATTO §8): nella scheda compilata
// la cella «Scheda» della serie oltre il target, che nella 1.0 è «undefined rip» (o «undefined"» a tempo), diventa «—»
// prima del confronto. La sola aggiunta al colpo d'occhio è data-testid="glance-pct" (§5.4), tolto prima del confronto.
// In più, sui casi dell'oro, nessun HTML della scheda compilata e della vista Storico contiene «undefined», «null rip»
// o «NaN».
import { describe, expect, it, vi } from 'vitest';
import type { Servizi } from '../../src/types.ts';
import { disegnaGrafico } from '../../src/ui/componenti/grafici.ts';
import { colpoDOcchio } from '../../src/ui/storico/colpo-occhio.ts';
import { volumeGruppiHtml } from '../../src/ui/storico/gruppi.ts';
import { sommariStorico } from '../../src/ui/storico/modello.ts';
import { opzioniGrafico, puntiProgressione, sceltaGrafico, suggerimentoGrafico } from '../../src/ui/storico/progressione.ts';
import { schedaCompilata } from '../../src/ui/storico/scheda-compilata.ts';
import { riepilogoTop, sommarioHtml, VUOTO_SEDUTE } from '../../src/ui/storico/sedute.ts';
import { creaVistaStorico } from '../../src/ui/storico/vista.ts';
import { tuttiEs } from '../../src/dominio/esercizi.ts';
import { contestoA, dominioSu, leggiOroCompilate, leggiOroVista, ms, normalizza, serviziFinti } from './aiuti.ts';

const oroC = leggiOroCompilate();
const oroV = leggiOroVista();

/** I <summary> di #sessList della 1.0, in ordine, con l'id dal bottone «Elimina sessione». */
function sommariV1(lista: string): { id: string; html: string }[] {
  const t = document.createElement('template');
  t.innerHTML = lista;
  return Array.from(t.content.querySelectorAll('details')).map((d) => ({
    id: d.querySelector('[data-del]')?.getAttribute('data-del') ?? '', html: d.querySelector('summary')?.innerHTML ?? '',
  }));
}

/** D-54 (CONTRATTO §8): la serie oltre il numero di serie del target mostra «—» nella colonna «Scheda», dove la 1.0
 *  scriveva «undefined rip» o «undefined"». Si riscrivono solo queste due celle esatte, nient'altro dell'oro. */
const conD54 = (html: string): string => html
  .replaceAll('<span class="t">undefined rip</span>', '<span class="t">—</span>')
  .replaceAll('<span class="t">undefined&quot;</span>', '<span class="t">—</span>');

/** Quello che un HTML mostrato non deve mai contenere: un campo mancante o un conto sbagliato finito nel testo. */
const SPORCO = /undefined|null rip|NaN/;

/** Timer veri: aspetta che cond sia vera (corpi a blocchi in idle, grafico nel frame dopo), al massimo 200 giri. */
async function aspetta(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => { setTimeout(r, 16); });
}

describe('oro della 1.0 (commit 8bb76de)', () => {
  it('è l\'oro della 1.0 congelata, con casi di ogni tipo', () => {
    expect(oroC.commit).toBe('8bb76de');
    expect(oroV.commit).toBe('8bb76de');
    expect(oroC.casi.map((c) => c.nome)).toEqual(oroV.casi.map((c) => c.nome));
    const tutte = oroC.casi.flatMap((c) => c.compilate.map((x) => x.html)).join('');
    for (const pezzo of ['RECORD', '<span class="ptbadge">PT</span>', 'RIR 3+', '⚡ sotto 8', 'non fatto', 'saltata', 'rip ?',
      'MAX ', 'assist.', 'kg/lato', '⇄ superset', 'Nota di Ale', '📍 ', 'con il trainer', 'Riscaldamento ✓', '1/2', '&quot;']) {
      expect(tutte, pezzo).toContain(pezzo);
    }
    // D-54: la serie oltre il target è esercitata in tutte e due le forme della 1.0, a carico e a tempo
    expect(tutte).toContain('<span class="t">undefined rip</span>');
    expect(tutte).toContain('<span class="t">undefined&quot;</span>');
    const viste = oroV.casi.map((c) => c.glance).join('');
    for (const pezzo of ['Da sapere', 'Da valutare · stallo e fatica', 'Nessun segnale di stallo o fatica', 'Progressi della scheda',
      'pronto a salire', 'nuovo record di carico', 'a cedimento (RIR 0)', 'class="miss"', ' pt"', '💬 ']) {
      expect(viste, pezzo).toContain(pezzo);
    }
    expect(oroV.casi.some((c) => c.glance === '')).toBe(true);
    expect(oroV.casi.some((c) => c.gruppi.includes('Ancora nessun volume'))).toBe(true);
    expect(oroV.casi.some((c) => c.gruppi.includes('Il gruppo meno allenato'))).toBe(true);
    expect(oroV.casi.some((c) => c.grafici.some((g) => g.hint.startsWith('Ripetizioni migliori')))).toBe(true);
  });
});

describe.each(oroC.casi.map((c) => [c.nome, c] as const))('scheda compilata · caso %s (INV-169, INV-170)', (_nome, caso) => {
  const d = dominioSu(caso.sessioni);
  const s = { dominio: d, cat: d.cat, contesto: () => contestoA(d, caso.ora) } as unknown as Servizi;

  it('ogni seduta chiusa: stesso HTML della 1.0, con la sola riscrittura di D-54', () => {
    const chiuse = d.sessioni().filter((x) => x.chiusa);
    expect(chiuse.map((x) => x.id)).toEqual(caso.compilate.map((x) => x.id));
    for (const [i, x] of chiuse.entries()) {
      expect(normalizza(schedaCompilata(s, x)), x.id).toBe(normalizza(conD54(caso.compilate[i]?.html ?? '')));
    }
  });

  it('D-54: nessuna seduta, chiusa o aperta, mostra «undefined», «null rip» o «NaN»', () => {
    for (const x of d.sessioni()) expect(schedaCompilata(s, x), x.id).not.toMatch(SPORCO);
  });
});

describe.each(oroV.casi.map((c) => [c.nome, c] as const))('vista Storico disegnata · caso %s (D-54)', (_nome, caso) => {
  const v1 = sommariV1(caso.lista).length;
  /** La vista nel DOM sulle sedute del caso; le sedute aperte arrivano a «Da sistemare», le chiuse all'elenco. */
  function disegnata(modo: 'proprietario' | 'trainer', espandi: boolean): HTMLElement {
    document.body.innerHTML = '<main class="view" id="view-history"></main><div id="sheetHost"></div>';
    const host = document.querySelector<HTMLElement>('#view-history')!;
    const f = serviziFinti({ sessioni: caso.sessioni, ora: caso.ora, modo });
    if (espandi) for (const x of caso.sessioni) f.s.ui.sedutaEspansa.add(x.id);
    creaVistaStorico(f.s, host, { sezioneDati: vi.fn(), bannerTrainer: vi.fn() }).disegna();
    return host;
  }
  const corpi = (host: HTMLElement): number[] =>
    Array.from(host.querySelectorAll('#sessList details.sess'), (el) => el.querySelectorAll('.scmeta').length);
  const graficoFatto = (host: HTMLElement): boolean => host.querySelector('#chartBox')?.innerHTML !== '';

  it('proprietario con tutte le sedute espanse: nessun «undefined», «null rip» o «NaN»', async () => {
    const host = disegnata('proprietario', true);
    await aspetta(() => graficoFatto(host));
    expect(graficoFatto(host)).toBe(true);
    expect(corpi(host)).toEqual(Array.from({ length: v1 }, () => 1));
    expect(host.innerHTML).not.toMatch(SPORCO);
  });

  // dal 01/12 anche in vista trainer le tendine partono chiuse (riepilogo e pagine): qui le apre il tocco del trainer
  it('trainer con tutte le sedute aperte: nessun «undefined», «null rip» o «NaN»', async () => {
    const host = disegnata('trainer', true);
    await aspetta(() => graficoFatto(host));
    expect(graficoFatto(host)).toBe(true);
    expect(corpi(host)).toEqual(Array.from({ length: v1 }, () => 1));
    expect(host.innerHTML).not.toMatch(SPORCO);
  });
});

describe.each(oroV.casi.map((c) => [c.nome, c] as const))('vista Storico · caso %s', (_nome, caso) => {
  const d = dominioSu(caso.sessioni);
  const ctx = contestoA(d, caso.ora);
  const adesso = ms(caso.ora);

  it('colpo d\'occhio (INV-152, 155…162): stesso HTML, più il solo data-testid', () => {
    const h = colpoDOcchio(d, ctx);
    if (caso.glance === '') expect(h).toBe('');
    else expect(h).toContain('data-testid="glance-pct"');
    expect(normalizza(h, ['data-testid'])).toBe(normalizza(caso.glance));
  });

  it('#histTop: tre tessere e volume per sessione (INV-163, INV-165)', () => {
    expect(normalizza(riepilogoTop(d, adesso))).toBe(normalizza(caso.histTop));
  });

  it('gruppi muscolari: barre e radar (INV-171, INV-172)', () => {
    expect(normalizza(volumeGruppiHtml(d, ctx, adesso))).toBe(normalizza(caso.gruppi));
  });

  it('elenco sedute: stessi <summary> nello stesso ordine, o il testo vuoto (INV-166)', () => {
    const sommari = sommariStorico({ dominio: d, contesto: () => ctx });
    const v1 = sommariV1(caso.lista);
    if (!v1.length) {
      expect(sommari).toEqual([]);
      expect(normalizza(caso.lista)).toBe(normalizza(VUOTO_SEDUTE));
      return;
    }
    expect(sommari.map((x) => x.id)).toEqual(v1.map((x) => x.id));
    for (const [i, m] of sommari.entries()) expect(normalizza(sommarioHtml(m)), m.id).toBe(normalizza(v1[i]?.html ?? ''));
  });

  it('grafico «Progressione»: menu, scelta iniziale, disegno e didascalia per ogni esercizio (INV-173)', () => {
    const es = tuttiEs(d, ctx);
    const t = document.createElement('select');
    t.innerHTML = opzioniGrafico(es);
    expect(Array.from(t.options).map((o) => ({ valore: o.value, testo: o.textContent }))).toEqual(caso.opzioni);
    expect(sceltaGrafico(es, null)).toBe(caso.scelta);
    for (const g of caso.grafici) {
      const p = puntiProgressione(d, g.id);
      expect(normalizza(disegnaGrafico(p.punti, { unita: p.corpo ? 'rip' : 'kg' })), g.id).toBe(normalizza(g.box));
      expect(suggerimentoGrafico(p), g.id).toBe(g.hint);
    }
  });
});
