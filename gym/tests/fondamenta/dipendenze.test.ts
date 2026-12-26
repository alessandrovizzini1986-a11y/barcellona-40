// Grafo delle dipendenze (contratto §3.0, §1.7, C-01, C-02): matrice per cartella più i controlli (a)–(d).
// Legge i file con l'AST di TypeScript; passa anche quando le cartelle degli altri pacchetti non esistono ancora.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const GYM = fileURLToPath(new URL('../../', import.meta.url));
const SALTA = new Set(['node_modules', 'dist', 'test-results', 'playwright-report', 'coverage']);
const relGym = (assoluto: string): string => relative(GYM, assoluto).split(sep).join('/');

/** File sotto gym/<cartella> (ricorsivo); cartella mancante → nessun file. */
function elenca(cartella: string, filtro: (f: string) => boolean): string[] {
  const radice = join(GYM, cartella);
  if (!existsSync(radice)) return [];
  const out: string[] = [];
  const giro = (d: string): void => {
    for (const n of readdirSync(d)) {
      if (SALTA.has(n)) continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) giro(p);
      else if (filtro(n)) out.push(relGym(p));
    }
  };
  giro(radice);
  return out.sort();
}

interface Importazione { specificatore: string; soloTipo: boolean; nomi: string[] | null }

/** import/export … from, import() e import.meta.glob(): `import type`/`export type` sono «solo tipo», il resto è valore. */
function importazioni(file: string, testo: string): Importazione[] {
  const sf = ts.createSourceFile(file, testo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: Importazione[] = [];
  const visita = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const nomi = c?.namedBindings && ts.isNamedImports(c.namedBindings)
        ? c.namedBindings.elements.map((e) => (e.propertyName ?? e.name).text) : null;
      out.push({
        specificatore: n.moduleSpecifier.text,
        soloTipo: c?.phaseModifier === ts.SyntaxKind.TypeKeyword,
        nomi: c?.name ? ['default', ...(nomi ?? [])] : c?.namedBindings && !nomi ? ['*'] : nomi,
      });
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      out.push({ specificatore: n.moduleSpecifier.text, soloTipo: n.isTypeOnly, nomi: null });
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      const e = n.expression;
      const dinamico = e.kind === ts.SyntaxKind.ImportKeyword;
      const glob = ts.isPropertyAccessExpression(e) && e.name.text === 'glob' && ts.isMetaProperty(e.expression);
      if (dinamico || glob) out.push({ specificatore: n.arguments[0].text, soloTipo: false, nomi: null });
    }
    ts.forEachChild(n, visita);
  };
  visita(sf);
  return out;
}

/** Bersaglio relativo a gym/ ('src/catalogo/valida.ts'); null per i pacchetti («vite», «node:fs»). */
function bersaglio(importatore: string, specificatore: string): string | null {
  if (!specificatore.startsWith('.')) return null;
  return posix.normalize(posix.join(posix.dirname(importatore), specificatore.replace(/\?.*$/, '')));
}

const P04 = new Set(['muscoli', 'rampa', 'landmark', 'live-pr', 'briefing']);
const UI_VISTE = ['allenamento', 'strumenti', 'storico', 'scheda', 'report', 'dati'];

