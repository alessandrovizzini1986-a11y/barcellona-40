/* Lista bianca di ciò che lascia il telefono (C-26, C-37, N-14): l'unica definizione di «cosa si pubblica», usata da
   esporta.ts (costruisciArchivioPubblico) e da scripts/pubblica.ts. Pura, SOLO `import type`: gira anche con il type
   stripping di Node. Fuori: scartati, ancora, chiusaIl, rampa, warmOpen, ogni campo sconosciuto, le coordinate. */
import type { CampoPubblico, SedutaPubblica, Sessione } from '../types.ts';

/** I campi che la 1.0 pubblicava più scheda e settimana, nell'ordine di types.ts. */
export const CAMPI_PUBBLICI: readonly CampoPubblico[] = [
  'id', 'data', 'giorno', 'scheda', 'settimana', 'chiusa', 'inizio', 'fine', 'esercizi', 'rt', 'warm',
  'luogoId', 'luogoNome', 'pt', 'ptEx', 'saltati', 'rir', 'note', 'ricostruita',
];

const eOggetto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** chiusa === true e almeno una serie con fatta === true (filtro di r.1798). Accetta sedute v2, v3 e v4. */
export function pubblicabile(s: { readonly chiusa?: unknown; readonly esercizi?: unknown }): boolean {
  if (s.chiusa !== true || !eOggetto(s.esercizi)) return false;
  return Object.values(s.esercizi).some((serie) => Array.isArray(serie)
    && serie.some((x: unknown) => eOggetto(x) && x.fatta === true));
}

/** Copia SOLO i campi di CAMPI_PUBBLICI presenti nella seduta. */
export function proiettaSeduta(s: Readonly<Sessione>): SedutaPubblica {
  return proiettaGrezza(s) as SedutaPubblica;
}

/** Stessa lista bianca su una seduta non tipizzata (v2/v3 senza scheda restano senza scheda). */
export function proiettaGrezza(s: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of CAMPI_PUBBLICI) if (Object.hasOwn(s, c) && s[c] !== undefined) out[c] = s[c];
  return out;
}

/** Solo id e nome (r.1802): niente coordinate. Le voci senza id o nome testuali non si pubblicano. */
export function proiettaLuoghi(luoghi: readonly { id: unknown; nome: unknown }[]): { id: string; nome: string }[] {
  const out: { id: string; nome: string }[] = [];
  for (const l of luoghi) if (typeof l.id === 'string' && typeof l.nome === 'string') out.push({ id: l.id, nome: l.nome });
  return out;
}
