/* Chiave del trainer e passphrase dei backup (bp-5 §4.3–§4.4). La chiave: 22 caratteri [A-Za-z0-9] = 22·log2(62)
   ≈ 131 bit, senza punteggiatura così WhatsApp e gli altri riconoscitori di link non la tagliano. Nessun import. */

const ALFA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const LUNGHEZZA_CHIAVE = 22;
export const RE_CHIAVE = /^[A-Za-z0-9]{22}$/;

/** Campionamento per rigetto: si accettano solo byte < 248 (= 4·62), così ogni carattere ha probabilità 1/62. */
export function generaChiave(casuale: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  let out = '';
  while (out.length < LUNGHEZZA_CHIAVE) {
    for (const x of casuale(32)) {
      if (x < 248 && out.length < LUNGHEZZA_CHIAVE) out += ALFA.charAt(x % 62);
    }
  }
  return out;
}

/** '#k=…&v=report' → '…'; senza k (o vuota) → null. */
export function chiaveDaFrammento(hash: string): string | null {
  const k = new URLSearchParams(hash.replace(/^#/, '')).get('k')?.trim();
  return k ? k : null;
}

/** Ciò che l'utente incolla: il link intero, il frammento, 'k=…' in un testo o la chiave nuda. Spazi e a capo interni
 *  si tolgono solo se senza di essi il risultato è una chiave valida (iOS a volte ne aggiunge incollando). Un link
 *  seguito dal resto del messaggio (WhatsApp copiato per intero, M-PQ-05): il frammento finisce al primo spazio. */
export function estraiChiave(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  let c: string | null;
  const i = t.indexOf('#');
  if (i >= 0) c = chiaveDaFrammento(t.slice(i));
  else c = /(?:^|[?&\s])k=([A-Za-z0-9]+)/.exec(t)?.[1] ?? t;
  if (c === null) return null;
  const compatta = c.replace(/\s+/g, '');
  if (compatta !== c && RE_CHIAVE.test(compatta)) return compatta;
  return i >= 0 ? (c.split(/\s/)[0] ?? c) : c;
}

/** …/gym/trainer.html#k=<chiave>[&v=report]. La base è la cartella dell'app, con o senza «/» finale (una pagina .html
 *  in coda vale la sua cartella); query e frammento della base si ignorano. */
export function linkTrainer(baseGym: string | URL, chiave: string, vista?: 'report'): string {
  const b = new URL(String(baseGym));
  b.search = '';
  b.hash = '';
  if (!b.pathname.endsWith('/')) {
    const ultimo = b.pathname.slice(b.pathname.lastIndexOf('/') + 1);
    if (ultimo.includes('.')) b.pathname = b.pathname.slice(0, b.pathname.length - ultimo.length);
    else b.pathname += '/';
  }
  const u = new URL('trainer.html', b);
  u.hash = 'k=' + chiave + (vista === 'report' ? '&v=report' : '');
  return u.href;
}

/** 'Ab3dEf6hIj9lMn2pQr5tUv' → 'Ab3d…tUv' per la UI. */
export function mascheraChiave(k: string): string {
  return k.length <= 8 ? '…' : k.slice(0, 4) + '…' + k.slice(-3);
}

export type ValutazionePassphrase = { ok: true; generata: boolean } | { ok: false; motivo: string };

/** Solo backup personali: la generata va sempre bene; una scelta a mano almeno 16 caratteri (NIST SP 800-132 App. A.1)
 *  e non un solo carattere ripetuto. Nessun misuratore di «forza». */
export function valutaPassphrase(p: string): ValutazionePassphrase {
  if (RE_CHIAVE.test(p)) return { ok: true, generata: true };
  const q = [...p.normalize('NFC').trim()];
  if (q.length < 16) return { ok: false, motivo: 'Almeno 16 caratteri: meglio usare quella generata' };
  if (new Set(q).size === 1) return { ok: false, motivo: 'Un solo carattere ripetuto non protegge: meglio usare quella generata' };
  return { ok: true, generata: false };
}
