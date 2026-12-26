// build/precache.ts (bp-2 §4.2–4.3, T-SW-10, T-SW-11, firmaShell; INV-243).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { elencaPrecache, escludiPredefinito, firmaShell, revDi, versioneDi } from '../../build/precache.ts';

let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'ih-precache-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

function scrivi(rel: string, contenuto: string): void {
  const p = join(dir, ...rel.split('/'));
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, contenuto);
}

function distTipica(): void {
  scrivi('index.html', '<html>1</html>');
  scrivi('trainer.html', '<html>t</html>');
  scrivi('manifest.json', '{}');
  scrivi('assets/index-AbC123.js', 'x');
  scrivi('assets/index-AbC123.js.map', '{}');
  scrivi('assets/index-Zz9.css', 'body{}');
  scrivi('sw.js', 'sw');
  scrivi('storico.enc.json', '{"cifrato":1}');
  scrivi('storico.json', '{}');
  scrivi('og-palestra.jpg', 'og');
  scrivi('og-trainer.jpeg', 'og');
  scrivi('.nojekyll', '');
  scrivi('assets/.DS_Store', 'x');
  scrivi('cavallo.webp', 'c');
  scrivi('icon-192.png', 'i');
}

describe('escludiPredefinito', () => {
  it('esclude SW, mappe, dati, OG, file nascosti; include il resto', () => {
    for (const r of ['sw.js', 'a/b.js.map', 'storico.enc.json', 'storico.json', 'og-palestra.jpg', 'og-trainer.jpeg', '.nojekyll', 'assets/.x']) {
      expect(escludiPredefinito(r), r).toBe(true);
    }
    for (const r of ['index.html', 'trainer.html', 'manifest.json', 'assets/index-AbC.js', 'cavallo.webp', 'ale.jpg', 'icon-512.png']) {
      expect(escludiPredefinito(r), r).toBe(false);
    }
  });
  it('niente sotto app/: il file dell\'app Android e versione.json non entrano nell\'offline', () => {
    for (const r of ['app/ironhorse.apk', 'app/versione.json', 'app/vecchie/ironhorse-1.apk']) expect(escludiPredefinito(r), r).toBe(true);
    for (const r of ['assets/app-1.js', 'application.js', 'trainer/app/x.js']) expect(escludiPredefinito(r), r).toBe(false);
  });
});

describe('T-SW-10 elencaPrecache', () => {
  it('esclusioni, ordine per stringa, percorsi POSIX, rev di 16 hex', () => {
    distTipica();
    const voci = elencaPrecache(dir);
    expect(voci.map(([p]) => p)).toEqual([
      'assets/index-AbC123.js', 'assets/index-Zz9.css', 'cavallo.webp', 'icon-192.png', 'index.html', 'manifest.json', 'trainer.html',
    ]);
    for (const [, r] of voci) expect(r).toMatch(/^[0-9a-f]{16}$/);
    expect(voci.find(([p]) => p === 'index.html')?.[1]).toBe(revDi(Buffer.from('<html>1</html>')));
  });
  it('un .apk e versione.json sotto app/ non cambiano né l\'elenco né la versione', () => {
    distTipica();
    const prima = elencaPrecache(dir);
    scrivi('app/ironhorse.apk', 'PK finto');
    scrivi('app/versione.json', '{"codice":2,"nome":"1.1","url":"ironhorse.apk","note":""}');
    expect(elencaPrecache(dir)).toEqual(prima);
    expect(versioneDi(elencaPrecache(dir))).toBe(versioneDi(prima));
  });
  it('accetta un filtro diverso', () => {
    distTipica();
    expect(elencaPrecache(dir, (r) => !r.endsWith('.html')).map(([p]) => p)).toEqual(['index.html', 'trainer.html']);
  });
});

describe('T-SW-11 versioneDi', () => {
  it('12 hex; cambia con un byte di un file incluso, non con storico.enc.json né con og-*.jpg', () => {
    distTipica();
    const v0 = versioneDi(elencaPrecache(dir));
    expect(v0).toMatch(/^[0-9a-f]{12}$/);
    scrivi('storico.enc.json', '{"cifrato":2}');
    scrivi('og-palestra.jpg', 'og2');
    scrivi('sw.js', 'sw2');
    expect(versioneDi(elencaPrecache(dir))).toBe(v0);
    scrivi('trainer.html', '<html>T</html>');
    expect(versioneDi(elencaPrecache(dir))).not.toBe(v0);
  });
  it('dipende anche dai percorsi (stesso contenuto, nome diverso)', () => {
    expect(versioneDi([['a.js', '0000000000000000']])).not.toBe(versioneDi([['b.js', '0000000000000000']]));
    expect(versioneDi([])).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('firmaShell', () => {
  const BASE = '/barcellona-40/gym/';
  it('script module, stylesheet e modulepreload relativi alla base; niente esterni, doppioni, commenti', () => {
    const html = `<!doctype html><html><head>
      <link rel="icon" href="/barcellona-40/gym/favicon-48.png">
      <link rel="manifest" href="manifest.json">
      <script type="module" crossorigin src="/barcellona-40/gym/assets/index-AbC.js"></script>
      <link rel="modulepreload" crossorigin href="/barcellona-40/gym/assets/dominio-X1.js">
      <link rel="stylesheet" crossorigin href="/barcellona-40/gym/assets/index-Zz.css">
      <link rel='stylesheet' href='./assets/index-Zz.css'>
      <link rel="stylesheet" href="https://fonts.example/x.css">
      <script src="sentinella.js"></script>
      <!-- <script type="module" src="/barcellona-40/gym/assets/vecchio.js"></script> -->
    </head><body></body></html>`;
    expect(firmaShell(html, BASE)).toEqual(['assets/dominio-X1.js', 'assets/index-AbC.js', 'assets/index-Zz.css']);
  });
  it('HTML senza asset → []', () => {
    expect(firmaShell('<html><body>ciao</body></html>', BASE)).toEqual([]);
  });
});
