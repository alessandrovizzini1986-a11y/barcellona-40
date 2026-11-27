// Guardie del repository (bp-5 §6.6, §9.7; INV-199): .gitignore con le righe dei dati personali, nessun backup
// tracciato da git, nessuna coordinata vera nelle fixture.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { verificaTracciati } from '../../../scripts/verifica-pubblicato.ts';

const GYM = fileURLToPath(new URL('../../../', import.meta.url));
const RADICE = join(GYM, '..');

function file(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === 'test-results' || n === 'playwright-report') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...file(p));
    else if (/\.(json|ts|mjs|js|html)$/.test(n)) out.push(p);
  }
  return out;
}

describe('repository', () => {
  it('.gitignore tiene fuori storico.json in chiaro, backup e salvagente (contratto §1.5)', () => {
    const righe = readFileSync(join(RADICE, '.gitignore'), 'utf8').split('\n').map((r) => r.trim());
    for (const r of ['gym/public/storico.json', 'public/gym/storico.json', '**/palestra-backup-*.json', '**/ironhorse-backup-*.json',
      '**/ironhorse-salvagente-*.json']) expect(righe, r).toContain(r);
  });

  it('nessun backup né salvagente tracciato da git (public/gym/storico.json della 1.0 lo toglie P12)', () => {
    const git = spawnSync('git', ['ls-files', '-z'], { cwd: RADICE, encoding: 'utf8' });
    if (git.status !== 0) return;                                   // tarball senza git: la guardia lo dice da sé
    const problemi = verificaTracciati(git.stdout.split('\0').filter(Boolean)).filter((p) => p.file !== 'public/gym/storico.json');
    expect(problemi).toEqual([]);
  });

  it('nessun «"lat":» nelle fixture con valori diversi da quelli sintetici dichiarati (mai dati veri copiati)', () => {
    const SINTETICI = new Set(['45.1']);
    const trovati: string[] = [];
    for (const f of [...file(join(GYM, 'tests')), ...file(join(GYM, 'e2e'))]) {
      if (f.endsWith('repo.test.ts')) continue;
      for (const m of readFileSync(f, 'utf8').matchAll(/"lat"\s*:\s*(-?[0-9.]+)/g)) {
        if (!SINTETICI.has(m[1] ?? '')) trovati.push(f.slice(GYM.length) + ': ' + m[0]);
      }
    }
    expect(trovati).toEqual([]);
  });
});
