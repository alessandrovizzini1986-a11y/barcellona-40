// Convenzioni del codice (contratto §5.1, §0.2, D-33): import relativi con l'estensione, niente export default in
// src/, identificatori solo ASCII. Passa anche quando le cartelle degli altri pacchetti non esistono ancora.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const GYM = fileURLToPath(new URL('../../', import.meta.url));
const SALTA = new Set(['node_modules', 'dist', 'test-results', 'playwright-report', 'coverage']);

function fileTs(cartella: string): string[] {
  const radice = join(GYM, cartella);
  if (!existsSync(radice)) return [];
  const out: string[] = [];
  const giro = (d: string, profondo: boolean): void => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (profondo && !SALTA.has(n)) giro(p, true); }
      else if (n.endsWith('.ts')) out.push(relative(GYM, p).split(sep).join('/'));
    }
  };
  giro(radice, cartella !== '.');
  return out.sort();
}

const TUTTI = [...fileTs('.'), ...['src', 'tests', 'e2e', 'build', 'scripts'].flatMap(fileTs)];
const sorgente = (rel: string): ts.SourceFile =>
  ts.createSourceFile(rel, readFileSync(join(GYM, rel), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

/** Specificatori relativi senza estensione (la query di Vite, «?url», non conta). */
function senzaEstensione(testo: string): string[] {
  return ts.preProcessFile(testo, true, true).importedFiles
    .map((f) => f.fileName)
    .filter((s) => s.startsWith('.') && !/\.[A-Za-z0-9]+$/.test(s.replace(/\?.*$/, '')));
}

/** export default in tutte le sue forme: `export default …`, `export =`, `export { x as default }`. */
function exportPredefinite(sf: ts.SourceFile): string[] {
  const out: string[] = [];
  for (const st of sf.statements) {
    const riga = String(sf.getLineAndCharacterOfPosition(st.getStart(sf)).line + 1);
    if (ts.isExportAssignment(st)) out.push(riga);
    else if (ts.canHaveModifiers(st) && ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) out.push(riga);
    else if (ts.isExportDeclaration(st) && st.exportClause && ts.isNamedExports(st.exportClause)
      && st.exportClause.elements.some((e) => e.name.text === 'default')) out.push(riga);
  }
  return out;
}

/** Identificatori con caratteri non ASCII (`èRecord`). */
function nonAscii(sf: ts.SourceFile): string[] {
  const out: string[] = [];
  const visita = (n: ts.Node): void => {
    if ((ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) && [...n.text].some((c) => c.charCodeAt(0) > 127)) out.push(n.text);
    ts.forEachChild(n, visita);
  };
  visita(sf);
  return out;
}

describe('convenzioni sui file veri', () => {
  it('ci sono file da controllare', () => {
    expect(TUTTI).toContain('src/types.ts');
    expect(TUTTI).toContain('vitest.config.ts');
  });
  it('ogni import relativo ha l\'estensione', () => {
    const errati = TUTTI.flatMap((f) => senzaEstensione(readFileSync(join(GYM, f), 'utf8')).map((s) => f + ' → ' + s));
    expect(errati).toEqual([]);
  });
  it('nessuna export default in src/', () => {
    const errati = TUTTI.filter((f) => f.startsWith('src/')).flatMap((f) => exportPredefinite(sorgente(f)).map((r) => f + ':' + r));
    expect(errati).toEqual([]);
  });
  it('identificatori solo ASCII', () => {
    const errati = TUTTI.flatMap((f) => nonAscii(sorgente(f)).map((i) => f + ': ' + i));
    expect(errati).toEqual([]);
  });
});

describe('i controlli riconoscono le violazioni', () => {
  const sf = (t: string): ts.SourceFile => ts.createSourceFile('x.ts', t, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  it('estensioni', () => {
    expect(senzaEstensione("import { a } from './target';\nimport b from '../data/scheda-1.json';\nexport * from './c';\nconst d = import('./d');"))
      .toEqual(['./target', './c', './d']);
    expect(senzaEstensione("import x from './cavallo.webp?url';\nimport y from 'vitest';\nimport type { Z } from './z.ts';")).toEqual([]);
  });
  it('export default', () => {
    expect(exportPredefinite(sf('export default function f() {}'))).toEqual(['1']);
    expect(exportPredefinite(sf('const a = 1;\nexport default a;'))).toEqual(['2']);
    expect(exportPredefinite(sf('const a = 1;\nexport { a as default };'))).toEqual(['2']);
    expect(exportPredefinite(sf('export default class A {}'))).toEqual(['1']);
    expect(exportPredefinite(sf('export const a = 1;\nexport { a as b };'))).toEqual([]);
  });
  it('identificatori non ASCII', () => {
    expect(nonAscii(sf("const èRecord = 'è un testo con accenti';\nfunction perché() {}"))).toEqual(['èRecord', 'perché']);
    expect(nonAscii(sf("const eRecord = 'più';"))).toEqual([]);
  });
});
