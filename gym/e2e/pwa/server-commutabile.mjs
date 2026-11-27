/* Server statico commutabile per gli E2E del service worker (contratto §7.4, bp-2 §15.2, C-11). Avviato dagli spec
   *.sw.spec.ts con: node server-commutabile.mjs --porta 4175 --base /barcellona-40/ --dist <dist/gym>
   Serve dist/gym sotto <base>gym/ in quattro varianti, costruite all'avvio in una cartella temporanea:
     A  = la build così com'è;
     B  = shell diversa (foglio di stile rinominato, con il marcatore --ih-variante) e sw.js riversionato: banner atteso;
     T  = solo trainer.html cambiato, stessa firma della shell: attivazione silenziosa attesa;
     V1 = la 1.0 congelata (gym/tests/oracolo-v1/index.html + il sw.js della 1.0) per la migrazione 1.0 → 2.0.
   storico.enc.json e storico.json: MAI dal disco, solo ciò che dice lo spec (predefinito 404).
   <base>gym/vai risponde 302 verso index.html (E-SW-06).
   Comandi: GET /__ih/variante?v=A|B|T|V1 · GET /__ih/archivio?status=404 · POST /__ih/archivio (corpo JSON servito
   con 200) · GET /__ih/azzera · GET /__ih/stato → { variante, versioni, precache, richiesteArchivio }. */
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const argomento = (nome, predefinito) => {
  const i = process.argv.indexOf('--' + nome);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : predefinito;
};
const PORTA = Number(argomento('porta', '4175'));
const BASE = argomento('base', '/barcellona-40/').replace(/\/?$/, '/');
const DIST = argomento('dist', fileURLToPath(new URL('../../../dist/gym', import.meta.url)));
const ORACOLO_V1 = fileURLToPath(new URL('../../tests/oracolo-v1/index.html', import.meta.url));
const RADICE = BASE + 'gym/';

/* Stesse regole di build/precache.ts (che un .mjs non importa): esclusioni, rev a 16 hex, versione a 12 hex. */
const escluso = (rel) => rel === 'sw.js' || rel.endsWith('.map') || rel === 'storico.enc.json' || rel === 'storico.json'
  || /^og-[^/]+\.jpe?g$/.test(rel) || /(^|\/)\./.test(rel);
const sha = (b) => createHash('sha256').update(b).digest('hex');
function elenca(dir) {
  const out = [];
  const giro = (d, p) => {
    for (const n of readdirSync(d)) {
      const a = join(d, n);
      if (statSync(a).isDirectory()) giro(a, p + n + '/');
      else if (!escluso(p + n)) out.push(p + n);
    }
  };
  giro(dir, '');
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((r) => [r, sha(readFileSync(join(dir, r))).slice(0, 16)]);
}
const versione = (voci) => sha(voci.map(([p, r]) => p + '\u0000' + r).join('\n')).slice(0, 12);
const tutte = (s, da, a) => s.split(da).join(a);

/** Il sw.js della 1.0 (public/gym/sw.js al commit 8bb76de), per la migrazione. */
const SW_V1 = `const CACHE = 'gym-v34';
const SHELL = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'icon-maskable-192.png', 'favicon-48.png', 'apple-touch-icon.png', 'ale.jpg', 'og-palestra.jpg', 'og-trainer.jpg', 'trainer.html', 'cavallo.webp'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith('gym-')).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const isHTML = e.request.mode === 'navigate' || (e.request.headers.get('accept') || '').includes('text/html');
  const isStorico = e.request.url.includes('storico.json');
  if (isHTML || isStorico) {
    e.respondWith(fetch(e.request)
      .then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
  } else {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)
      .then(x => { const cp = x.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return x; })));
  }
});
`;

/** Riscrive sw.js dopo aver cambiato dei file: le rev, i nomi rinominati e la versione sono stringhe uniche. */
function riversiona(dir, primaVoci, rinomine = {}) {
  const dopo = elenca(dir);
  let sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  for (const [da, a] of Object.entries(rinomine)) sw = tutte(sw, da, a);
  const revPrima = new Map(primaVoci);
  for (const [p, r] of dopo) {
    const vecchio = Object.entries(rinomine).find(([, a]) => a === p)?.[0] ?? p;
    const prima = revPrima.get(vecchio);
    if (prima !== undefined && prima !== r) sw = tutte(sw, prima, r);
  }
  sw = tutte(sw, versione(primaVoci), versione(dopo));
  writeFileSync(join(dir, 'sw.js'), sw);
}

