/* base64url senza padding (RFC 4648 §5), canonico, senza dipendenze (bp-5 §4.1, §4.3). Gira uguale nel browser e in
   Node 22, che non ha Uint8Array.prototype.toBase64 (R9). Nessun import: il modulo crypto/ gira anche negli script. */

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALORI: Readonly<Record<string, number>> = Object.fromEntries([...ALFABETO].map((c, i) => [c, i]));

const car = (n: number): string => ALFABETO.charAt(n & 63);

export function aBase64url(b: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < b.length; i += 3) {
    const n = ((b[i] ?? 0) << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += car(n >> 18) + car(n >> 12) + car(n >> 6) + car(n);
  }
  const resto = b.length - i;
  if (resto === 1) {
    const n = (b[i] ?? 0) << 16;
    out += car(n >> 18) + car(n >> 12);
  } else if (resto === 2) {
    const n = ((b[i] ?? 0) << 16) | ((b[i + 1] ?? 0) << 8);
    out += car(n >> 18) + car(n >> 12) + car(n >> 6);
  }
  return out;
}

/** Lancia RangeError per caratteri fuori alfabeto (anche '=', '+', '/'), lunghezza % 4 === 1, bit avanzati non zero
 *  (forma non canonica: due stringhe diverse per gli stessi byte non sono ammesse). */
export function daBase64url(s: string): Uint8Array<ArrayBuffer> {
  if (s.length % 4 === 1) throw new RangeError('base64url: lunghezza impossibile');
  const out = new Uint8Array(new ArrayBuffer(Math.floor((s.length * 3) / 4)));
  let bit = 0, acc = 0, j = 0;
  for (const c of s) {
    const v = VALORI[c];
    if (v === undefined) throw new RangeError('base64url: carattere non valido');
    acc = ((acc << 6) | v) & 0xffff;
    bit += 6;
    if (bit >= 8) {
      bit -= 8;
      out[j++] = (acc >> bit) & 0xff;
    }
  }
  if ((acc & ((1 << bit) - 1)) !== 0) throw new RangeError('base64url: forma non canonica');
  return out;
}
