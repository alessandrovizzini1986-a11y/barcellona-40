// Esegue in sequenza ogni scripts/oracolo/oro-*.mjs (ordine alfabetico), ognuno in un processo suo con TZ=Europe/Rome.
// Esce con 1 se uno fallisce. Uso: npm run gym:oro
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = fileURLToPath(new URL('.', import.meta.url));
const script = readdirSync(qui).filter((f) => /^oro-.+\.mjs$/.test(f)).sort();
if (script.length === 0) process.stdout.write('Nessuno script oro-*.mjs da eseguire.\n');
let falliti = 0;
for (const f of script) {
  process.stdout.write('▶ ' + f + '\n');
  const r = spawnSync(process.execPath, [join(qui, f)], { stdio: 'inherit', env: { ...process.env, TZ: 'Europe/Rome' } });
  if (r.status !== 0) {
    falliti++;
    process.stderr.write('✗ ' + f + ' (uscita ' + String(r.status ?? r.signal) + ')\n');
  }
}
process.exitCode = falliti ? 1 : 0;
