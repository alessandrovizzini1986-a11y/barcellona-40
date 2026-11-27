// Componenti SVG invariati (bp-3 §5): ringSVG (INV-069), posaSVG/figuraSVG (INV-025), sparkSVG, disegnaGrafico e radar
// (INV-162, 172, 173) contro le stringhe prodotte dalla 1.0 congelata (oro di scripts/oracolo/oro-colori.mjs).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIG } from '../../src/catalogo/catalogo.ts';
import type { IdGruppo } from '../../src/types.ts';
import { ringSVG } from '../../src/ui/componenti/anello.ts';
import { figuraSVG, posaSVG } from '../../src/ui/componenti/figure.ts';
import { disegnaGrafico, radarSVG, sparkSVG } from '../../src/ui/componenti/grafici.ts';

interface OroComponenti {
  commit: string;
  anelli: { pct: number; size: number; svg: string }[];
  figure: { id: string; svg: string }[];
  pose: { id: string; k: 0 | 1; svg: string }[];
  spark: { valori: number[]; svg: string }[];
  dati: {
    scenario: string;
    grafici: { exId: string; punti: { x: string; y: number }[]; html: string }[];
    radar: { valori: Record<IdGruppo, number>; attivi: IdGruppo[]; html: string } | null;
  }[];
}
const oro = JSON.parse(readFileSync(new URL('./oro/componenti.json', import.meta.url), 'utf8')) as OroComponenti;

describe('ringSVG (INV-069)', () => {
  it('stessa stringa della 1.0 per ogni dimensione e percentuale dell\'oro', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.anelli.length).toBeGreaterThan(30);
    for (const a of oro.anelli) expect(ringSVG(a.pct, a.size), `${a.pct}@${a.size}`).toBe(a.svg);
  });
  it('opzioni nuove: tratto a gradiente o di un colore, solo sul cerchio pieno', () => {
    const base = ringSVG(0.5, 104);
    expect(ringSVG(0.5, 104, {})).toBe(base);
    expect(ringSVG(0.5, 104, { gradiente: true })).toBe(base.replace(/"\/><\/svg>$/, '" style="stroke:url(#rg)"/></svg>'));
    expect(ringSVG(0.5, 38, { colore: 'var(--ok)', gradiente: true })).toContain('class="fg"');
    expect(ringSVG(0.5, 38, { colore: 'var(--ok)', gradiente: true })).toMatch(/style="stroke:var\(--ok\)"\/><\/svg>$/);
    expect(ringSVG(0.5, 38, { colore: '"><script>' })).not.toContain('<script>');
  });
});

