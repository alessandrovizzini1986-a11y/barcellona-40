// Logica del SW con cache finta (bp-2 §15.1 T-SW-01…07, C-23 navigazione cache-first, C-44 dati senza query).
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import * as logica from '../../src/sw/logica.ts';
import {
  CACHE_DATI, INTESTAZIONE_ORIGINE, INTESTAZIONE_REV, PREFISSO_PRECACHE, chiaveNavigazione, classifica, conTimeout,
  daCancellare, dati, eMessaggio, installa, navigazione, primaLaCache, pulisci,
} from '../../src/sw/logica.ts';
import type { DipSW } from '../../src/sw/logica.ts';
import { CacheStorageFinta } from './cache-finta.ts';

const SCOPE = new URL('https://ale.github.io/barcellona-40/gym/');
const u = (rel: string): string => new URL(rel, SCOPE).href;
const sha16Sinc = (s: string | ArrayBuffer): string =>
  createHash('sha256').update(typeof s === 'string' ? Buffer.from(s) : Buffer.from(s)).digest('hex').slice(0, 16);
const PRECACHE = new Map([['index.html', sha16Sinc('<html>shell</html>')], ['trainer.html', sha16Sinc('<html>trainer</html>')],
  ['assets/app-1.js', sha16Sinc('console.info(1)')], ['manifest.json', sha16Sinc('{}')]]);
const NOME = PREFISSO_PRECACHE + 'abc123def456';

