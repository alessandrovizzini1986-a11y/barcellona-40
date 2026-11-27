// Plugin ironhorseSw() con una build Vite minima in una cartella temporanea (C-10: mai npm run build né
// gym/vite.config.ts). Compila il vero src/sw/sw.ts. T-SW-14: due build consecutive → sw.js identico.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { elencaPrecache, firmaShell, revDi, versioneDi } from '../../build/precache.ts';
import { ironhorseSw, verificaSw } from '../../build/sw-plugin.ts';

const SW = fileURLToPath(new URL('../../src/sw/sw.ts', import.meta.url));
const BASE = '/barcellona-40/gym/';
let cartella = '';

function progetto(marcatore: string): string {
  const root = join(cartella, 'p-' + marcatore);
  mkdirSync(join(root, 'public'), { recursive: true });
  writeFileSync(join(root, 'index.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>prova</title></head><body>'
    + '<script type="module" src="./main.ts"></script></body></html>');
  writeFileSync(join(root, 'main.ts'), "import './stile.css';\ndocument.body.dataset.m = '" + marcatore + "';\n");
  writeFileSync(join(root, 'stile.css'), 'body{margin:0}\n');
  writeFileSync(join(root, 'public', 'manifest.json'), '{"name":"prova"}\n');
  writeFileSync(join(root, 'public', 'og-palestra.jpg'), 'jpg');
  writeFileSync(join(root, 'public', 'storico.enc.json'), '{"cifrato":true}\n');
  return root;
}

async function costruisci(root: string, outDir: string): Promise<void> {
  await build({
    configFile: false, root, base: BASE, logLevel: 'silent', envDir: false,
    build: { outDir, emptyOutDir: true },
    plugins: [ironhorseSw({ entry: SW })],
  });
}

beforeAll(() => { cartella = mkdtempSync(join(tmpdir(), 'ih-sw-plugin-')); });
afterAll(() => { rmSync(cartella, { recursive: true, force: true }); });

describe('ironhorseSw: build minima', () => {
  it('scrive sw.js classico con versione, precache e firma; T-SW-14 deterministico', async () => {
    const root = progetto('A');
    const uno = join(cartella, 'out-1'), due = join(cartella, 'out-2');
    await costruisci(root, uno);
    await costruisci(root, due);
    const sw1 = readFileSync(join(uno, 'sw.js'), 'utf8');
    const sw2 = readFileSync(join(due, 'sw.js'), 'utf8');
    expect(revDi(Buffer.from(sw1))).toBe(revDi(Buffer.from(sw2)));
    expect(sw1).toBe(sw2);

    const voci = elencaPrecache(uno);
    const versione = versioneDi(voci);
    expect(verificaSw(sw1, versione)).toEqual([]);
    expect(sw1).toContain('ironhorse-precache-');
    // esclusi: il SW, i dati, le immagini OG
    const percorsi = voci.map(([p]) => p);
    expect(percorsi).toContain('index.html');
    expect(percorsi).toContain('manifest.json');
    expect(percorsi).not.toContain('sw.js');
    expect(percorsi).not.toContain('storico.enc.json');
    expect(percorsi).not.toContain('og-palestra.jpg');
    // ogni voce del precache è nel SW con la sua rev
    for (const [p, r] of voci) expect(sw1).toMatch(new RegExp('[`"]' + p.replace(/[.]/g, '\\.') + '[`"],[`"]' + r + '[`"]'));
    // la firma della shell (asset con hash) è nel SW
    const firma = firmaShell(readFileSync(join(uno, 'index.html'), 'utf8'), BASE);
    expect(firma.length).toBeGreaterThanOrEqual(1);
    expect(firma.every((f) => f.startsWith('assets/'))).toBe(true);
    for (const f of firma) expect(sw1).toContain(f);
  }, 120_000);

  it('cambia versione se cambia un file dell\'app, non se cambia storico.enc.json', async () => {
    const root = progetto('B');
    const a = join(cartella, 'out-b1'), b = join(cartella, 'out-b2'), c = join(cartella, 'out-b3');
    await costruisci(root, a);
    writeFileSync(join(root, 'public', 'storico.enc.json'), '{"cifrato":"altro"}\n');
    writeFileSync(join(root, 'public', 'og-palestra.jpg'), 'jpg2');
    await costruisci(root, b);
    expect(readFileSync(join(b, 'sw.js'), 'utf8')).toBe(readFileSync(join(a, 'sw.js'), 'utf8'));
    writeFileSync(join(root, 'public', 'manifest.json'), '{"name":"prova2"}\n');
    await costruisci(root, c);
    expect(versioneDi(elencaPrecache(c))).not.toBe(versioneDi(elencaPrecache(a)));
    expect(readFileSync(join(c, 'sw.js'), 'utf8')).toContain(versioneDi(elencaPrecache(c)));
  }, 120_000);
});

describe('verificaSw', () => {
  it('segnala import/export di primo livello, versione assente, peso eccessivo', () => {
    expect(verificaSw('(function(){var v="abc123def456"})();', 'abc123def456')).toEqual([]);
    expect(verificaSw('import { x } from "./y.js";\n"abc"', 'abc')).toHaveLength(1);
    expect(verificaSw('var a=1;\nexport { a };abc', 'abc')).toHaveLength(1);
    expect(verificaSw('(function(){})()', 'abc123def456')).toHaveLength(1);
    expect(verificaSw('abc' + 'x'.repeat(24 * 1024), 'abc')).toHaveLength(1);
  });
});
