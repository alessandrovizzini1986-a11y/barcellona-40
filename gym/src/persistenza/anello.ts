/* Anello di 5 snapshot bak_0..bak_4 (bp-1 §9): scelta dello slot, pura. Uno snapshot non sostituisce mai una copia con
   più sedute chiuse senza consenso esplicito, e il «custode» (la copia con più sedute chiuse) non si tocca in automatico. */
import type { InfoSlot, SceltaSlot, Stato } from '../types.ts';

type Slot = 0 | 1 | 2 | 3 | 4;
const SLOT: readonly Slot[] = [0, 1, 2, 3, 4];

/** bp-1 §9.2: duplicato → primo vuoto → il più vecchio fra quelli con chiuse <= nuovo → (consenso) il più vecchio
 *  escluso il custode → calo. `esclusi` (C-07): gli slot già scritti nello stesso commit (il «pre»), che non si
 *  restituiscono mai ma contano per il duplicato e per il custode; il quarto parametro non è nella firma di §3.4. */
export function scegliSlot(anelli: readonly (InfoSlot | null)[], nuovo: { chiuse: number; firma: string }, consentiCalo: boolean,
  esclusi: readonly number[] = []): SceltaSlot {
  const pieni = SLOT.flatMap((i) => {
    const a = anelli[i];
    return a ? [{ i, a }] : [];
  });
  if (pieni.some((x) => x.a.firma === nuovo.firma)) return { salta: 'duplicato' };
  const vuoto = SLOT.find((i) => !anelli[i] && !esclusi.includes(i));
  if (vuoto !== undefined) return { slot: vuoto };
  const liberi = pieni.filter((x) => !esclusi.includes(x.i));
  const piuVecchio = (xs: readonly { i: Slot; a: InfoSlot }[]): Slot | null =>
    xs.reduce<{ i: Slot; a: InfoSlot } | null>((m, x) => (m === null || x.a.il < m.a.il ? x : m), null)?.i ?? null;
  const candidati = piuVecchio(liberi.filter((x) => x.a.chiuse <= nuovo.chiuse));
  if (candidati !== null) return { slot: candidati };
  if (consentiCalo && pieni.length) {
    // custode: più sedute chiuse; a pari merito il più recente
    const custode = pieni.reduce((m, x) => (x.a.chiuse > m.a.chiuse || (x.a.chiuse === m.a.chiuse && x.a.il > m.a.il) ? x : m));
    const s = piuVecchio(liberi.filter((x) => x.i !== custode.i));
    if (s !== null) return { slot: s };
  }
  return { salta: 'calo' };
}

/** chiuse = sedute chiuse con almeno una serie fatta (filtro di r.1798 e r.3543). */
export function contaChiuse(stato: Readonly<Stato>): { chiuse: number; serieFatte: number } {
  let chiuse = 0, serieFatte = 0;
  for (const s of stato.sessioni) {
    if (!s.chiusa) continue;
    let n = 0;
    for (const serie of Object.values(s.esercizi)) for (const x of serie) if (x.fatta) n++;
    if (n > 0) chiuse++;
    serieFatte += n;
  }
  return { chiuse, serieFatte };
}
