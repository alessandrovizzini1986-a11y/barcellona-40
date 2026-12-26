// Aggiornamento dell'app Android: il confronto fra ironhorse/versione.json (la cartella accanto a gym/, fuori dalla
// portata del service worker) e la versione installata. Si propone solo un codice più alto, con un indirizzo https
// (assoluto, o relativo a versione.json); tutto il resto, file mancante compreso, è «niente da proporre». Risposte
// finte, mai la rete.
import { describe, expect, it, vi } from 'vitest';
import { cercaVersioneApp, versioneNuova } from '../../src/app/versione-app.ts';

const DA = new URL('https://esempio.github.io/barcellona-40/ironhorse/versione.json');
const json = (o: object = {}) => ({ codice: 4, nome: '1.3', url: 'ironhorse-1.3.apk', note: 'Widget più leggibile', ...o });

describe('versioneNuova', () => {
  it('codice più alto: la propone, con l\'indirizzo del file reso assoluto', () => {
    expect(versioneNuova(json(), 3, DA)).toEqual({
      codice: 4, nome: '1.3', note: 'Widget più leggibile', url: 'https://esempio.github.io/barcellona-40/ironhorse/ironhorse-1.3.apk',
    });
    expect(versioneNuova(json({ url: 'https://altrove.example/ih.apk' }), 3, DA)?.url).toBe('https://altrove.example/ih.apk');
    expect(versioneNuova(json({ url: '/barcellona-40/scarica/ih.apk' }), 3, DA)?.url).toBe('https://esempio.github.io/barcellona-40/scarica/ih.apk');
  });
  it('stesso codice o più basso: niente', () => {
    expect(versioneNuova(json(), 4, DA)).toBeNull();
    expect(versioneNuova(json(), 5, DA)).toBeNull();
  });
  it('nome e note possono mancare; codice e url no', () => {
    expect(versioneNuova({ codice: 4, url: 'a.apk' }, 3, DA)).toEqual({ codice: 4, nome: '', note: '', url: 'https://esempio.github.io/barcellona-40/ironhorse/a.apk' });
    for (const rotto of [null, 'testo', [], {}, { codice: '4', url: 'a.apk' }, { codice: 4.5, url: 'a.apk' }, { codice: 4 }, { codice: 4, url: 7 }]) {
      expect(versioneNuova(rotto, 3, DA), JSON.stringify(rotto)).toBeNull();
    }
  });
  it('solo https: un indirizzo http, di un altro schema o illeggibile non si propone', () => {
    for (const url of ['http://altrove.example/ih.apk', 'intent://x#Intent;end', 'javascript:alert(1)', 'file:///sdcard/ih.apk', 'https://']) {
      expect(versioneNuova(json({ url }), 3, DA), url).toBeNull();
    }
    expect(versioneNuova(json(), 3, new URL('http://localhost:4174/barcellona-40/ironhorse/versione.json'))).toBeNull();
  });
});

describe('cercaVersioneApp', () => {
  const base = new URL('https://esempio.github.io/barcellona-40/gym/');
  const con = (r: Response) => vi.fn<typeof fetch>(() => Promise.resolve(r));

  it('legge versione.json nella cartella ironhorse accanto a gym, senza cache', async () => {
    const fetch = con(Response.json(json()));
    expect(await cercaVersioneApp({ fetch, base, installata: 3 })).toMatchObject({ codice: 4, url: 'https://esempio.github.io/barcellona-40/ironhorse/ironhorse-1.3.apk' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((fetch.mock.calls[0]?.[0] as URL).href).toBe(DA.href);
    expect(fetch.mock.calls[0]?.[1]).toEqual({ cache: 'no-store' });
  });
  it('404 (il file può mancare) o un altro errore del server: niente', async () => {
    expect(await cercaVersioneApp({ fetch: con(new Response('', { status: 404 })), base, installata: 3 })).toBeNull();
    expect(await cercaVersioneApp({ fetch: con(new Response('guasto', { status: 500 })), base, installata: 3 })).toBeNull();
  });
  it('già aggiornata: niente', async () => {
    expect(await cercaVersioneApp({ fetch: con(Response.json(json())), base, installata: 4 })).toBeNull();
  });
  it('senza rete o con un file che non è JSON la promessa rifiuta: chi chiama annota e basta', async () => {
    await expect(cercaVersioneApp({ fetch: vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))), base, installata: 3 })).rejects.toThrow();
    await expect(cercaVersioneApp({ fetch: con(new Response('<html>', { status: 200 })), base, installata: 3 })).rejects.toThrow();
  });
});
