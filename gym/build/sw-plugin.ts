/* Plugin Vite ironhorseSw() (contratto §1.9, bp-2 §4): a build finita legge dist/gym, calcola precache, versione e
   firma della shell e compila src/sw/sw.ts in dist/gym/sw.js con una build Vite annidata (IIFE, nessun chunk condiviso
   con l'app). Deterministico: nessun timestamp (T-SW-14). */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import type { Logger, Plugin } from 'vite';
import { elencaPrecache, escludiPredefinito, firmaShell, versioneDi } from './precache.ts';

export interface OpzioniSw {
  /** 'src/sw/sw.ts', relativo alla root gym/ (un percorso assoluto vale così com'è). */
  entry: string;
  /** default escludiPredefinito */
  escludi?: (rel: string) => boolean;
  /** default 3 MiB: oltre, un avviso (non un errore). */
  limiteAvvisoByte?: number;
}

const LIMITE_SW_BYTE = 24 * 1024;

/** Problemi di sw.js (vuoto = va bene): un SW classico con import/export di primo livello non si registra. */
export function verificaSw(codice: string, versione: string): string[] {
  const problemi: string[] = [];
  if (/^\s*(import|export)\b(?!\s*\()/m.test(codice)) problemi.push('sw.js contiene import/export di primo livello');
  if (!codice.includes(versione)) problemi.push('sw.js non contiene la versione ' + versione);
  const byte = new TextEncoder().encode(codice).length;
  if (byte >= LIMITE_SW_BYTE) problemi.push('sw.js pesa ' + byte + ' byte (limite ' + LIMITE_SW_BYTE + ')');
  return problemi;
}

export function ironhorseSw(opz: OpzioniSw): Plugin {
  let root = '';
  let base = '/';
  let outDir = '';
  let logger: Logger | null = null;
  return {
    name: 'ironhorse-sw',
    apply: 'build',
    configResolved(c) {
      root = c.root;
      base = c.base;
      outDir = resolve(c.root, c.build.outDir);
      logger = c.logger;
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        const voci = elencaPrecache(outDir, opz.escludi ?? escludiPredefinito);
        const versione = versioneDi(voci);
        const firma = firmaShell(readFileSync(join(outDir, 'index.html'), 'utf8'), base);
        await build({
          configFile: false, root, logLevel: 'warn', publicDir: false, envDir: false,
          define: {
            __IH_VERSIONE__: JSON.stringify(versione),
            __IH_PRECACHE__: JSON.stringify(voci),
            __IH_FIRMA__: JSON.stringify(firma),
          },
          build: {
            outDir, emptyOutDir: false, copyPublicDir: false, sourcemap: false, minify: true, target: 'es2020',
            lib: { entry: resolve(root, opz.entry), formats: ['iife'], name: 'IronHorseSW', fileName: () => 'sw.js' },
          },
        });
        const problemi = verificaSw(readFileSync(join(outDir, 'sw.js'), 'utf8'), versione);
        if (problemi.length > 0) throw new Error('[ironhorse-sw] ' + problemi.join('; '));
        let byte = 0;
        for (const [rel] of voci) byte += readFileSync(join(outDir, ...rel.split('/'))).length;
        const kb = Math.round(byte / 1024);
        logger?.info('[ironhorse-sw] versione ' + versione + ': ' + voci.length + ' file, ' + kb + ' KB per l\'offline');
        if (byte > (opz.limiteAvvisoByte ?? 3 * 1024 * 1024)) {
          logger?.warn('[ironhorse-sw] il precache supera ' + Math.round((opz.limiteAvvisoByte ?? 3 * 1024 * 1024) / 1024) + ' KB');
        }
      },
    },
  };
}
