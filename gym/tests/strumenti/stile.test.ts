// strumenti.css (contratto §5.1, §5.3; bp-3 §3.6, §7.1, §8.4; INV-239, N-01; SPEC Forge §4.6–§4.7, §9): tocchi ≥ 44 px,
// tasti 56, livelli dai token, identità piena solo a recupero scaduto, la Focus Bar sopra la modalità trainer e nascosta
// col cassetto, la CTA del cassetto in alto.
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

  it('identità piena (C-27, D-32) solo su «✓ Conferma & Recupera» e, a recupero scaduto, su bordo, «VAI!» e lampo', () => {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/--lime-id|--ciano-id/.test(m[2]!)) continue;
      // SPEC Forge §4.7, §9: i selettori con l'identità cominciano tutti con .fb--scaduto (o sono la conferma)
      expect(m[1]!.trim()).toMatch(/^(?:\.cs-conferma|\.fb--scaduto\b[^,]*)$/);
    }
    // scaduto: niente sfondo tinto (SPEC Forge §2.2: --testo-2 a 3,61 sull'ambra 18 %), vetro + bordo d'identità e bagliore
    expect(css).toMatch(/\.fb--scaduto\{border-color:var\(--lime-id\);box-shadow:var\(--glow-ambra\)\}/);
    expect(css).not.toMatch(/\.fb--scaduto\{[^}]*background/);
  });

  it('il conferma resta sempre visibile (sticky, in alto, sopra i fratelli animati) e il cassetto non scorre la pagina dietro', () => {
    expect(css).toMatch(/\.cs-conferma\{position:sticky;top:0;z-index:var\(--z-[\w-]+\)/);
    expect(css).toMatch(/#cassetto\{[^}]*overscroll-behavior:contain/);
  });
});

/** Le regole (selettore → dichiarazioni) fuori dai @keyframes; i @keyframes a parte (nome → corpo). */
const keyframes = new Map([...css.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)].map((m) => [m[1]!, m[2]!]));
const senzaKeyframes = css.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '');
const regole = [...senzaKeyframes.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), dic: m[2]! }));