type Risposta = Response | Error | 'appesa';
function dip(o: { rete?: (u: string, init?: RequestInit) => Risposta; online?: boolean } = {}): DipSW & {
  cs: CacheStorageFinta; chiamate: { url: string; init: RequestInit | undefined }[];
} {
  const cs = new CacheStorageFinta();
  const chiamate: { url: string; init: RequestInit | undefined }[] = [];
  const rete = o.rete ?? ((): Risposta => new Error('rete assente'));
  return {
    cs, chiamate,
    caches: cs.comeCacheStorage(),
    fetch: (i, init) => {
      const url = typeof i === 'string' ? i : i instanceof URL ? i.href : i.url;
      chiamate.push({ url, init });
      const r = rete(url, init);
      if (r === 'appesa') return new Promise<Response>(() => undefined);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
    scope: SCOPE, precache: PRECACHE, cachePrecache: NOME, online: () => o.online ?? true,
    sha16: (b) => Promise.resolve(sha16Sinc(b)),
  };
}
const testo = (r: Response): Promise<string> => r.text();
const conTipo = (r: Response, tipo: ResponseType): Response => Object.defineProperty(r, 'type', { value: tipo });
const rediretta = (r: Response): Response => Object.defineProperty(r, 'redirected', { value: true });

describe('T-SW-01 classifica', () => {
  const set = new Set(PRECACHE.keys());
  const c = (url: string, metodo = 'GET', modo: RequestMode = 'no-cors') => classifica(new URL(url), metodo, modo, SCOPE, set);
  it('solo GET, solo stessa origine e scope', () => {
    expect(c(u('assets/app-1.js'), 'POST')).toBeNull();
    expect(c('https://altro.example/barcellona-40/gym/assets/app-1.js')).toBeNull();
    expect(c('https://ale.github.io/barcellona-40/londra.html', 'GET', 'navigate')).toBeNull();
  });
  it('navigazione, dati (con e senza query), precache, sconosciuti', () => {
    expect(c(u('?trainer#k=ProvaIronHorse2026xyzQ'), 'GET', 'navigate')).toBe('navigazione');
    expect(c(u('trainer.html'), 'GET', 'navigate')).toBe('navigazione');
    expect(c(u('storico.enc.json?nc=1'))).toBe('dati');
    expect(c(u('storico.enc.json?t=1764000000000'))).toBe('dati');
    expect(c(u('storico.json?nc=5'))).toBe('dati');
    expect(c(u('assets/app-1.js'))).toBe('precache');
    expect(c(u('og-palestra.jpg'))).toBeNull();
    expect(c(u('altro.js'))).toBeNull();
  });
  it('la cartella ironhorse accanto a gym/ è fuori dalla base: pagina di download, file dell\'app e versione.json restano al browser', () => {
    const fuori = (rel: string): string => new URL('../ironhorse/' + rel, SCOPE).href;
    expect(fuori('versione.json')).toBe('https://ale.github.io/barcellona-40/ironhorse/versione.json');
    // versione.json chiesto dalla pagina (fetch con cache «no-store»): né dati né precache
    for (const modo of ['cors', 'same-origin', 'no-cors'] as const) expect(c(fuori('versione.json'), 'GET', modo), modo).toBeNull();
    // chi apre il link della pagina o del file non riceve la shell dell'app
    for (const rel of ['', 'index.html', 'ironhorse.apk']) expect(c(fuori(rel), 'GET', 'navigate'), rel).toBeNull();
    expect(c('https://ale.github.io/barcellona-40/ironhorse', 'GET', 'navigate')).toBeNull();
    // un nome che comincia come la base ma non è la base
    expect(c('https://ale.github.io/barcellona-40/gymnasium/versione.json')).toBeNull();
  });
});

describe('T-SW-02 chiaveNavigazione', () => {
  const set = new Set(PRECACHE.keys());
  it('radice e index.html → index.html; trainer.html resta; ignoto → shell', () => {
    expect(chiaveNavigazione('', set)).toBe('index.html');
    expect(chiaveNavigazione('index.html', set)).toBe('index.html');
    expect(chiaveNavigazione('trainer.html', set)).toBe('trainer.html');
    expect(chiaveNavigazione('vai', set)).toBe('index.html');
  });
  it('nessuna chiave con ? o #', () => {
    for (const rel of ['', 'index.html', 'trainer.html', 'vai/oltre']) {
      const k = new URL(chiaveNavigazione(rel, set), SCOPE).href;
      expect(k).not.toMatch(/[?#]/);
    }
  });
});

describe('T-SW-03 daCancellare (INV-244)', () => {
  const correnti = { precache: NOME, dati: CACHE_DATI };
  it('solo le nostre cache non correnti', () => {
    expect(daCancellare('gym-v34', correnti)).toBe(true);
    expect(daCancellare(PREFISSO_PRECACHE + 'vecchia', correnti)).toBe(true);
    expect(daCancellare(NOME, correnti)).toBe(false);
    expect(daCancellare(CACHE_DATI, correnti)).toBe(false);
    for (const n of ['londra-abc', 'soldi-v6', 'bcn40-v74', 'altro']) expect(daCancellare(n, correnti)).toBe(false);
  });
});

describe('T-SW-04 pulisci', () => {
  it('ricostruisce una risposta rediretta con lo stesso corpo, stato e Content-Type', async () => {
    const r = rediretta(new Response('ciao', { status: 200, headers: { 'Content-Type': 'text/html' } }));
    const p = await pulisci(r);
    expect(p).not.toBe(r);
    expect(p.redirected).toBe(false);
    expect(p.status).toBe(200);
    expect(p.headers.get('Content-Type')).toBe('text/html');
    expect(await testo(p)).toBe('ciao');
  });
  it('senza redirect e senza extra restituisce la stessa istanza; con extra aggiunge le intestazioni', async () => {
    const r = new Response('x');
    expect(await pulisci(r)).toBe(r);
    const e = await pulisci(new Response('y', { status: 201 }), { 'X-Prova': '1' });
    expect(e.headers.get('X-Prova')).toBe('1');
    expect(e.status).toBe(201);
  });
});

describe('T-SW-05 dati (INV-246, C-44)', () => {
  const k = u('storico.enc.json');
  it('ok → in cache con chiave senza query; la rete è chiesta senza query e senza cache HTTP', async () => {
    const d = dip({ rete: () => new Response('{"busta":1}', { status: 200 }) });
    const r = await dati(new URL(u('storico.enc.json?t=1764000000000#k=segreto')), d);
    expect(await testo(r)).toBe('{"busta":1}');
    expect(d.chiamate).toEqual([{ url: k, init: { cache: 'no-store', credentials: 'same-origin' } }]);
    const c = d.cs.cache.get(CACHE_DATI);
    expect([...(c?.voci.keys() ?? [])]).toEqual([k]);
    const salvata = await c?.match(k);
    expect(salvata?.headers.get(INTESTAZIONE_ORIGINE)).toBe('rete');
  });
  it('?nc=1 e ?nc=2 → una sola voce', async () => {
    const d = dip({ rete: () => new Response('{}', { status: 200 }) });
    await dati(new URL(u('storico.enc.json?nc=1')), d);
    await dati(new URL(u('storico.enc.json?nc=2')), d);
    expect(d.cs.tutteLeChiavi()).toEqual([k]);
  });
  it('404 → copia cancellata e 404 restituito', async () => {
    const d = dip({ rete: () => new Response('', { status: 404 }) });
    (await d.cs.open(CACHE_DATI)).semina(k, '{"vecchia":1}');
    const r = await dati(new URL(k), d);
    expect(r.status).toBe(404);
    expect(d.cs.tutteLeChiavi()).toEqual([]);
  });
  it('500 → copia con X-IH-Origine: cache; 500 senza copia → la 500', async () => {
    const d = dip({ rete: () => new Response('', { status: 500 }) });
    expect((await dati(new URL(k), d)).status).toBe(500);
    (await d.cs.open(CACHE_DATI)).semina(k, '{"vecchia":1}');
    const r = await dati(new URL(k), d);
    expect(r.status).toBe(200);
    expect(r.headers.get(INTESTAZIONE_ORIGINE)).toBe('cache');
    expect(await testo(r)).toBe('{"vecchia":1}');
  });
  it('errore di rete → copia o 503 JSON', async () => {
    const d = dip();
    const vuota = await dati(new URL(k), d);
    expect(vuota.status).toBe(503);
    expect(await vuota.json()).toEqual({ errore: 'offline' });
    (await d.cs.open(CACHE_DATI)).semina(k, '{"vecchia":1}');
    const r = await dati(new URL(k), d);
    expect(r.headers.get(INTESTAZIONE_ORIGINE)).toBe('cache');
  });
  it('rete troppo lenta (6 s) → copia', async () => {
    vi.useFakeTimers();
    try {
      const d = dip({ rete: () => 'appesa' });
      (await d.cs.open(CACHE_DATI)).semina(k, '{"vecchia":1}');
      const p = dati(new URL(k), d);
      await vi.advanceTimersByTimeAsync(logica.ATTESA_RETE_DATI_MS);
      const r = await p;
      expect(r.headers.get(INTESTAZIONE_ORIGINE)).toBe('cache');
    } finally {
      vi.useRealTimers();
    }
  });
  it('quota piena in put() → la risposta di rete arriva comunque', async () => {
    const d = dip({ rete: () => new Response('{"busta":2}', { status: 200 }) });
    (await d.cs.open(CACHE_DATI)).piena = true;
    expect(await testo(await dati(new URL(k), d))).toBe('{"busta":2}');
  });
});

describe('T-SW-06 navigazione cache-first, senza attese (C-23)', () => {
  it('ATTESA_RETE_NAV_MS non esiste più', () => {
    expect('ATTESA_RETE_NAV_MS' in logica).toBe(false);
  });
  it('copia del precache servita subito, anche con una rete che non risponde mai', async () => {
    const d = dip({ rete: () => 'appesa' });
    (await d.cs.open(NOME)).semina(u('index.html'), '<html>shell</html>');
    (await d.cs.open(NOME)).semina(u('trainer.html'), '<html>trainer</html>');
    const req = new Request(u('?trainer'));
    expect(await testo(await navigazione(req, new URL(u('?trainer=report#k=ProvaIronHorse2026xyzQ')), d))).toBe('<html>shell</html>');
    expect(await testo(await navigazione(req, new URL(u('trainer.html#k=abc')), d))).toBe('<html>trainer</html>');
    expect(await testo(await navigazione(req, new URL(u('vai')), d))).toBe('<html>shell</html>');
    expect(d.chiamate).toEqual([]);
  });
  it('senza copia e offline → nessun tentativo di rete, pagina offline', async () => {
    const d = dip({ online: false, rete: () => new Response('rete') });
    const r = await navigazione(new Request(u('')), new URL(u('')), d);
    expect(d.chiamate).toEqual([]);
    expect(r.status).toBe(503);
    expect(await testo(r)).toContain('IronHorse non è ancora disponibile offline');
  });
  it('senza copia: rete ok (rediretta → ricostruita), opaqueredirect invariata, errore → shell o pagina offline', async () => {
    const ok = dip({ rete: () => rediretta(new Response('nuova', { status: 200 })) });
    const r = await navigazione(new Request(u('')), new URL(u('')), ok);
    expect(r.redirected).toBe(false);
    expect(await testo(r)).toBe('nuova');

    const opaca = conTipo(new Response(null, { status: 200 }), 'opaqueredirect');
    expect(await navigazione(new Request(u('vai')), new URL(u('vai')), dip({ rete: () => opaca }))).toBe(opaca);

    const ko = dip();
    expect((await navigazione(new Request(u('')), new URL(u('')), ko)).status).toBe(503);
  });
  it('trainer.html mancante + rete 404 → shell di index.html; 404 senza shell → 404', async () => {
    const d = dip({ rete: () => new Response('no', { status: 404 }) });
    expect((await navigazione(new Request(u('trainer.html')), new URL(u('trainer.html')), d)).status).toBe(404);
    (await d.cs.open(NOME)).semina(u('index.html'), '<html>shell</html>');
    expect(await testo(await navigazione(new Request(u('trainer.html')), new URL(u('trainer.html')), d))).toBe('<html>shell</html>');
  });
  it('nessuna chiave di cache contiene # o k= (bp-2 §2.11)', async () => {
    const d = dip({ rete: () => new Response('{}', { status: 200 }) });
    await navigazione(new Request(u('')), new URL(u('?trainer#k=ProvaIronHorse2026xyzQ')), d);
    await dati(new URL(u('storico.enc.json?t=1#k=ProvaIronHorse2026xyzQ')), d);
    for (const k of d.cs.tutteLeChiavi()) expect(k).not.toMatch(/#|k=/);
  });
});

describe('primaLaCache', () => {
  it('copia se c\'è; se manca la rete, e si ripara solo se la rev torna', async () => {
    const d = dip({ rete: (url) => new Response(url.endsWith('app-1.js') ? 'console.info(1)' : 'altro', { status: 200 }) });
    const r = await primaLaCache(new Request(u('assets/app-1.js')), new URL(u('assets/app-1.js')), d);
    expect(await testo(r)).toBe('console.info(1)');
    const salvata = await (await d.cs.open(NOME)).match(u('assets/app-1.js'));
    expect(salvata?.headers.get(INTESTAZIONE_REV)).toBe(PRECACHE.get('assets/app-1.js'));
    // seconda volta dalla cache, senza rete
    await primaLaCache(new Request(u('assets/app-1.js')), new URL(u('assets/app-1.js')), d);
    expect(d.chiamate).toHaveLength(1);
    // contenuto diverso dalla rev: servito ma non salvato
    await primaLaCache(new Request(u('manifest.json')), new URL(u('manifest.json')), d);
    expect(await (await d.cs.open(NOME)).match(u('manifest.json'))).toBeUndefined();
  });
});

describe('T-SW-07 installa', () => {
  const corpi: Record<string, string> = {
    'index.html': '<html>shell</html>', 'trainer.html': '<html>trainer</html>', 'assets/app-1.js': 'console.info(1)', 'manifest.json': '{}',
  };
  const reteGiusta = (url: string): Response => {
    const rel = new URL(url).pathname.slice(SCOPE.pathname.length);
    return new Response(corpi[rel] ?? 'ignoto', { status: 200, headers: { 'Content-Type': 'text/plain' } });
  };
  it('primo install: scarica tutto (cache HTTP ammessa) e salva con X-IH-Rev', async () => {
    const d = dip({ rete: reteGiusta });
    await installa(d, true);
    expect(d.chiamate).toHaveLength(4);
    expect(d.chiamate.every((c) => c.init?.cache === 'default')).toBe(true);
    const c = await d.cs.open(NOME);
    for (const [rel, rev] of PRECACHE) expect((await c.match(u(rel)))?.headers.get(INTESTAZIONE_REV)).toBe(rev);
    expect((await c.match(u('index.html')))?.headers.get('Content-Type')).toBe('text/plain');
  });
  it('aggiornamento: riusa dalle cache vecchie con la stessa rev, scarica (reload) solo i cambiati', async () => {
    const d = dip({ rete: reteGiusta });
    const vecchia = await d.cs.open(PREFISSO_PRECACHE + 'vecchia');
    for (const rel of ['trainer.html', 'assets/app-1.js', 'manifest.json']) {
      vecchia.semina(u(rel), corpi[rel] ?? '', { [INTESTAZIONE_REV]: PRECACHE.get(rel) ?? '' });
    }
    vecchia.semina(u('index.html'), '<html>vecchia</html>', { [INTESTAZIONE_REV]: 'diversa' });
    await installa(d, false);
    expect(d.chiamate).toEqual([{ url: u('index.html'), init: { cache: 'reload', credentials: 'same-origin' } }]);
  });
  it('install ripreso: i file già nella cache nuova con la rev giusta non si riscaricano', async () => {
    const d = dip({ rete: reteGiusta });
    const nuova = await d.cs.open(NOME);
    for (const [rel, rev] of PRECACHE) nuova.semina(u(rel), corpi[rel] ?? '', { [INTESTAZIONE_REV]: rev });
    await installa(d, false);
    expect(d.chiamate).toEqual([]);
  });
  it('rev sbagliata → secondo tentativo con ?ih=rev senza cache; sbagliata due volte → eccezione', async () => {
    const d = dip({ rete: (url) => (url.includes('index.html?ih=') ? reteGiusta(url) : url.includes('index.html')
      ? new Response('<html>vecchia CDN</html>', { status: 200 }) : reteGiusta(url)) });
    await installa(d, false);
    const indice = d.chiamate.filter((c) => c.url.includes('index.html'));
    expect(indice.map((c) => c.init?.cache)).toEqual(['reload', 'no-store']);
    expect(indice[1]?.url).toBe(u('index.html') + '?ih=' + (PRECACHE.get('index.html') ?? ''));

    const sempreVecchia = dip({ rete: (url) => (url.includes('index.html') ? new Response('<html>vecchia</html>') : reteGiusta(url)) });
    await expect(installa(sempreVecchia, false)).rejects.toThrow(/Precache/);
  });
  it('404 dalla rete → eccezione (install fallito, si resta sulla versione precedente)', async () => {
    const d = dip({ rete: () => new Response('', { status: 404 }) });
    await expect(installa(d, true)).rejects.toThrow();
  });
});

describe('conTimeout ed eMessaggio', () => {
  it('rifiuta dopo ms con la pianificazione iniettata, altrimenti passa il valore', async () => {
    let scatta: (() => void) | null = null;
    const p = conTimeout(new Promise<number>(() => undefined), 6000, (f) => { scatta = f; });
    (scatta as unknown as () => void)();
    await expect(p).rejects.toThrow(/lenta/);
    await expect(conTimeout(Promise.resolve(3), 6000, () => undefined)).resolves.toBe(3);
  });
  it('riconosce solo i messaggi di pwa/messaggi.ts', () => {
    expect(eMessaggio({ tipo: 'SKIP_WAITING' })).toBe(true);
    expect(eMessaggio({ tipo: 'versione' })).toBe(true);
    expect(eMessaggio({ tipo: 'altro' })).toBe(false);
    expect(eMessaggio(null)).toBe(false);
    expect(eMessaggio('SKIP_WAITING')).toBe(false);
  });
});
