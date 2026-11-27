// manifest.json, trainer.html e pwa.css (contratto §3.7, D-32, C-19, C-27; INV-194, INV-247).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLORI_META } from '../../src/costanti.ts';

const leggi = (rel: string): string => readFileSync(new URL('../../' + rel, import.meta.url), 'utf8');
const manifest = JSON.parse(leggi('public/manifest.json')) as Record<string, unknown>;
const trainer = leggi('public/trainer.html');

describe('manifest.json (INV-247, D-32)', () => {
  it('colori da COLORI_META', () => {
    expect(manifest.background_color).toBe(COLORI_META.tema);
    expect(manifest.theme_color).toBe(COLORI_META.tema);
  });
  it('identico alla 1.0 nel resto: id, start_url, scope, nomi, categorie, icone', () => {
    expect(manifest).toEqual({
      name: 'IronHorse', short_name: 'IronHorse',
      description: 'Lift like a horse. Scheda del trainer, allenamento guidato, storico, progressi e report. Funziona anche offline.',
      start_url: '.', scope: '.', display: 'standalone', background_color: COLORI_META.tema, theme_color: COLORI_META.tema,
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      id: './', orientation: 'portrait', lang: 'it', categories: ['health', 'fitness', 'sports'],
    });
  });
});

describe('trainer.html (INV-194, D-32)', () => {
  it('colori da COLORI_META; niente colori della 1.0 cambiati', () => {
    expect(trainer).toContain(`<meta name="theme-color" content="${COLORI_META.tema}">`);
    expect(trainer).toMatch(new RegExp('body\\{[^}]*\\),' + COLORI_META.tema + ';'));
    expect(trainer).toMatch(new RegExp('body\\{[^}]*color:' + COLORI_META.testo + ';'));
    expect(trainer).toMatch(new RegExp('a\\.go\\{[^}]*background:linear-gradient\\(165deg,' + COLORI_META.limeIdentita));
    expect(trainer).not.toMatch(/#08090B|#F4F6F8/i);
  });
  it('referrer no-referrer; meta, anteprima e corpo della 1.0', () => {
    expect(trainer).toContain('<meta name="referrer" content="no-referrer">');
    for (const s of ['<title>Alessandro Vizzini · IronHorse</title>', '<meta name="robots" content="noindex, nofollow, noarchive" />',
      '<meta property="og:type" content="profile">', 'og-trainer.jpg?v=6', '<meta name="twitter:card" content="summary_large_image">',
      '<link rel="canonical" href="https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/trainer.html">',
      '<img class="av" src="ale.jpg" alt="Alessandro Vizzini">', '<h1>Alessandro Vizzini</h1>',
      '<p><b>Allenamenti · vista trainer</b><br>Ultima seduta, progressi e avvisi</p>',
      '<a class="go" href="index.html?trainer">Apri gli allenamenti →</a>', '<div class="sp">Sola lettura · sempre aggiornato</div>']) {
      expect(trainer).toContain(s);
    }
  });

  const script = /<script>([\s\S]*?)<\/script>/.exec(trainer)?.[1] ?? '';
  function esegui(hash: string): { replace: string | null; href: string } {
    const a = { href: 'index.html?trainer' };
    const loc = { hash, replace: null as string | null };
    const location = { get hash() { return loc.hash; }, replace: (u: string) => { loc.replace = u; } };
    const document = { querySelector: (s: string) => (s === 'a.go' ? a : null) };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const f = new Function('location', 'document', script) as (l: unknown, d: unknown) => void;
    f(location, document);
    return { replace: loc.replace, href: a.href };
  }
  it('redirect che conserva il frammento, anche nel link (INV-194)', () => {
    expect(esegui('#k=ProvaIronHorse2026xyzQ')).toEqual({
      replace: 'index.html?trainer#k=ProvaIronHorse2026xyzQ', href: 'index.html?trainer#k=ProvaIronHorse2026xyzQ',
    });
    expect(esegui('')).toEqual({ replace: 'index.html?trainer', href: 'index.html?trainer' });
  });
  it('&v=report nel frammento → ?trainer=report', () => {
    expect(esegui('#k=abc&v=report').replace).toBe('index.html?trainer=report#k=abc&v=report');
    expect(esegui('#v=report&k=abc').replace).toBe('index.html?trainer=report#v=report&k=abc');
    expect(esegui('#k=abc&v=reportx').replace).toBe('index.html?trainer#k=abc&v=reportx');
  });
  it('script ES5 (WebView vecchie): niente let, const, frecce, template', () => {
    expect(script).not.toMatch(/\b(let|const)\b|=>|`/);
  });
});

describe('pwa.css (C-19)', () => {
  const css = leggi('src/ui/stile/pwa.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const dichiarazioni = [...css.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1] ?? '').join(';');
  it('stile di #avviso-perso e #banner-aggiornamento con i loro bottoni', () => {
    for (const s of ['#avviso-perso{', '#banner-aggiornamento{', '#avviso-perso .ap-ok{', '#banner-aggiornamento button[data-a="aggiorna"]{']) {
      expect(css).toContain(s);
    }
  });
  it('solo var(--…): nessun esadecimale, rgba() o hsl(); livelli solo dai token', () => {
    expect(dichiarazioni).not.toMatch(/(?<![\w-])#[0-9a-fA-F]{3,8}(?![\w-])/);
    expect(dichiarazioni).not.toMatch(/\b(rgba?|hsla?)\(/);
    const z = [...css.matchAll(/z-index:\s*([^;}]+)/g)].map((m) => (m[1] ?? '').trim());
    expect(z.length).toBeGreaterThan(0);
    for (const v of z) expect(v).toMatch(/var\(--z-/);
  });
  it('avviso neutro: niente lime né lampeggio', () => {
    const avviso = [...css.matchAll(/#avviso-perso[^{]*\{([^}]*)\}/g)].map((m) => m[1] ?? '').join(';');
    expect(avviso).not.toMatch(/--acc|--lime-id|animation/);
  });
});