function preparaVarianti() {
  const tmp = mkdtempSync(join(tmpdir(), 'ih-sw-e2e-'));
  const voci = elenca(DIST);
  const dirs = { A: join(tmp, 'A'), B: join(tmp, 'B'), T: join(tmp, 'T'), V1: join(tmp, 'V1') };
  for (const d of Object.values(dirs)) cpSync(DIST, d, { recursive: true });

  // B: foglio di stile principale rinominato con il marcatore (:root{--ih-variante:B}) → firma della shell diversa →
  // banner. Si rinomina il CSS e non il modulo d'ingresso, che i chunk possono importare per nome.
  const indiceB = readFileSync(join(dirs.B, 'index.html'), 'utf8');
  const foglio = /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/.exec(indiceB)?.[1];
  if (!foglio) throw new Error('index.html senza foglio di stile: la variante B non si può costruire');
  const relFoglio = foglio.startsWith(RADICE) ? foglio.slice(RADICE.length) : foglio.replace(/^\.\//, '');
  const relB = relFoglio.replace(/\.css$/, '-b.css');
  writeFileSync(join(dirs.B, relB), readFileSync(join(dirs.B, relFoglio), 'utf8') + '\n:root{--ih-variante:B}\n');
  rmSync(join(dirs.B, relFoglio));
  writeFileSync(join(dirs.B, 'index.html'), tutte(indiceB, relFoglio, relB));
  riversiona(dirs.B, voci, { [relFoglio]: relB });

  // T: solo trainer.html → stessa firma della shell → attivazione silenziosa
  writeFileSync(join(dirs.T, 'trainer.html'), readFileSync(join(dirs.T, 'trainer.html'), 'utf8') + '<!-- variante T -->\n');
  riversiona(dirs.T, voci);

  // V1: la 1.0 congelata
  writeFileSync(join(dirs.V1, 'index.html'), readFileSync(ORACOLO_V1));
  writeFileSync(join(dirs.V1, 'sw.js'), SW_V1);

  const info = {};
  for (const [k, d] of Object.entries(dirs)) {
    const v = elenca(d);
    info[k] = { versione: versione(v), precache: v.map(([p]) => p) };
  }
  return { tmp, dirs, info };
}

const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

const { tmp, dirs, info } = preparaVarianti();
let variante = 'A';
let archivio = { status: 404, corpo: null };
let richiesteArchivio = 0;

function leggiCorpo(req) {
  return new Promise((ok, ko) => {
    const parti = [];
    req.on('data', (c) => parti.push(c));
    req.on('end', () => ok(Buffer.concat(parti).toString('utf8')));
    req.on('error', ko);
  });
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const manda = (status, corpo = '', tipo = 'text/plain; charset=utf-8', extra = {}) => {
    res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-cache', ...extra });
    res.end(corpo);
  };
  if (url.pathname === '/__ih/variante') {
    const v = url.searchParams.get('v') ?? 'A';
    if (!(v in dirs)) return manda(400, 'variante sconosciuta');
    variante = v;
    return manda(200, v);
  }
  if (url.pathname === '/__ih/azzera') {
    variante = 'A';
    archivio = { status: 404, corpo: null };
    richiesteArchivio = 0;
    return manda(200, 'ok');
  }
  if (url.pathname === '/__ih/stato') {
    return manda(200, JSON.stringify({ variante, versioni: info, precache: info[variante].precache, richiesteArchivio }), TIPI['.json']);
  }
  if (url.pathname === '/__ih/archivio') {
    if (req.method === 'POST') {
      leggiCorpo(req).then((t) => { archivio = { status: 200, corpo: t }; manda(200, 'ok'); }, () => manda(500));
      return undefined;
    }
    archivio = { status: Number(url.searchParams.get('status') ?? '404'), corpo: null };
    return manda(200, 'ok');
  }
  if (!url.pathname.startsWith(RADICE)) return manda(404, 'fuori dalla palestra');
  let rel = decodeURIComponent(url.pathname.slice(RADICE.length));
  if (rel === 'storico.enc.json' || rel === 'storico.json') {
    richiesteArchivio++;
    if (archivio.status === 200 && archivio.corpo !== null) return manda(200, archivio.corpo, TIPI['.json']);
    return manda(archivio.status || 404, '');
  }
  if (rel === 'vai') return manda(302, '', 'text/plain', { Location: RADICE + 'index.html' });
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (rel.split('/').some((p) => p === '..' || p.startsWith('.'))) return manda(404);
  const file = join(dirs[variante], ...rel.split('/'));
  try {
    if (!statSync(file).isFile()) return manda(404);
    return manda(200, readFileSync(file), TIPI[extname(file)] ?? 'application/octet-stream');
  } catch {
    return manda(404, 'non trovato');
  }
});

const chiudi = () => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGTERM', chiudi);
process.on('SIGINT', chiudi);
server.listen(PORTA, () => { process.stdout.write('pronto ' + PORTA + '\n'); });
