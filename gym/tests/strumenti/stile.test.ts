// strumenti.css (contratto §5.1, §5.3; bp-3 §3.6, §7.1, §8.4; INV-239, N-01): tocchi ≥ 44 px, tasti 56, livelli dai
// token, identità piena solo su conferma e «VAI!», la Focus Bar sopra la modalità trainer e nascosta col cassetto.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../../src/ui/stile/strumenti.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('strumenti.css', () => {
  it('tocchi ≥ 44×44 (INV-239: al posto degli stepper 36×27), tasti del tastierino 56', () => {
    expect(css).toMatch(/\.fb-btn\{[^}]*min-width:var\(--tocco\);min-height:var\(--tocco\)/);
    expect(css).toMatch(/\.fb-corpo\{[^}]*min-height:52px/);
    expect(css).toMatch(/\.cs-tasto\{min-height:var\(--tasto-h\)/);
    expect(css).toMatch(/\.cs-x\{[^}]*width:var\(--tocco\);height:var\(--tocco\)/);
    expect(css).toMatch(/\.cs-seg button\{[^}]*min-height:var\(--tocco\)/);
    expect(css).toMatch(/\.cs-rapido\{[^}]*min-height:48px/);
    expect(css).toMatch(/\.cs-conferma\{[^}]*min-height:60px/);
    expect(css).toMatch(/\.dischi-seg button\{[^}]*min-height:var\(--tocco\)/);
  });

  it('livelli: cassetto --z-cassetto, Focus Bar --z-fb e sopra la modalità trainer (N-01)', () => {
    expect(css).toMatch(/#cassetto\{[^}]*z-index:var\(--z-cassetto\)/);
    expect(css).toMatch(/#focus-bar\{[^}]*z-index:var\(--z-fb\)/);
    expect(css).toMatch(/body\.focus-aperto #focus-bar\{[^}]*z-index:calc\(var\(--z-focus\) \+ 2\)/);
    expect(css).toMatch(/body\.cassetto-aperto #focus-bar\{display:none\}/);
  });

  it('identità piena (C-27, D-32) solo su «✓ Conferma & Recupera» e, a recupero scaduto, su anello e «VAI!»', () => {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/--lime-id|--ciano-id/.test(m[2]!)) continue;
      expect(m[1]!.trim()).toMatch(/^(?:\.cs-conferma|\.fb--scaduto \.fg|\.fb--scaduto \.fb-tempo)$/);
    }
    // bordo, fondo e lampo dello stato scaduto sull'accento desaturato (bp-3 §8.4)
    expect(css).toMatch(/\.fb--scaduto\{border-color:var\(--acc\);background:color-mix\(in srgb,var\(--acc\) 18%,var\(--e4\)\)\}/);
  });

  it('il conferma resta sempre visibile (sticky) e il cassetto non scorre la pagina dietro', () => {
    expect(css).toMatch(/\.cs-conferma\{position:sticky;bottom:0/);
    expect(css).toMatch(/#cassetto\{[^}]*overscroll-behavior:contain/);
  });
});
