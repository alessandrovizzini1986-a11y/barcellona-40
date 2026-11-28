/* Calcolatore dischi, logica pura (contratto §3.11, bp-3 §10.1–§10.3; prototipo proto/dischi.mjs, 12 casi).
   Tutti i conti in unità intere di 0,25 kg: niente virgola mobile accumulata. I dischi vanno a coppie (uno per lato):
   l'inventario conta i pezzi SINGOLI, come StrongLifts. Il valore salvato dagli esercizi «per lato» è kg di dischi per
   lato e non conta asta né slitta (r.1179, r.1202–1205, r.1248–1263). */
import type { EsercizioPiatto, IdAttrezzoDischi } from '../../types.ts';

export type ColoreDisco = 'rosso' | 'blu' | 'giallo' | 'verde' | 'bianco' | 'nero' | 'cromo';
/** diametro e spessore in mm INDICATIVI, solo per il disegno: dal regolamento IPF §2.3 il massimo di 450 mm e gli
 *  spessori; 325 mm per il 10 kg da Rogue/Titan; i diametri sotto i 10 kg sono proporzioni di disegno (bp-3 §10.2). */
export interface TaglioDisco { kg: number; colore: ColoreDisco; fonte: 'IPF' | 'produttori'; diametro: number; spessore: number }

export const TAGLI: readonly TaglioDisco[] = [
  { kg: 25, colore: 'rosso', fonte: 'IPF', diametro: 450, spessore: 27 },
  { kg: 20, colore: 'blu', fonte: 'IPF', diametro: 450, spessore: 22 },
  { kg: 15, colore: 'giallo', fonte: 'IPF', diametro: 400, spessore: 21 },
  { kg: 10, colore: 'verde', fonte: 'produttori', diametro: 325, spessore: 21 },
  { kg: 5, colore: 'bianco', fonte: 'produttori', diametro: 228, spessore: 16 },
  { kg: 2.5, colore: 'nero', fonte: 'produttori', diametro: 190, spessore: 16 },
  { kg: 1.25, colore: 'cromo', fonte: 'produttori', diametro: 160, spessore: 13 },
  { kg: 0.5, colore: 'cromo', fonte: 'produttori', diametro: 134, spessore: 10 },
  { kg: 0.25, colore: 'cromo', fonte: 'produttori', diametro: 108, spessore: 8 },
];

/** La macchina (hack squat) non conta la slitta; l'asta EZ cambia da palestra a palestra (base modificabile). */
export const ATTREZZI: Readonly<Record<IdAttrezzoDischi, { nome: string; base: number; baseModificabile: boolean }>> = {
  'bilanciere-20': { nome: 'Bilanciere olimpico', base: 20, baseModificabile: false },
  'bilanciere-15': { nome: 'Bilanciere 15 kg', base: 15, baseModificabile: false },
  'asta-ez': { nome: 'Asta EZ', base: 10, baseModificabile: true },
  'macchina': { nome: 'Macchina a dischi', base: 0, baseModificabile: true },
};

/** IPOTESI (non conosciamo la palestra): verificato:false finché l'utente non conferma; voce in DA_VERIFICARE.md (D-31). */
export const INVENTARIO_INIZIALE: Readonly<Record<string, number>> = {
  '25': 2, '20': 4, '15': 4, '10': 4, '5': 4, '2.5': 4, '1.25': 4, '0.5': 0, '0.25': 0,
};

export type Notazione = 'per-lato' | 'totale';

const Q = 4;                                       // quarti di kg
const u = (kg: number): number => Math.round(kg * Q);

export function notazioneDi(ex: Pick<EsercizioPiatto, 'doppio'>): Notazione {
  return ex.doppio === 'lato' ? 'per-lato' : 'totale';
}

/** per-lato: il valore è già il lato · totale: (valore − base) / 2, negativo se il bilanciere da solo pesa di più. */
export function latoDaValore(valore: number, base: number, n: Notazione): number {
  return n === 'per-lato' ? valore : (valore - base) / 2;
}

/** Inverso di latoDaValore. */
export function valoreDaLato(lato: number, base: number, n: Notazione): number {
  return n === 'per-lato' ? lato : totaleSollevato(lato, base);
}

/** base + 2·lato, solo informativo; arrotondato al centesimo per i lati non multipli di 0,25. */
export function totaleSollevato(lato: number, base: number): number {
  return Math.round((base + 2 * lato) * 100) / 100;
}

export interface EsitoDischi {
  esatto: boolean; dischi: number[]; lato: number | null; obiettivo: number;
  sotto: { dischi: number[]; lato: number } | null; sopra: { dischi: number[]; lato: number } | null;
  scartoArrotondamento: number;
}

