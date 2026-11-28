// Spotlight Tour, tutorial.css (D-T7, D-T8; D-P14-2, D-P14-3; CRITICA B1, G3): la radice è lo scudo (prende i tocchi e
// non lascia trascinare la pagina), il velo è il token nuovo, bottoni da 44 px, vetro col prefisso prima, animazioni col
// nome e solo su opacity/transform, livello dal token; in orizzontale la card bassa coi bottoni a destra.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../../src/ui/stile/tutorial.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regola = (sel: string): string => new RegExp('(?:^|\\})\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(css)?.[1] ?? '';

describe('tutorial.css: lo Spotlight Tour', () => {
  it('la radice .tut è lo scudo: fissa a tutto schermo, livello --z-tut, touch-action:none, mai pointer-events:none', () => {
    const r = regola('.tut');
    expect(r).toMatch(/position:fixed;inset:0;z-index:var\(--z-tut\);touch-action:none/);
    expect(r).not.toMatch(/pointer-events/);
    expect(css).not.toMatch(/\.tut\{[^}]*pointer-events:none/);
  });

  it('velo dal token --velo-tour, anello ambra col bagliore; card coi bottoni da 44 px', () => {
    expect(regola('.tut-velo')).toMatch(/background:var\(--velo-tour\);pointer-events:none/);
    expect(regola('.tut-anello')).toMatch(/border:2px solid var\(--ambra\);border-radius:var\(--r2\);box-shadow:var\(--glow-ambra\)/);
    expect(regola('.tut-b')).toMatch(/min-height:var\(--tocco\)/);
    expect(regola('.tut-salta')).toMatch(/min-width:var\(--tocco\);min-height:var\(--tocco\)/);
    expect(regola('.tut-nav')).toMatch(/gap:8px/);
  });

  it('D-P14-2: -webkit-backdrop-filter prima di backdrop-filter; D-P14-3: ogni animation col nome di un keyframe', () => {
    expect(regola('.tut-card')).toMatch(/-webkit-backdrop-filter:blur\(20px\) saturate\(160%\);backdrop-filter:blur\(20px\) saturate\(160%\)/);
    const nomi = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]);
    const usi = [...css.matchAll(/animation:([^;}]*)/g)].map((m) => m[1] ?? '');
    expect(usi.length).toBeGreaterThanOrEqual(3);
    for (const u of usi) expect(nomi.some((n) => n !== undefined && u.split(/\s+/).includes(n)), u).toBe(true);
  });

  it('si animano solo opacity e transform', () => {
    for (const m of css.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^}]*\})*)\}/g)) {
      for (const d of (m[1] ?? '').matchAll(/([\w-]+):/g)) expect(['opacity', 'transform']).toContain(d[1]);
    }
    for (const m of css.matchAll(/transition:([^;}]*)/g)) expect(m[1]).toMatch(/^(opacity|transform) /);
  });

  it('in orizzontale (≤ 500 px d\'altezza) card larga e bassa, bottoni impilati a destra (CRITICA G3)', () => {
    expect(css).toMatch(/@media \(max-height:500px\)\{\s*\.tut-card\{[^}]*display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
    expect(css).toMatch(/\.tut-nav\{grid-column:2;grid-row:1 \/ span 3;flex-direction:column;margin-top:0\}/);
  });
});
