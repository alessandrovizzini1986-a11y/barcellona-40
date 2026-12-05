// Design system (contratto §3.9, §5.1, bp-3 §3.2, §14.1; INV-234…241, N-01): token.css coi nomi di bp-3, i due colori
// d'identità e in coda i token nuovi di «Tactical Dark Forge» (P14, SPEC §1, §9); nessun colore fuori da token.css in tutta
// gym/src/ui (anche nei CSS e nei .ts degli altri pacchetti, che arrivano dopo); livelli solo dai token; le preferenze di
// sistema in base.css.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const UI = fileURLToPath(new URL('../../src/ui/', import.meta.url));
const STILE = join(UI, 'stile');
const leggi = (p: string): string => readFileSync(p, 'utf8');

function elenca(dir: string, est: RegExp): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...elenca(p, est));
    else if (est.test(n)) out.push(p);
  }
  return out.sort();
}
const rel = (p: string): string => relative(UI, p).split(sep).join('/');
const senzaCommenti = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Il testo dentro i blocchi di dichiarazioni (anche annidati nelle @media): i selettori (#toasts, #rg) non contano. */
const dichiarazioni = (css: string): string[] => [...senzaCommenti(css).matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!);
const HEX = /(?<![\w-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const RGBA = /\b(?:rgba?|hsla?)\(/g;

/** bp-3 §3.2: i nomi dei token, nell'ordine del file. */
const TOKEN_BP3 = [
  'e0', 'e1', 'e2', 'e3', 'e4', 'tasto', 'tasto-giu', 'st-hover', 'st-giu', 'st-fuoco', 'testo', 'testo-2', 'testo-3',
  'testo-off', 'inchiostro', 'inchiostro-n', 'linea', 'linea-2', 'linea-ui', 'acc', 'acc-2', 'ciano', 'ok', 'warn', 'err',
  'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'm0', 'm1', 'm2', 'm3', 'm-bordo', 'd25', 'd20', 'd15', 'd10', 'd5',
  'd2-5', 'dcromo', 'dcromo-2', 'd-bordo', 'd-ferro', 'r', 'r2', 'r3', 'tocco', 'tocco-ok', 'tasto-h', 'sp', 'nav-h',
  'fb-h', 'num', 'ease', 'z-header', 'z-nav', 'z-fb', 'z-foglio', 'z-toast', 'z-focus', 'z-cassetto', 'z-foglio-alto',
  'z-festa', 'z-tut',
];
/** SPEC Forge §1.2: i token nuovi, in coda a :root e in quest'ordine. */
const TOKEN_FORGE = [
  'ambra', 'ambra-chiaro', 'smeraldo', 'smeraldo-chiaro', 'ciano-el', 'ciano-el-chiaro', 'corallo', 'corallo-chiaro',
  'grad-ambra', 'grad-smeraldo', 'grad-ciano', 'grad-corallo', 'glow-ambra', 'glow-smeraldo', 'glow-ciano', 'glow-corallo',
  'ombra-l1', 'ombra-l3', 'bordo-attivo', 'bordo-attivo-ui', 'canvas-testata', 'font', 't-micro', 't-piccolo', 't-corpo',
  't-titolo', 't-sezione', 't-kpi', 't-serie', 't-display', 't-timer', 'p-medio', 'p-semi', 'p-forte', 'p-pieno', 'p-nero',
  'dur-tocco', 'dur-rapida', 'dur-media', 'dur-foglio', 'dur-anello', 'ease-esce', 'ease-molla', 'premuto',
  'velo-tour',   // D-T7, Spotlight Tour
  'fest-rosso', 'fest-verde', 'fest-oro', 'fest-blu', 'fest-neve',   // addobbi delle feste (05/12)
];

describe('token.css (nomi di bp-3 §3.2 + C-27 + token nuovi di Forge, valori Forge)', () => {
  const css = senzaCommenti(leggi(join(STILE, 'token.css')));
  const [radice = ''] = css.split('@media');
  const nomi = [...radice.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]!);

  it('ha esattamente i token di bp-3, poi i nuovi di Forge nell\'ordine di SPEC §1.2, più --lime-id e --ciano-id', () => {
    expect(nomi.filter((n) => n !== 'lime-id' && n !== 'ciano-id')).toEqual([...TOKEN_BP3, ...TOKEN_FORGE]);
    expect(nomi).toContain('lime-id');
    expect(nomi).toContain('ciano-id');
    expect(new Set(nomi).size).toBe(nomi.length);
  });

  it('valori chiave Forge: superfici, palette nelle stesse posizioni della 1.0, identità piena ambra → smeraldo (SPEC §1.1)', () => {
    const v = (n: string): string | undefined => new RegExp('--' + n + ':\\s*([^;]+);').exec(radice)?.[1]?.trim();
    expect([v('e0'), v('e1'), v('e2'), v('e3'), v('e4')]).toEqual(['#0B0E13', '#141922', '#1C2330', '#232B3B', '#2A3346']);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((i) => v('c' + String(i))))
      .toEqual(['#67E8F9', '#38BDF8', '#E879F9', '#F9A8D4', '#A78BFA', '#34D399', '#A3E635', '#FB7185']);
    expect(v('lime-id')).toBe('#F59E0B');
    expect(v('ciano-id')).toBe('#10B981');
    expect(v('inchiostro')).toBe('#0B0E13');
    expect(v('tocco')).toBe('44px');
    expect(css).toMatch(/color-scheme:\s*dark/);
  });

  it('pila dei livelli (§5.1) e N-01: toast e cavallo sopra la modalità trainer', () => {
    const z = Object.fromEntries([...radice.matchAll(/--(z-[\w-]+):\s*(\d+)/g)].map((m) => [m[1]!, Number(m[2])]));
    expect(z).toEqual({ 'z-header': 30, 'z-nav': 40, 'z-fb': 45, 'z-foglio': 60, 'z-toast': 70, 'z-focus': 90,
      'z-cassetto': 95, 'z-foglio-alto': 100, 'z-festa': 110, 'z-tut': 120 });
    const comp = senzaCommenti(leggi(join(STILE, 'componenti.css')));
    expect(comp).toMatch(/body\.focus-aperto #toasts\{z-index:calc\(var\(--z-focus\) \+ 3\)\}/);
    expect(comp).toMatch(/#cavallata\{[^}]*z-index:calc\(var\(--z-festa\) \+ 2\)/);
    expect(comp).toMatch(/#party\{[^}]*z-index:var\(--z-festa\)/);
    expect(comp).toMatch(/body\.cassetto-aperto #toasts\{top:calc\(env\(safe-area-inset-top\) \+ 12px\);bottom:auto\}/);
  });

  it('prefers-contrast: more ridefinisce testi secondari e linee (INV-236)', () => {
    expect(css).toMatch(/@media \(prefers-contrast:more\)\{[^}]*--testo-2:#CBD5E1; --testo-3:#B6C2D2;/);
  });
});

describe('nessun colore fuori da token.css (§5.1, bp-3 §14.1)', () => {
  it('nei CSS di gym/src/ui: niente #esadecimali né rgba()/hsl() nelle dichiarazioni', () => {
    const fogli = elenca(STILE, /\.css$/).filter((p) => !p.endsWith(sep + 'token.css'));
    expect(fogli.map(rel)).toEqual(expect.arrayContaining(['stile/base.css', 'stile/componenti.css']));
    for (const f of fogli) {
      const trovati = dichiarazioni(leggi(f)).flatMap((d) => [...d.matchAll(HEX), ...d.matchAll(RGBA)].map((m) => m[0]));
      expect(trovati, rel(f)).toEqual([]);
    }
  });

  it('nei .ts di gym/src/ui: nessun colore scritto a mano, coriandoli e cavallo compresi (SPEC Forge §4.10, §9)', () => {
    const ts = elenca(UI, /\.ts$/);
    expect(ts.map(rel)).toEqual(expect.arrayContaining(['componenti/festa.ts', 'componenti/cavallo.ts']));
    for (const f of ts) {
      const testo = leggi(f);
      expect([...testo.matchAll(HEX)].map((m) => m[0]), rel(f)).toEqual([]);
      expect([...testo.matchAll(RGBA)].map((m) => m[0]), rel(f)).toEqual([]);
    }
  });

  it('identità piena (C-27, D-32): --lime-id e --ciano-id in base.css e componenti.css solo su anello (#rg) e cavallo', () => {
    for (const nome of ['base.css', 'componenti.css']) {
      const css = senzaCommenti(leggi(join(STILE, nome)));
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (!/--(?:lime|ciano)-id/.test(m[2]!)) continue;
        expect(m[1]!.trim(), nome).toMatch(/^(?:#rg stop|\.ring \.fg|#cavallata)/);
      }
    }
  });

  it('i livelli (z-index) vengono solo dai token', () => {
    for (const f of elenca(STILE, /\.css$/).filter((p) => !p.endsWith(sep + 'token.css'))) {
      const z = [...senzaCommenti(leggi(f)).matchAll(/z-index:\s*([^;}]+)/g)].map((m) => m[1]!.trim());
      for (const v of z) expect(v, rel(f)).toMatch(/var\(--z-/);
    }
  });
});

describe('base.css: preferenze di sistema e accessibilità (INV-235…241)', () => {
  const base = senzaCommenti(leggi(join(STILE, 'base.css')));
  it('[hidden] vince su tutto (INV-241)', () => { expect(base).toMatch(/\[hidden\]\{display:none!important\}/); });
  it('niente «trascina per aggiornare» (INV-240)', () => { expect(base).toMatch(/body\{[^}]*overscroll-behavior-y:contain/); });
  it('contorno di fuoco visibile col lime (INV-238)', () => {
    expect(base).toMatch(/:focus-visible\{outline:2px solid var\(--acc\);outline-offset:2px\}/);
  });
  it('in secondo piano le animazioni si fermano (INV-230)', () => {
    expect(base).toMatch(/body\.pausa \*,body\.pausa \*::before,body\.pausa \*::after\{animation-play-state:paused!important\}/);
  });
  it('riduci movimento: niente animazioni, niente festa né cavallo (INV-237)', () => {
    expect(base).toMatch(/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*animation:none!important;transition:none!important[\s\S]*#party,\.medal,#cavallata\{display:none!important\}/);
  });
  it('meno trasparenza, più contrasto, colori forzati (INV-235, 236, bp-3 §3.7)', () => {
    expect(base).toMatch(/@media \(prefers-reduced-transparency:reduce\)\{[\s\S]*backdrop-filter:none!important/);
    expect(base).toMatch(/@media \(prefers-contrast:more\)\{/);
    expect(base).toMatch(/@media \(forced-colors:active\)\{[\s\S]*ButtonText/);
  });
  it('vetro su header e tab bar (INV-235), bottoni e controlli da almeno 44 px (bp-3 §3.6)', () => {
    const comp = senzaCommenti(leggi(join(STILE, 'componenti.css')));
    expect(comp).toMatch(/header\.top\{[^}]*backdrop-filter:blur/);
    expect(comp).toMatch(/nav\.tabs\{[^}]*backdrop-filter:blur/);
    expect(comp).toMatch(/\.btn\{[^}]*min-height:var\(--tocco-ok\)/);
    expect(comp).toMatch(/\.btn\.sm\{[^}]*min-height:var\(--tocco\)/);
    expect(comp).toMatch(/\.helpbtn\{[^}]*width:var\(--tocco\);height:var\(--tocco\)/);
    expect(comp).toMatch(/header\.top \.place\{[^}]*min-height:var\(--tocco\)/);
    expect(comp).toMatch(/\.figbtn\{[^}]*width:88px;height:var\(--tocco\)/);
  });
});