/**
 * Zaino limitato a programmazione dinamica (bp-3 §10.3) sulle unità 0..lim: per ogni somma si tiene la combinazione
 * con MENO dischi e, a parità, con più dischi pesanti (ordine lessicografico dal più pesante). Il greedy di StrongLifts
 * sbaglia con un inventario limitato (30 con una coppia da 25 e due da 15 → 15 + 15). Uscita dal più pesante
 * (IPF §2.3 punto 7, «heavier discs innermost»). Non esatto: `sotto` = la somma raggiungibile più alta ≤ obiettivo
 * (null se è 0), `sopra` = la più bassa ≥ obiettivo.
 */
export function calcolaDischi(caricoLato: number, inventario: Readonly<Record<string, number>>): EsitoDischi {
  const tagli = Object.entries(inventario)
    .map(([kg, pezzi]) => ({ u: u(Number(kg)), coppie: Math.floor(Math.max(0, pezzi) / 2) }))
    .filter((t) => t.u > 0 && t.coppie > 0)
    .sort((a, b) => b.u - a.u);
  const obiettivo = u(caricoLato);
  const scartoArrotondamento = +(caricoLato - obiettivo / Q).toFixed(4);
  if (obiettivo <= 0) {
    return { esatto: obiettivo === 0, dischi: [], lato: obiettivo === 0 ? 0 : null, obiettivo: caricoLato,
      sotto: null, sopra: null, scartoArrotondamento };
  }
  const tot = tagli.reduce((s, t) => s + t.u * t.coppie, 0);
  const lim = Math.min(tot, obiettivo + tagli.reduce((m, t) => Math.max(m, t.u), 0));
  const n = (c: readonly number[]): number => c.reduce((a, b) => a + b, 0);
  const meglio = (a: readonly number[], b: readonly number[] | null): boolean => {
    if (!b) return true;
    const na = n(a), nb = n(b);
    if (na !== nb) return na < nb;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return (a[i] ?? 0) > (b[i] ?? 0);
    return false;
  };
  let migliore: (number[] | null)[] = new Array<number[] | null>(lim + 1).fill(null);
  migliore[0] = tagli.map(() => 0);
  tagli.forEach((t, i) => {
    const nuovo = migliore.slice();
    for (let s = 0; s <= lim; s++) {
      const base = migliore[s];
      if (!base) continue;
      for (let k = 1; k <= t.coppie && s + k * t.u <= lim; k++) {
        const c = base.slice();
        c[i] = (c[i] ?? 0) + k;
        const v = s + k * t.u;
        if (meglio(c, nuovo[v] ?? null)) nuovo[v] = c;
      }
    }
    migliore = nuovo;
  });
  const lista = (c: readonly number[]): number[] => c.flatMap((k, i) => new Array<number>(k).fill((tagli[i]?.u ?? 0) / Q));
  const sol = (s: number): { dischi: number[]; lato: number } => ({ dischi: lista(migliore[s] ?? []), lato: s / Q });
  if (obiettivo <= lim && migliore[obiettivo]) {
    return { esatto: true, ...sol(obiettivo), obiettivo: caricoLato, sotto: null, sopra: null, scartoArrotondamento };
  }
  let giu = Math.min(obiettivo, lim);
  while (giu > 0 && !migliore[giu]) giu--;
  let su = obiettivo;
  while (su <= lim && !migliore[su]) su++;
  return { esatto: false, dischi: [], lato: null, obiettivo: caricoLato,
    sotto: giu > 0 ? sol(giu) : null, sopra: su <= lim ? sol(su) : null, scartoArrotondamento };
}

/** C-38, calcolo inverso (modalità «Componi», bp-3 §10.3/§10.5): dischi di UN lato (kg, dal più pesante) → valore da
 *  scrivere nella notazione dell'esercizio e totale sollevato. Per lato: valore = Σ dischi; totale: valore = base +
 *  2·Σ dischi. totale = base + 2·Σ dischi in entrambi i casi. Unità di 0,25 kg, mai virgola mobile accumulata. */
export function pesoDaDischi(dischiLato: readonly number[], base: number, n: Notazione): { valore: number; totale: number } {
  const lato = dischiLato.reduce((s, kg) => s + u(kg), 0);
  const totale = (u(base) + 2 * lato) / Q;
  return { valore: n === 'per-lato' ? lato / Q : totale, totale };
}

/** bp-3 §10.2: asta EZ dall'attrezzo; un bilanciere dichiarato → olimpico; un «per lato» senza asta né bilanciere è una
 *  macchina a dischi (hack squat: slitta non contata); altrimenti il bilanciere olimpico. */
export function attrezzoPredefinito(ex: EsercizioPiatto): IdAttrezzoDischi {
  if (/asta ez/i.test(ex.attrezzo)) return 'asta-ez';
  if (/bilanciere/i.test(ex.attrezzo)) return 'bilanciere-20';
  return ex.doppio === 'lato' ? 'macchina' : 'bilanciere-20';
}
