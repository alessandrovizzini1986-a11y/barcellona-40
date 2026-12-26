/* Precache del service worker (contratto §3.7, bp-2 §4.2–§4.4): funzioni pure, girano in Node durante la build.
   Nessun timestamp: la versione dipende solo dal contenuto dei file pubblicati (T-SW-14). */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** [percorso relativo allo scope, POSIX e senza «./», rev]. */
export type VocePrecache = readonly [percorso: string, rev: string];

/** Esclusi: il SW stesso, le mappe, i dati (strategia propria), le immagini OG (solo per gli scraper), i file nascosti
 *  e tutto ciò che sta sotto app/ (il file dell'app Android e versione.json: mai nell'offline, sempre dalla rete). */
export function escludiPredefinito(rel: string): boolean {
  return rel === 'sw.js'
    || rel.startsWith('app/')
    || rel.endsWith('.map')
    || rel === 'storico.enc.json'
    || rel === 'storico.json'
    || /^og-[^/]+\.jpe?g$/.test(rel)
    || /(^|\/)\./.test(rel);
}

const sha256 = (dati: Uint8Array | string): string => createHash('sha256').update(dati).digest('hex');

/** sha256 in esadecimale, primi 16 caratteri: la stessa che il SW ricalcola sui file scaricati. */
export function revDi(contenuto: Uint8Array): string {
  return sha256(contenuto).slice(0, 16);
}

/** Confronto di stringhe per unità di codice: lo stesso ordine su ogni sistema (niente localeCompare). */
const confronta = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Tutti i file sotto dir (ricorsivo), esclusioni applicate, ordinati per percorso. */
export function elencaPrecache(dir: string, escludi: (rel: string) => boolean = escludiPredefinito): VocePrecache[] {
  const rel: string[] = [];
  const visita = (assoluta: string, prefisso: string): void => {
    for (const nome of readdirSync(assoluta)) {
      const p = join(assoluta, nome);
      const r = prefisso + nome;
      if (statSync(p).isDirectory()) visita(p, r + '/');
      else if (!escludi(r)) rel.push(r);
    }
  };
  visita(dir, '');
  return rel.sort(confronta).map((r): VocePrecache => [r, revDi(readFileSync(join(dir, ...r.split('/'))))]);
}

/** 12 hex: cambia se e solo se cambia l'insieme dei percorsi o il contenuto di un file incluso. */
export function versioneDi(voci: readonly VocePrecache[]): string {
  return sha256(voci.map(([p, r]) => p + '\u0000' + r).join('\n')).slice(0, 12);
}

/** Stessa regola di firmaDocumento() in src/pwa/registra.ts: relativo alla base, esterni scartati. */
function relativoAllaBase(u: string, base: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith('//')) return null;
  if (u.startsWith(base)) return u.slice(base.length);
  return u.replace(/^\.\//, '');
}

function attributi(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /\s([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (let m = re.exec(tag); m !== null; m = re.exec(tag)) {
    const nome = (m[1] ?? '').toLowerCase();
    if (!out.has(nome)) out.set(nome, m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

/** Firma della shell: src dei <script type="module">, href dei <link rel="stylesheet"|"modulepreload">, relativi a
 *  `base`, senza esterni, ordinati e senza doppioni. Se coincide con quella della pagina aperta, la versione nuova
 *  esegue lo stesso codice e si attiva senza banner (bp-2 §6.2). */
export function firmaShell(html: string, base: string): string[] {
  const senzaCommenti = html.replace(/<!--[\s\S]*?-->/g, '');
  const trovati = new Set<string>();
  for (const [tag] of senzaCommenti.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const a = attributi(tag);
    let url: string | undefined;
    if (/^<script/i.test(tag)) {
      if ((a.get('type') ?? '').trim().toLowerCase() === 'module') url = a.get('src');
    } else {
      const rel = (a.get('rel') ?? '').toLowerCase().split(/\s+/);
      if (rel.includes('stylesheet') || rel.includes('modulepreload')) url = a.get('href');
    }
    if (url === undefined || url === '') continue;
    const r = relativoAllaBase(url, base);
    if (r !== null && r !== '') trovati.add(r);
  }
  return [...trovati].sort(confronta);
}
