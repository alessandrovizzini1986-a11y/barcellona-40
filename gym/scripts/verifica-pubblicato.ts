/* Guardia della pubblicazione (bp-5 §6.6, INV-199), alla fine di `npm run build`: blocca anche una build locale con un
   file in chiaro. Uso: node gym/scripts/verifica-pubblicato.ts dist/gym (exit 1 con l'elenco dei problemi).
   1. nessun storico.json in dist/gym, gym/public, public/gym;
   2. dist/gym/storico.enc.json, se c'è: JSON, busta v1 valida, contenuto 'archivio', niente `sessioni` in radice;
   3. nessun *.json della build (escluso manifest.json) con `sessioni` in radice;
   4. con git: nessun file tracciato sotto gym/ o public/gym/ che sia storico.json o un backup/salvagente. */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leggiBusta } from '../src/crypto/busta.ts';

export interface Problema { file: string; motivo: string }

const QUI = path.dirname(fileURLToPath(import.meta.url));
const RADICE = path.resolve(QUI, '../..');
const TRACCIATI_VIETATI = /^(?:gym|public\/gym)\/(?:.*\/)?(?:storico\.json|palestra-backup[^/]*\.json|ironhorse-backup[^/]*\.json|ironhorse-salvagente[^/]*\.json)$/;

const eOggetto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function jsonSotto(dir: string): string[] {
  const out: string[] = [];
  const giro = (d: string): void => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) giro(p);
      else if (n.endsWith('.json')) out.push(p);
    }
  };
  giro(dir);
  return out.sort();
}

async function leggiJson(f: string): Promise<{ ok: true; x: unknown } | { ok: false; motivo: string }> {
  try {
    return { ok: true, x: JSON.parse(await readFile(f, 'utf8')) as unknown };
  } catch (e) {
    return { ok: false, motivo: 'JSON non leggibile: ' + (e instanceof Error ? e.message : String(e)) };
  }
}

/** Regole 1–3 sulla cartella della build (di solito dist/gym). Cartella assente → un problema. */
export async function verificaCartella(dir: string): Promise<Problema[]> {
  const out: Problema[] = [];
  const rel = (f: string): string => path.relative(dir, f).split(path.sep).join('/');
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [{ file: dir, motivo: 'cartella della build assente' }];
  for (const f of jsonSotto(dir)) {
    const nome = rel(f);
    if (path.basename(f) === 'storico.json') {
      out.push({ file: nome, motivo: 'storico in chiaro: non si pubblica (solo storico.enc.json cifrato)' });
      continue;
    }
    if (nome === 'manifest.json') continue;
    const j = await leggiJson(f);
    if (nome === 'storico.enc.json') {
      if (!j.ok) { out.push({ file: nome, motivo: j.motivo }); continue; }
      const b = leggiBusta(j.x);
      if (!b.ok) out.push({ file: nome, motivo: 'non è una busta cifrata valida: ' + b.errore.message });
      else if (b.busta.contenuto !== 'archivio') out.push({ file: nome, motivo: 'la busta contiene «' + b.busta.contenuto + '», non l\'archivio per il trainer' });
      if (eOggetto(j.x) && 'sessioni' in j.x) out.push({ file: nome, motivo: '«sessioni» in chiaro in radice' });
      continue;
    }
    if (j.ok && eOggetto(j.x) && 'sessioni' in j.x) out.push({ file: nome, motivo: 'JSON con «sessioni» in radice: dati in chiaro nella build' });
  }
  return out;
}

/** Regola 4 sull'elenco di `git ls-files` (percorsi relativi alla radice del repo). */
export function verificaTracciati(elenco: string[]): Problema[] {
  return elenco.filter((f) => TRACCIATI_VIETATI.test(f))
    .map((file) => ({ file, motivo: 'file con dati personali tracciato da git: toglilo (git rm --cached) e tienilo fuori dal repo' }));
}

async function principale(argv: string[]): Promise<number> {
  const dir = path.resolve(argv[0] ?? path.join(RADICE, 'dist/gym'));
  const problemi = await verificaCartella(dir);
  for (const f of ['gym/public/storico.json', 'public/gym/storico.json']) {
    if (existsSync(path.join(RADICE, f))) problemi.push({ file: f, motivo: 'storico in chiaro nel repo: va tolto (bp-5 §6.7)' });
  }
  const git = spawnSync('git', ['ls-files', '-z'], { cwd: RADICE, encoding: 'utf8' });
  if (git.status === 0) problemi.push(...verificaTracciati(git.stdout.split('\0').filter(Boolean)));
  else console.error('verifica-pubblicato: git non disponibile, salto il controllo dei file tracciati.');
  if (!problemi.length) {
    console.error('verifica-pubblicato: nessun dato in chiaro in ' + path.relative(RADICE, dir) + '.');
    return 0;
  }
  console.error('verifica-pubblicato: ' + String(problemi.length) + ' problemi');
  for (const p of problemi) console.error(' - ' + p.file + ': ' + p.motivo);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principale(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
