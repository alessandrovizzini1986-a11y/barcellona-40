/* globalSetup degli E2E (contratto §1.7, §7.4): controlla che dist/gym esista e sia costruito con lo stesso BASE_PATH
   degli E2E. NON controlla l'assenza di storico.enc.json (C-11): ogni spec lo intercetta con serviArchivio. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const INDICE = fileURLToPath(new URL('../../dist/gym/index.html', import.meta.url));

function prepara(): void {
  const base = (process.env.BASE_PATH ?? '/barcellona-40/').replace(/\/?$/, '/');
  const rifai = 'Esegui prima: BASE_PATH=' + base + ' npm run build:gym';
  if (!existsSync(INDICE)) throw new Error('Manca dist/gym/index.html. ' + rifai);
  const html = readFileSync(INDICE, 'utf8');
  const modulo = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(html)?.[1];
  if (modulo === undefined) throw new Error('dist/gym/index.html non carica nessun modulo. ' + rifai);
  if (!modulo.startsWith(base + 'gym/')) {
    throw new Error('dist/gym è costruito per un altro BASE_PATH (modulo ' + modulo + ', atteso ' + base + 'gym/…). ' + rifai);
  }
}

// Playwright vuole la funzione di globalSetup come export predefinita.
// eslint-disable-next-line no-restricted-syntax
export default prepara;
