// cspIronHorse() (bp-5 §8.7, D-35; C-10): build Vite minima in una cartella temporanea, mai npm run build.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CSP, aggiungiIntestazioni, cspIronHorse } from '../../../build/csp.ts';

let cartella = '';
beforeAll(() => { cartella = mkdtempSync(join(tmpdir(), 'ih-csp-')); });
afterAll(() => { rmSync(cartella, { recursive: true, force: true }); });

const ATTESA = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
  + "connect-src 'self' https://api.github.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

describe('cspIronHorse', () => {
  it('la politica è quella di bp-5 §8.7, alla lettera', () => {
    expect(CSP).toBe(ATTESA);
  });

  it('solo in build (il dev server non cambia)', () => {
    expect(cspIronHorse().apply).toBe('build');
  });

  it('aggiungiIntestazioni: dopo <meta charset>, idempotente, nessun doppione', () => {
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body></body></html>';
    const una = aggiungiIntestazioni(html);
    expect(una).toContain('<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + ATTESA + '"><meta name="referrer" content="no-referrer">');
    expect(aggiungiIntestazioni(una)).toBe(una);
    const conReferrer = aggiungiIntestazioni('<head><meta name="referrer" content="no-referrer"></head>');
    expect(conReferrer.match(/name="referrer"/g)).toHaveLength(1);
    expect(conReferrer).toContain('Content-Security-Policy');
  });

  it('build minima: index.html con CSP e referrer, nessuno script inline', async () => {
    const root = join(cartella, 'p');
    const out = join(cartella, 'out');
    rmSync(root, { recursive: true, force: true });
    mkdirSync(join(root, 'public'), { recursive: true });
    writeFileSync(join(root, 'index.html'), '<!doctype html><html lang="it"><head><meta charset="utf-8"><title>prova</title>'
      + '<script src="./sentinella.js"></script></head><body><script type="module" src="./main.ts"></script></body></html>');
    writeFileSync(join(root, 'main.ts'), "document.documentElement.dataset.ihAvvio = 'ok';\n");
    writeFileSync(join(root, 'public', 'sentinella.js'), 'window.x = 1;\n');
    await build({ configFile: false, root, base: '/barcellona-40/gym/', logLevel: 'silent', envDir: false,
      build: { outDir: out, emptyOutDir: true }, plugins: [cspIronHorse()] });
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    expect(html).toContain('<meta http-equiv="Content-Security-Policy" content="' + ATTESA + '">');
    expect(html).toContain('<meta name="referrer" content="no-referrer">');
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(1024);
    expect(html.indexOf('Content-Security-Policy')).toBeGreaterThan(html.indexOf('charset'));
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      expect(m[1], 'ogni script ha src (script-src \'self\')').toMatch(/\bsrc=/);
      expect((m[2] ?? '').trim()).toBe('');
    }
  }, 120_000);
});