describe('pittogrammi (INV-025)', () => {
  it('figuraSVG: stessa stringa della 1.0 per i 16 esercizi con FIG, \'\' senza', () => {
    const conFig = oro.figure.filter((f) => f.svg);
    expect(conFig.length).toBe(16);
    for (const f of oro.figure) expect(figuraSVG(f.id, FIG), f.id).toBe(f.svg);
    expect(figuraSVG('__proto__', FIG)).toBe('');
    expect(figuraSVG('toString', FIG)).toBe('');
  });
  it('posaSVG con dx = 0: stessa stringa della 1.0 per le 32 pose', () => {
    expect(oro.pose.length).toBe(32);
    for (const p of oro.pose) expect(posaSVG(FIG[p.id]![p.k], 0), p.id + '/' + String(p.k)).toBe(p.svg);
  });
  it('posaSVG con dx sposta solo le x', () => {
    const p = FIG['hack-squat']![0];
    const a = posaSVG(p, 0), b = posaSVG(p, 124);
    expect(b).not.toBe(a);
    expect(b.replace(/(?:x\d?|cx)="[^"]*"/g, '').replace(/points="[^"]*"/g, ''))
      .toBe(a.replace(/(?:x\d?|cx)="[^"]*"/g, '').replace(/points="[^"]*"/g, ''));
    const cx = (s: string): number => Number(/<circle cx="([^"]+)" cy="[^"]+" r="6.5"/.exec(s)?.[1]);
    expect(cx(b) - cx(a)).toBe(124);
  });
  it('parti evidenziate in var(--acc), il resto in var(--ink) (alias di --testo su .fig in componenti.css)', () => {
    const css = readFileSync(new URL('../../src/ui/stile/componenti.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.fig\{--ink:var\(--testo\)/);
    expect(posaSVG({ h: [1, 2], sh: [3, 4], hip: [5, 6], arm: [[7, 8], [9, 10]], leg: [[1, 1], [2, 2], [3, 3]], hi: ['torso'] }, 0))
      .toBe('<polyline points="3,4 5,6" stroke="var(--acc)"/><polyline points="5,6 1,1 2,2 3,3" stroke="var(--ink)"/>' +
        '<polyline points="3,4 7,8 9,10" stroke="var(--ink)"/><circle cx="1" cy="2" r="6.5" fill="var(--acc)" stroke="none"/>');
  });
});

describe('sparkSVG', () => {
  it('stessa stringa della 1.0', () => {
    for (const s of oro.spark) expect(sparkSVG(s.valori), s.valori.join(',')).toBe(s.svg);
  });
  it('senza valori: stringa vuota (la 1.0 avrebbe lanciato)', () => { expect(sparkSVG([])).toBe(''); });
});

describe('disegnaGrafico (INV-173) e radar dei gruppi (INV-172)', () => {
  it('stesso HTML della 1.0 per ogni esercizio di ogni scenario, compresi i casi con 0 e 1 punto', () => {
    let n = 0, vuoti = 0, uno = 0;
    for (const d of oro.dati) {
      for (const g of d.grafici) {
        expect(disegnaGrafico(g.punti, { unita: 'kg' }), d.scenario + ' ' + g.exId).toBe(g.html);
        n++;
        if (g.punti.length === 0) vuoti++;
        if (g.punti.length === 1) uno++;
      }
    }
    expect(n).toBeGreaterThan(50);
    expect(vuoti).toBeGreaterThan(0);
    expect(uno).toBeGreaterThan(0);
  });
  it('idGradiente sostituisce #ag sull\'area; l\'unità non cambia il disegno', () => {
    const punti = [{ x: '2026-11-03', y: 15 }, { x: '2026-11-10', y: 17.5 }];
    const base = disegnaGrafico(punti, { unita: 'kg' });
    expect(disegnaGrafico(punti, { unita: 'rip' })).toBe(base);
    expect(disegnaGrafico(punti, { unita: 'kg', idGradiente: 'ag-rep' }))
      .toBe(base.replace('<path class="ar" d=', '<path class="ar" style="fill:url(#ag-rep)" d='));
    expect(base).toContain('>03/11/26</text>');
  });
  it('radarSVG: stesso HTML della 1.0 (svg nel radarwrap e frase sul gruppo meno allenato)', () => {
    const radar = oro.dati.map((d) => d.radar).filter((r) => r !== null);
    expect(radar.length).toBe(oro.dati.length);
    for (const r of radar) expect(radarSVG(r.valori, r.attivi)).toBe(r.html);
  });
  it('radarSVG: niente frase se nessun gruppo attivo sta sotto la metà del massimo', () => {
    const v: Record<IdGruppo, number> = { gambe: 100, dorso: 90, petto: 80, spalle: 70, braccia: 60, core: 0 };
    expect(radarSVG(v, ['gambe', 'dorso', 'petto', 'spalle', 'braccia'])).not.toContain('<p class="muted"');
    expect(radarSVG(v, ['gambe', 'core'])).toContain('Il gruppo meno allenato è <b style="color:var(--c6)">Core</b>');
    const zero: Record<IdGruppo, number> = { gambe: 0, dorso: 0, petto: 0, spalle: 0, braccia: 0, core: 0 };
    expect(radarSVG(zero, [])).not.toContain('NaN');
  });
});
