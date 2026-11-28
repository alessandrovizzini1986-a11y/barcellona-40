import { defineConfig } from 'vite';
import { ironhorseSw } from './build/sw-plugin.ts';
import { cspIronHorse } from './build/csp.ts';

const BASE = (process.env.BASE_PATH ?? '/').replace(/\/?$/, '/');

// Nessun timestamp di build: la versione del SW è l'hash dei file (bp-2 §4.4). Non riusare __BUILD_ID__ del sito.
export default defineConfig({
  root: import.meta.dirname,
  base: `${BASE}gym/`,
  publicDir: 'public',
  json: { stringify: 'auto' },
  build: {
    // C-22: il predefinito di Vite 8.2.2, scritto per esteso perché è anche il minimo dichiarato in §5.6
    // (chrome111, edge111, firefox114, safari16.4, ios16.4: node_modules/vite/dist/node/chunks/node.js)
    outDir: '../dist/gym', emptyOutDir: true, target: 'baseline-widely-available', sourcemap: false, assetsInlineLimit: 0,
  },
  preview: { port: 4174, strictPort: true },
  plugins: [cspIronHorse(), ironhorseSw({ entry: 'src/sw/sw.ts' })],
});