describe('strumenti.css · Forge (SPEC §3, §4.6–§4.8, §5, §8; D-P14-2, D-P14-3, D-P14-4)', () => {
  it('CTA smeraldo a gradiente con inchiostro scuro e bagliore; display 34, countdown del cassetto 22/800 ambra', () => {
    expect(css).toMatch(/\.cs-conferma\{[^}]*background:var\(--grad-smeraldo\);color:var\(--inchiostro\)/);
    expect(css).toMatch(/\.cs-conferma\{[^}]*box-shadow:var\(--glow-smeraldo\)/);
    expect(css).toMatch(/\.cs-display\{[^}]*font-size:var\(--t-display\)/);
    expect(css).toMatch(/\.cs-timer\{[^}]*font-size:22px;font-weight:var\(--p-pieno\)[^}]*color:var\(--acc\)/);
    expect(css).toMatch(/\.cs-campo\.attivo\{border-color:var\(--bordo-attivo-ui\)/);
    // maiuscoletto solo su Safari iOS, mai text-transform sul testo della CTA
    expect(css).toMatch(/@supports \(-webkit-touch-callout:none\)\{\s*\.cs-conferma\{font-variant-caps:all-small-caps/);
    expect(regole.filter((r) => /cs-conferma/.test(r.sel)).map((r) => r.dic).join(';')).not.toMatch(/text-transform/);
  });

  it('assistito e passi negativi in corallo; tasti, rapidi e bottoni della barra premuti a scale(var(--premuto))', () => {
    expect(css).toMatch(/\.cs-rapido\[data-tasto=passo\]\[data-d\^="-"\]\{color:var\(--corallo-chiaro\)\}/);
    expect(css).toMatch(/\.cs-tasto\[data-tasto=segno\]\{[^}]*color:var\(--corallo-chiaro\)/);
    expect(css).toMatch(/\.cs-seg \[data-a=assistito\]\.on\{background:var\(--grad-corallo\);color:var\(--inchiostro\)\}/);
    for (const sel of ['.cs-tasto:active', '.cs-rapido:active', '.fb-btn:active']) {
      expect(regole.find((r) => r.sel === sel)?.dic).toMatch(/transform:scale\(var\(--premuto\)\)/);
    }
  });

  it('compatto e orizzontale: tasti e rapidi da 48, la CTA sale sotto la testata', () => {
    expect(css).toMatch(/@media \(max-height:700px\)\{[^@]*\.cs-tasto\{min-height:48px\}[^@]*\.cs-rapido\{min-height:48px\}/);
    expect(css).toMatch(/@media \(max-height:480px\)\{[^@]*"m m" "t t" "x x" "g g" "c k" "r k"[^@]*\.cs-tasto\{min-height:48px\}/);
  });

  it('Focus Bar a due righe: countdown 44, «Prossima» 12/600 in riga 2, barra di 3 px senza tocco, safe area ai lati', () => {
    expect(css).toMatch(/\.fb\{[^}]*column-gap:8px[^}]*min-height:var\(--fb-h\)/);
    // vetro all'88 % come nel prototipo (dichiarato: contrasto.mjs lo calcolava al 78 %; «VAI!» 6,07, --testo-2 5,09 sopra L2)
    expect(css).toMatch(/\.fb\{[^}]*background:color-mix\(in srgb,var\(--e4\) 88%,transparent\)/);
    expect(css).toMatch(/\.fb-tempo\{[^}]*font-size:var\(--t-timer\);font-weight:var\(--p-pieno\)/);
    expect(css).toMatch(/\.fb-prossima\{position:absolute;[^}]*font-size:12px;font-weight:var\(--p-semi\)/);
    expect(css).toMatch(/\.fb-barra\{position:absolute;[^}]*height:3px;[^}]*pointer-events:none\}/);
    // la barra rientra dagli angoli (raggio interno 23 px, overflow:hidden): altrimenti i primi e gli ultimi ≈ 15 px sparivano
    expect(css).toMatch(/\.fb-barra\{position:absolute;left:16px;right:16px;bottom:0;/);
    expect(css).toMatch(/\.fb-barra i\{[^}]*transform-origin:left;transition-property:transform;transition-timing-function:linear\}/);
    expect(css).toMatch(/#focus-bar\{[^}]*left:max\(12px,env\(safe-area-inset-left\)\);right:max\(12px,env\(safe-area-inset-right\)\)/);
    // il lampo è un velo in opacità senza tocco (N-01: il centro della barra resta suo)
    expect(css).toMatch(/\.fb--scaduto\.lampo::before\{[^}]*opacity:0;[^}]*pointer-events:none;animation:fb-lampo /);
  });

  it('≥ 8 px tra controlli vicini (SPEC §8): segmentati, rapidi, tasti, bottoni della barra', () => {
    expect(css).toMatch(/\.cs-seg\{[^}]*gap:8px/);
    expect(css).toMatch(/\.dischi-seg\{[^}]*gap:8px/);
    expect(css).toMatch(/\.cs-rapidi\{[^}]*gap:8px/);
    expect(css).toMatch(/\.cs-tasti\{[^}]*gap:8px/);
    expect(css).toMatch(/\.fb\{[^}]*column-gap:8px/);
  });

  it('≥ 8 px anche in verticale: ✕ del cassetto → CTA, bottoni della Focus Bar → riga «Prossima» (che tocca fb-vai)', () => {
    // la testata è alta 48 (44 nel compatto e in orizzontale) e il ✕ da 44 la riempie: la distanza la fa il margine della CTA
    expect(css).toMatch(/\.cs-conferma\{[^}]*margin:8px 0;/);
    // Focus Bar di 76 = 2 di bordo + 74 di padding box: bottoni da padding-top + margin-top + 44, riga 2 da 74 − bottom − line-height
    const fb = /\.fb\{[^}]*padding:(\d+)px 8px (\d+)px 12px/.exec(css)!;
    const btn = /\.fb-btn\{[^}]*margin-top:(\d+)px/.exec(css)!;
    const riga2 = /\.fb-prossima\{[^}]*bottom:(\d+)px;line-height:(\d+)px/.exec(css)!;
    expect(Number(fb[1]) + 52 + Number(fb[2]) + 2).toBe(76);
    const fondoBottoni = Number(fb[1]) + Number(btn[1]) + 44;
    const cimaRiga2 = 74 - Number(riga2[1]) - Number(riga2[2]);
    expect(cimaRiga2 - fondoBottoni).toBeGreaterThanOrEqual(8);
    // la riga 2 non scende sulla barra di 3 px
    expect(Number(riga2[1])).toBeGreaterThanOrEqual(3);
  });

  it('vetro: -webkit-backdrop-filter prima di backdrop-filter, così la minificazione li tiene tutti e due (D-P14-2)', () => {
    for (const r of regole.filter((x) => /backdrop-filter/.test(x.dic))) {
      expect(r.dic).toMatch(/-webkit-backdrop-filter:([^;]+);backdrop-filter:\1/);
    }
  });

  it('moto: transizioni solo di transform (o dell\'anello SVG), keyframes solo transform/opacity, shorthand col nome (D-P14-3)', () => {
    for (const r of regole) {
      for (const t of r.dic.matchAll(/(?:^|;)\s*transition(?:-property)?:([^;]+)/g)) {
        for (const pezzo of t[1]!.split(',')) expect(pezzo.trim().split(/\s+/)[0], r.sel).toMatch(/^(?:transform|opacity|stroke-dashoffset)$/);
      }
      for (const a of r.dic.matchAll(/(?:^|;)\s*animation:([^;]+)/g)) {
        expect(keyframes.has(a[1]!.trim().split(/\s+/)[0]!), r.sel + ' → ' + a[1]!).toBe(true);
      }
    }
    expect(keyframes.size).toBeGreaterThan(0);
    for (const [nome, corpo] of keyframes) {
      for (const d of corpo.matchAll(/([\w-]+):/g)) expect(d[1], nome).toMatch(/^(?:transform|opacity)$/);
    }
  });

  it('dischi: ombra sul disegno, orlo scuro dei dischi, etichette in inchiostro (anche sul 2,5 rosso)', () => {
    expect(css).toMatch(/\.dischi \.bilanciere\{[^}]*filter:drop-shadow\(/);
    expect(css).toMatch(/\.disco\{stroke:color-mix\(in srgb,black 35%,transparent\);stroke-width:1\}/);
    expect(css).toMatch(/\.bilanciere \.et\.d2-5\{fill:var\(--inchiostro-n\)\}/);
  });
});
