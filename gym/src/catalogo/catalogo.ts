/* Catalogo dei dati del trainer (contratto §3.2, r.1468–1479). I JSON entrano col plugin JSON di Vite: il cast è
   lecito SOLO qui, perché tests/fondamenta/valida.test.ts controlla ogni campo con validaCatalogo.
   C-12: le schede sono i file data/scheda-<id>.json, ordinate per id. Una scheda nuova è un file JSON nuovo, nessun
   codice (procedura §7.6). */
import type { Catalogo, Figure, Guide, SchedaDef, VoceDef } from '../types.ts';
import figJson from '../data/figure.json';
import guidaJson from '../data/guida.json';

/** Object.freeze ricorsivo (una volta al caricamento). */
export function congela<T>(v: T): T {
  if (typeof v === 'object' && v !== null) {
    Object.freeze(v);
    for (const x of Object.values(v) as unknown[]) congela(x);
  }
  return v;
}

const moduli = import.meta.glob<SchedaDef>('../data/scheda-*.json', { eager: true, import: 'default' });

export const SCHEDE: readonly SchedaDef[] = congela(Object.values(moduli).sort((a, b) => a.id - b.id));
export const FIG: Figure = congela(figJson as unknown as Figure);
export const GUIDA: Guide = congela(guidaJson as unknown as Guide);

/** Indice esercizio → { e, sc, g } (r.1469–1473). Lancia se un id si ripete fra schede o giorni (INV-018). */
export function creaCatalogo(schede: readonly SchedaDef[], fig: Figure, guida: Guide): Catalogo {
  const prima = schede[0];
  if (!prima) throw new Error('Catalogo senza schede');
  const def = new Map<string, VoceDef>();
  for (const sc of schede) {
    for (const g of sc.giorni) {
      for (const e of g.esercizi) {
        const gia = def.get(e.id);
        if (gia) throw new Error(`Id esercizio ripetuto: «${e.id}» (scheda ${gia.sc.id} e scheda ${sc.id})`);
        def.set(e.id, { e, sc, g });
      }
    }
  }
  return {
    schede, fig, guida,
    schedaPerId: (id) => schede.find((sc) => sc.id === id),
    schedaDiEsercizio: (exId) => def.get(exId)?.sc,
    /** r.1475–1479: l'ultima con iso >= inizio (confronto di stringhe ISO), altrimenti la prima. */
    schedaPerData: (iso) => {
      let a = prima;
      for (const sc of schede) if (iso >= sc.inizio) a = sc;
      return a;
    },
    voce: (exId) => def.get(exId) ?? null,
    defById: (exId) => def.get(exId)?.e ?? null,
  };
}

export const catalogo: Catalogo = creaCatalogo(SCHEDE, FIG, GUIDA);
