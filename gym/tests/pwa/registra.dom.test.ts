// Registrazione del SW e firma della pagina (bp-2 §6.1, §6.4, T-SW-12; INV-242).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firmaShell } from '../../build/precache.ts';
import type { GestoreAggiornamento } from '../../src/pwa/aggiornamento.ts';
import type { InfoVersione, MessaggioAlSW } from '../../src/pwa/messaggi.ts';
import { firmaDocumento, registraSW, versioneSW } from '../../src/pwa/registra.ts';

const BASE = '/barcellona-40/gym/';
/** Come lo scrive Vite 8 in dist/gym/index.html (script nel head, crossorigin, modulepreload). */
const HTML_VITE = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="UTF-8">
    <link rel="manifest" href="/barcellona-40/gym/manifest.json">
    <script src="/barcellona-40/gym/sentinella.js"></script>
    <script type="module" crossorigin src="/barcellona-40/gym/assets/index-Bq2xD9.js"></script>
    <link rel="modulepreload" crossorigin href="/barcellona-40/gym/assets/dominio-C1a2.js">
    <link rel="stylesheet" crossorigin href="/barcellona-40/gym/assets/index-D4e5.css">
  </head>
  <body><div id="ih-sentinella"></div></body>
</html>`;

/** Documento inerte (template): happy-dom non prova a scaricare i fogli di stile. */
function inerte(html: string): Document {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content as unknown as Document;
}

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  vi.unstubAllEnvs();
});

describe('T-SW-12 firmaDocumento = firmaShell sullo stesso HTML', () => {
  it('stessi asset, stesso ordine', () => {
    const doc = inerte(HTML_VITE);
    expect(firmaDocumento(doc, BASE)).toEqual(firmaShell(HTML_VITE, BASE));
    expect(firmaDocumento(doc, BASE)).toEqual(['assets/dominio-C1a2.js', 'assets/index-Bq2xD9.js', 'assets/index-D4e5.css']);
  });
  it('esterni e script classici esclusi anche nel DOM', () => {
    const html = '<html><head><script type="module" src="https://cdn.example/x.js"></script><script src="a.js"></script>'
      + '<link rel="stylesheet" href="./s.css"></head></html>';
    const doc = inerte(html);
    expect(firmaDocumento(doc, BASE)).toEqual(['s.css']);
    expect(firmaShell(html, BASE)).toEqual(['s.css']);
  });
});

function contenitore(o: { fallisce?: boolean; controller?: object | null } = {}) {
  const registrazioni: [string, RegistrationOptions | undefined][] = [];
  const reg = { scope: 'https://x' + BASE };
  return {
    registrazioni, reg,
    c: {
      controller: o.controller ?? null,
      register: (url: string, opz?: RegistrationOptions) => {
        registrazioni.push([url, opz]);
        return o.fallisce ? Promise.reject(new Error('rifiutata')) : Promise.resolve(reg);
      },
    },
  };
}
const aggFinto = (): GestoreAggiornamento & { osservate: unknown[] } => {
  const osservate: unknown[] = [];
  return {
    osservate, osserva: (r) => { osservate.push(r); }, fase: () => 'nessuno', applica: () => Promise.resolve(), rimanda: () => undefined,
    suCambio: () => () => undefined,
  };
};

describe('registraSW (INV-242)', () => {
  it('in sviluppo o senza serviceWorker → null', async () => {
    expect(await registraSW({ base: BASE, firmaPagina: [], aggiornamento: aggFinto() })).toBeNull();
    vi.stubEnv('DEV', false);
    expect(await registraSW({ base: BASE, firmaPagina: [], aggiornamento: aggFinto() })).toBeNull();
  });
  it('stesso URL e scope della 1.0, updateViaCache none, poi osserva', async () => {
    vi.stubEnv('DEV', false);
    const f = contenitore();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: f.c });
    const agg = aggFinto();
    expect(await registraSW({ base: BASE, firmaPagina: ['a'], aggiornamento: agg })).toBe(f.reg);
    expect(f.registrazioni).toEqual([[BASE + 'sw.js', { scope: BASE, updateViaCache: 'none' }]]);
    expect(agg.osservate).toEqual([f.reg]);
  });
  it('errore di registrazione ignorato (null, nessuna eccezione)', async () => {
    vi.stubEnv('DEV', false);
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: contenitore({ fallisce: true }).c });
    await expect(registraSW({ base: BASE, firmaPagina: [], aggiornamento: aggFinto() })).resolves.toBeNull();
  });
});

describe('versioneSW (bp-2 §6.4)', () => {
  it('null senza SW o senza controller; la versione del controller altrimenti', async () => {
    expect(await versioneSW()).toBeNull();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: contenitore().c });
    expect(await versioneSW()).toBeNull();
    const controller = {
      postMessage: (m: MessaggioAlSW, porte: MessagePort[]) => {
        if (m.tipo === 'versione') porte[0]?.postMessage({ tipo: 'versione', versione: 'ab12cd34ef56', firmaShell: [], file: 3 } satisfies InfoVersione);
      },
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: contenitore({ controller }).c });
    expect(await versioneSW()).toBe('ab12cd34ef56');
  });
});
