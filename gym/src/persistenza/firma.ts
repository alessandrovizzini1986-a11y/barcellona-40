/* FNV-1a a 32 bit (bp-1 §10.2): firma di un testo, 8 cifre esadecimali. Non è crittografica: serve a riconoscere
   copie uguali (anello) e mirror riscritti da altri (marca). */
export function fnv1a(testo: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < testo.length; i++) {
    h ^= testo.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