/** Zona di un file di src/ secondo le righe della tabella di §3.0. */
function zona(rel: string): string {
  const p = rel.replace(/^src\//, '');
  const [primo, secondo] = p.split('/');
  if (p === 'types.ts') return 'types';
  if (p === 'costanti.ts') return 'costanti';
  if (p === 'main.ts' || primo === 'app') return 'app';
  if (p === 'pwa/messaggi.ts') return 'messaggi';
  if (p === 'persistenza/proiezione.ts') return 'proiezione';
  if (p === 'errori/diagnostica.ts') return 'diagnostica';
  if (primo === 'dominio') return P04.has((secondo ?? '').replace(/\.ts$/, '')) ? 'dominio4' : 'dominio3';
  if (primo === 'ui') {
    if (secondo === 'stile') return 'css';
    return secondo && UI_VISTE.includes(secondo) ? 'ui-' + secondo : 'ui-base';
  }
  if (primo === 'timer' || primo === 'schermo' || primo === 'feedback') return 'pwa';
  return primo ?? p;
}

const B = ['costanti', 'diagnostica'];
/** Valori ammessi per zona importatrice: zone o file precisi ('catalogo/calendario.ts'). Intra-zona sempre ammesso.
 *  Oltre alla tabella (segnalato nel rapporto P01): costanti ed errori/diagnostica.ts sono la base di tutti i moduli
 *  con effetti (annota/tenta, §5.1), e P04 legge anche data/contributi.json (C-12, §1.2).
 *  nativo/ (il ponte verso l'app Android) è una foglia: la usano app, il gruppo pwa/feedback/schermo/timer e il
 *  salvagente; la UI no, le funzioni native le arrivano già scelte dai Servizi. */
const AMMESSI: Readonly<Record<string, readonly string[]>> = {
  types: [], costanti: [], messaggi: [], proiezione: [],
  catalogo: ['costanti', 'data'],
  diagnostica: ['costanti'],
  persistenza: [...B, 'proiezione', 'catalogo/calendario.ts'],
  dominio3: ['costanti', 'catalogo'],
  dominio4: ['costanti', 'catalogo', 'dominio3', 'data/landmark-rp.json', 'data/contributi.json'],
  crypto: [],
  nativo: [...B],
  condivisione: [...B, 'crypto', 'persistenza', 'proiezione'],
  errori: [...B, 'ui/dom.ts', 'nativo'],
  sw: ['messaggi'],
  pwa: [...B, 'messaggi', 'nativo'],
  'ui-base': [...B, 'catalogo', 'dominio3', 'css'],
  'ui-allenamento': [...B, 'ui-base', 'catalogo', 'dominio3', 'dominio4', 'persistenza/bonifica.ts', 'css'],
  'ui-strumenti': [...B, 'ui-base', 'dominio3', 'dominio4', 'css'],
  'ui-storico': [...B, 'ui-base', 'dominio3', 'dominio4', 'persistenza/bonifica.ts', 'css'],
  'ui-scheda': [...B, 'ui-base', 'dominio3', 'css'],
  'ui-report': [...B, 'ui-base', 'dominio3', 'css'],
  'ui-dati': [...B, 'ui-base', 'condivisione', 'crypto', 'persistenza', 'proiezione', 'errori', 'pwa/file.ts', 'css'],
};
/** Ciò che script, build, E2E e tests/fabbrica possono prendere da src/ (§1.7, §3.0). */
const SRC_PER_NODE = new Set(['src/types.ts', 'src/costanti.ts', 'src/pwa/messaggi.ts', 'src/sw/logica.ts', 'src/persistenza/proiezione.ts']);
const daSrcPerNode = (t: string): boolean => SRC_PER_NODE.has(t) || t.startsWith('src/crypto/');
const SENZA_JSON = (rel: string): boolean => /^(build|scripts|src\/crypto|tests\/fabbrica)\//.test(rel)
  || rel === 'src/sw/logica.ts' || rel === 'src/persistenza/proiezione.ts';

/** Violazioni di un file .ts (percorso relativo a gym/). Vuoto = in regola. */
function violazioni(rel: string, testo: string): string[] {
  const out: string[] = [];
  const no = (imp: Importazione, perche: string): void => { out.push(rel + ' → ' + imp.specificatore + ': ' + perche); };
  const radice = rel.split('/')[0];
  for (const imp of importazioni(rel, testo)) {
    const t = bersaglio(rel, imp.specificatore);
    // (b) niente JSON negli script, nella build, nei moduli che girano in Node e nella fabbrica
    if (SENZA_JSON(rel) && /\.json$/.test(imp.specificatore)) no(imp, 'JSON non ammesso qui (gira con il type stripping di Node)');
    // (c) nessun .ts importa un .mjs/.cjs (TS7016)
    if (/\.[mc]js$/.test(imp.specificatore)) no(imp, 'un .ts non importa .mjs/.cjs');
    if (rel.startsWith('src/')) {
      const zi = zona(rel);
      if (t === null) { no(imp, 'src/ non importa pacchetti (zero dipendenze di esercizio)'); continue; }
      if (!t.startsWith('src/')) { if (zi !== 'app') no(imp, 'fuori da src/'); continue; }
      const tp = t.slice(4);
      const zt = zona(t);
      // (a) src/sw/** importa solo ./*.ts e ../pwa/messaggi.ts, nemmeno import type (C-02)
      if (zi === 'sw') {
        if (!(posix.dirname(t) === 'src/sw' || t === 'src/pwa/messaggi.ts')) no(imp, 'src/sw/ importa solo sw/ e pwa/messaggi.ts (C-02)');
        continue;
      }
      if (zi === 'app') continue;
      if (zt === 'app') { no(imp, 'nessuno importa da app/ o main.ts'); continue; }
      if (t === 'src/errori/confine.ts') { no(imp, 'errori/confine.ts si usa solo in app/ (C-03)'); continue; }
      if (imp.soloTipo && t === 'src/types.ts' && zi !== 'types' && zi !== 'messaggi') continue;
      const ammessi = AMMESSI[zi];
      if (ammessi === undefined) { no(imp, 'zona sconosciuta ' + zi); continue; }
      const ok = zt === zi || ammessi.includes(zt) || ammessi.includes(tp)
        || (zt === 'data' && ammessi.includes('data'));
      if (!ok) no(imp, zi + ' non può importare ' + (imp.soloTipo ? 'tipi' : 'valori') + ' da ' + tp + ' (§3.0)');
      else if (tp === 'pwa/file.ts' && zi === 'ui-dati' && !(imp.nomi ?? ['*']).every((n) => n === 'attivazioneValida')) {
        no(imp, 'da pwa/file.ts ui/dati prende solo attivazioneValida (C-45)');
      }
      continue;
    }
    if (radice === 'build' || radice === 'scripts' || rel.startsWith('tests/fabbrica/') || radice === 'e2e') {
      if (t === null) {
        const pacchetti = radice === 'e2e' ? ['@playwright/test', '@axe-core/playwright'] : radice === 'tests' ? [] : ['vite'];
        if (!imp.specificatore.startsWith('node:') && !pacchetti.includes(imp.specificatore)) no(imp, 'pacchetto non ammesso qui');
        continue;
      }
      if (t.startsWith('src/')) { if (!daSrcPerNode(t)) no(imp, 'da src/ solo crypto/, types, costanti, pwa/messaggi, sw/logica, persistenza/proiezione'); continue; }
      const stessa = t.startsWith(radice + '/') && (radice !== 'tests' || t.startsWith('tests/fabbrica/'));
      const fabbrica = radice === 'e2e' && t.startsWith('tests/fabbrica/');
      const config = radice === 'e2e' && /^[^/]+\.config\.ts$/.test(t);
      if (!stessa && !fabbrica && !config) no(imp, 'non ammesso da ' + radice + '/');
      continue;
    }
    if (radice === 'tests' && t === 'src/sw/sw.ts') no(imp, 'i test non importano sw/sw.ts (lib WebWorker)');
    if (radice === 'tests' && t !== null && t.startsWith('e2e/')) no(imp, 'i test Vitest non importano gli E2E');
  }
  return out;
}

const TUTTI_TS = ['src', 'tests', 'e2e', 'build', 'scripts'].flatMap((c) => elenca(c, (f) => f.endsWith('.ts')));
const leggi = (rel: string): string => readFileSync(join(GYM, rel), 'utf8');

describe('matrice di §3.0 e controlli (a), (b), (c) sui file veri', () => {
  it('ci sono file da controllare (almeno quelli di P01)', () => {
    expect(TUTTI_TS).toContain('src/types.ts');
    expect(TUTTI_TS).toContain('scripts/estrai-dati-v1.ts');
  });
  it('nessuna violazione', () => {
    expect(TUTTI_TS.flatMap((f) => violazioni(f, leggi(f)))).toEqual([]);
  });
  it('(c) in gym/ non ci sono .mts, .cts, .tsx', () => {
    expect(elenca('.', (f) => /\.(mts|cts|tsx)$/.test(f))).toEqual([]);
  });
  it('types.ts non importa nulla; costanti.ts solo tipi da types.ts; pwa/messaggi.ts nulla', () => {
    expect(importazioni('src/types.ts', leggi('src/types.ts'))).toEqual([]);
    expect(importazioni('src/pwa/messaggi.ts', leggi('src/pwa/messaggi.ts'))).toEqual([]);
    expect(importazioni('src/costanti.ts', leggi('src/costanti.ts'))).toEqual([{ specificatore: './types.ts', soloTipo: true, nomi: ['FirmaAptica'] }]);
  });
});

describe('il controllo riconosce le violazioni (file finti)', () => {
  const casi: [string, string, RegExp | null][] = [
    ['src/sw/sw.ts', "import type { Stato } from '../types.ts';", /C-02/],
    ['src/sw/sw.ts', "import { x } from './logica.ts';\nimport type { MessaggioAlSW } from '../pwa/messaggi.ts';", null],
    ['src/sw/logica.ts', "import { COSTANTI } from '../costanti.ts';", /C-02/],
    ['src/ui/storico/vista.ts', "import { x } from '../scheda/modello.ts';", /ui-storico non può importare valori da ui\/scheda/],
    ['src/ui/storico/vista.ts', "import { sessioneInCorso } from '../../persistenza/bonifica.ts';", null],
    ['src/ui/storico/vista.ts', "import { x } from '../../persistenza/archivio.ts';", /non può importare/],
    ['src/dominio/target.ts', "import { esc } from '../ui/dom.ts';", /dominio3 non può importare/],
    ['src/dominio/target.ts', "import { x } from './rampa.ts';", /dominio3 non può importare valori da dominio\/rampa/],
    ['src/dominio/rampa.ts', "import { x } from './target.ts';\nimport lm from '../data/landmark-rp.json';", null],
    ['src/dominio/target.ts', "import s1 from '../data/scheda-1.json';", /non può importare/],
    ['src/persistenza/avvio.ts', "import { settDi } from '../catalogo/calendario.ts';\nimport { annota } from '../errori/diagnostica.ts';", null],
    ['src/persistenza/avvio.ts', "import { catalogo } from '../catalogo/catalogo.ts';", /persistenza non può importare/],
    ['src/persistenza/proiezione.ts', "import { COSTANTI } from '../costanti.ts';", /proiezione non può importare/],
    ['src/persistenza/proiezione.ts', "import type { Sessione } from '../types.ts';", null],
    ['src/crypto/busta.ts', "import { annota } from '../errori/diagnostica.ts';", /crypto non può importare/],
    ['src/ui/dati/fogli.ts', "import { attivazioneValida } from '../../pwa/file.ts';", null],
    ['src/ui/dati/fogli.ts', "import { salvaFile } from '../../pwa/file.ts';", /attivazioneValida/],
    ['src/ui/allenamento/azioni.ts', "import { azioneProtetta } from '../../errori/confine.ts';", /confine/],
    ['src/ui/dom.ts', "import { avvia } from '../app/avvio.ts';", /app\//],
    ['src/catalogo/catalogo.ts', "import x from 'lodash';", /pacchetti/],
    ['src/catalogo/catalogo.ts', "const m = import.meta.glob('../data/scheda-*.json', { eager: true });", null],
    ['src/timer/motore.ts', "import { x } from '../ui/testi.ts';", /pwa non può importare/],
    ['src/nativo/ponte.ts', "import { annota } from '../errori/diagnostica.ts';\nimport { COSTANTI } from '../costanti.ts';", null],
    ['src/nativo/ponte.ts', "import { FRASI } from '../feedback/frasi.ts';", /nativo non può importare/],
    ['src/nativo/ponte.ts', "import { tenta } from '../errori/salvagente.ts';", /nativo non può importare/],
    ['src/feedback/voce.ts', "import type { Ponte } from '../nativo/ponte.ts';", null],
    ['src/schermo/controllo-nativo.ts', "import type { Ponte } from '../nativo/ponte.ts';", null],
    ['src/pwa/file.ts', "import { consegnaFile } from '../nativo/ponte.ts';", null],
    ['src/errori/salvagente.ts', "import { consegnaFile } from '../nativo/ponte.ts';", null],
    ['src/ui/allenamento/guida.ts', "import { creaPonte } from '../../nativo/ponte.ts';", /ui-allenamento non può importare/],
    ['src/ui/report/vista.ts', "import type { Ponte } from '../../nativo/ponte.ts';", /ui-report non può importare tipi/],
    ['src/dominio/target.ts', "import { creaPonte } from '../nativo/ponte.ts';", /dominio3 non può importare/],
    ['src/app/servizi.ts', "import { azioneProtetta } from '../errori/confine.ts';\nimport x from '../ui/storico/vista.ts';", null],
    ['scripts/pubblica.ts', "import { pubblicabile } from '../src/persistenza/proiezione.ts';\nimport { readFile } from 'node:fs/promises';", null],
    ['scripts/pubblica.ts', "import s from '../src/data/scheda-1.json';", /JSON/],
    ['scripts/pubblica.ts', "import { catalogo } from '../src/catalogo/catalogo.ts';", /da src\/ solo/],
    ['scripts/pubblica.ts', "import { x } from './oracolo/harness.mjs';", /\.mjs/],
    ['build/precache.ts', "import type { Plugin } from 'vite';\nimport { PREFISSO_PRECACHE } from '../src/sw/logica.ts';", null],
    ['build/precache.ts', "import x from 'rolldown';", /pacchetto non ammesso/],
    ['tests/fabbrica/sintetico.ts', "import { SCHEDE } from '../../src/catalogo/catalogo.ts';", /da src\/ solo/],
    ['tests/fabbrica/sintetico.ts', "const x = await import('../../src/data/guida.json');", /JSON/],
    ['e2e/aiuti/dati.ts', "import { CHIAVI_LS } from '../../src/costanti.ts';\nimport { test } from '@playwright/test';", null],
    ['e2e/x.spec.ts', "import { URL_GYM } from '../playwright.config.ts';\nimport { seduta } from '../tests/fabbrica/sintetico.ts';", null],
    ['e2e/x.spec.ts', "import { archivio } from '../src/persistenza/archivio.ts';", /da src\/ solo/],
    ['tests/pwa/sw.test.ts', "import '../../src/sw/sw.ts';", /sw\.ts/],
    ['tests/pwa/logica.test.ts', "import { x } from '../../src/sw/logica.ts';\nimport { y } from '../../build/precache.ts';\nimport { z } from '../../scripts/pubblica.ts';", null],
  ];
  for (const [file, testo, attesa] of casi) {
    it(file + ': ' + testo.split('\n')[0]!, () => {
      const v = violazioni(file, testo);
      if (attesa === null) expect(v).toEqual([]);
      else expect(v.some((x) => attesa.test(x)), JSON.stringify(v)).toBe(true);
    });
  }
});

describe('(d) ogni .ts è nell\'include di almeno un progetto', () => {
  const progetti = ['tsconfig.app.json', 'tsconfig.test.json', 'tsconfig.node.json', 'src/sw/tsconfig.json'];
  const host: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); },
  };
  const coperti = new Set<string>();
  for (const p of progetti) {
    const cfg = ts.getParsedCommandLineOfConfigFile(join(GYM, p), undefined, host);
    for (const f of cfg?.fileNames ?? []) coperti.add(relGym(f));
  }

  it('la soluzione gym/tsconfig.json elenca i quattro progetti', () => {
    const sol = JSON.parse(leggi('tsconfig.json')) as { files: unknown[]; references: { path: string }[] };
    expect(sol.files).toEqual([]);
    expect(sol.references.map((r) => r.path.replace(/^\.\//, '')).sort()).toEqual([...progetti].sort());
  });
  it('nessun .ts scoperto (TS6307 con composite)', () => {
    const scoperti = TUTTI_TS.filter((f) => !coperti.has(f));
    expect(scoperti).toEqual([]);
  });
  it('le config della radice di gym/ stanno nel progetto node', () => {
    for (const f of elenca('.', (n) => n.endsWith('.config.ts')).filter((f) => !f.includes('/'))) expect(coperti.has(f), f).toBe(true);
  });
  it('src/sw/sw.ts fuori dal progetto test; src/sw/ fuori da app (C-01, C-02)', () => {
    const test = ts.getParsedCommandLineOfConfigFile(join(GYM, 'tsconfig.test.json'), undefined, host);
    const app = ts.getParsedCommandLineOfConfigFile(join(GYM, 'tsconfig.app.json'), undefined, host);
    expect((test?.fileNames ?? []).map(relGym).filter((f) => f === 'src/sw/sw.ts')).toEqual([]);
    expect((app?.fileNames ?? []).map(relGym).filter((f) => f.startsWith('src/sw/'))).toEqual([]);
  });
});
