/* Colore stabile per esercizio (INV-085, r.1694–1695): stessa funzione di hash e stesso ordine della 1.0. */

export const PALETTE = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'] as const;

/** h = (h·31 + charCode) >>> 0 su tutti i caratteri, poi h % 8. */
export function indiceColore(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % PALETTE.length;
}

/** 'var(--cN)', la stessa stringa della 1.0. */
export function colorEx(id: string): string {
  return 'var(' + (PALETTE[indiceColore(id)] ?? PALETTE[0]) + ')';
}
