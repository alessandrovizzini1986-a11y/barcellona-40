// Aiuti dei test d'integrazione (P12): il guscio vero di gym/index.html nel documento di happy-dom e un Archivio finto
// che applica fn in modo sincrono come quello vero (§3.4), emette gli eventi a comando e conta le chiamate.
// Dati solo sintetici (tests/fabbrica/sintetico.ts).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import type { Archivio, EventoArchivio, Meta, MotivoModifica, Stato } from '../../src/types.ts';
import { POLITICA } from '../../src/persistenza/archivio.ts';
import { ordinaSessioni } from '../../src/persistenza/bonifica.ts';
import { stato as statoV4 } from '../fabbrica/sintetico.ts';

/** In happy-dom URL è quello del browser finto: il percorso si costruisce con node:path. */
const INDICE = join(dirname(fileURLToPath(import.meta.url)), '../../index.html');

/** Il <body> di gym/index.html (host di §5.3) nel documento corrente, senza script: come dopo il caricamento. */
export function montaGuscio(doc: Document = document): void {
  const html = readFileSync(INDICE, 'utf8');
  const corpo = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? '';
  doc.body.className = '';
  doc.body.innerHTML = corpo;
}

export function metaFinta(patch: Partial<Meta> = {}): Meta {
  return {
    schema: 4, rev: 1, creatoIl: 0, aggiornatoIl: 0, origine: 'nuovo', noAutoRipristino: false,
    anelli: [null, null, null, null, null], registro: [], persistenza: null, ultimoExportIl: null, recuperabili: [],
    firmaMirrorAdottato: null, ...patch,
  };
}

export interface ArchivioFinto extends Archivio {
  /** Emette un evento a tutti gli ascoltatori, come farebbe l'Archivio vero. */
  emetti(e: EventoArchivio): void;
  readonly ascoltatori: number;
  readonly motivi: MotivoModifica[];
  stato: Stato;
  /** Le stesse funzioni di flush e ricaricaSeCambiato, come spie da leggere nei test. */
  readonly spie: { flush: ReturnType<typeof vi.fn>; ricaricaSeCambiato: ReturnType<typeof vi.fn> };
}

export function archivioFinto(o: { stato?: Stato; meta?: Partial<Meta>; solaLettura?: boolean } = {}): ArchivioFinto {
  let stato = o.stato ?? statoV4([]);
  const meta = metaFinta(o.meta);
  const ascolti = new Set<(e: EventoArchivio) => void>();
  const motivi: MotivoModifica[] = [];
  let gen = 0;
  const spie = { flush: vi.fn(() => Promise.resolve()), ricaricaSeCambiato: vi.fn(() => Promise.resolve(false)) };
  const a: ArchivioFinto = {
    get stato() { return stato; },
    set stato(s: Stato) { stato = s; },
    get meta() { return meta; },
    modalita: o.solaLettura ? 'sola-lettura' : 'idb',
    get gen() { return gen; },
    kv: null,
    get ascoltatori() { return ascolti.size; },
    motivi,
    modifica(motivo, fn) {
      if (o.solaLettura) throw Object.assign(new Error('sola lettura'), { name: 'ErroreSolaLettura' });
      fn(stato);
      stato.sessioni = ordinaSessioni(stato.sessioni);
      gen++;
      motivi.push(motivo);
      a.emetti({ tipo: 'cambiato', motivo, struttura: POLITICA[motivo].struttura, gen });
      return Promise.resolve();
    },
    sostituisci: vi.fn(() => Promise.resolve()),
    aggiornaMeta: vi.fn(() => Promise.resolve()),
    creaSnapshot: vi.fn(() => Promise.resolve({ salta: 'duplicato' as const })),
    leggiSnapshot: vi.fn(() => Promise.resolve(null)),
    leggiLegacy: vi.fn(() => Promise.resolve(null)),
    spie,
    flush: spie.flush,
    ricaricaSeCambiato: spie.ricaricaSeCambiato,
    ascolta(fn) {
      ascolti.add(fn);
      return () => { ascolti.delete(fn); };
    },
    emetti(e) {
      for (const f of [...ascolti]) f(e);
    },
  };
  return a;
}

/** I toast mostrati in #toasts, in ordine. */
export const toastMostrati = (doc: Document = document): string[] =>
  Array.from(doc.querySelectorAll('#toasts .toast')).map((t) => t.textContent ?? '');
