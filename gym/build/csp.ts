/* Intestazioni di sicurezza via <meta>, solo in build (bp-5 §8.7, D-35): CSP che non lascia uscire chiave e dati verso
   altre origini (img-src 'self'; connect-src 'self' più api.github.com, 22/12: l'archivio cifrato per Stefano) e referrer no-referrer. Il dev server non cambia (apply: 'build').
   'unsafe-inline' solo per gli stili: i template usano attributi style="" (r.1745, r.1760). Nessuno script inline: la
   sentinella è un file. frame-ancestors non funziona in <meta> e GitHub Pages non permette intestazioni: accettato. */
import type { Plugin } from 'vite';

export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
  + "font-src 'self' data:; connect-src 'self' https://api.github.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; "
  + "form-action 'none'";

const META_CSP = '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">';
const META_REFERRER = '<meta name="referrer" content="no-referrer">';

/** Pura: inserisce i due <meta> subito dopo il <meta charset> (deve restare nei primi 1024 byte), altrimenti in testa a
 *  <head>. Quelli già presenti non si duplicano. */
export function aggiungiIntestazioni(html: string): string {
  const nuovi = [
    /http-equiv=["']Content-Security-Policy["']/i.test(html) ? '' : META_CSP,
    /<meta[^>]+name=["']referrer["']/i.test(html) ? '' : META_REFERRER,
  ].filter(Boolean).join('');
  if (!nuovi) return html;
  const charset = /<meta[^>]*charset[^>]*>/i.exec(html);
  if (charset) {
    const fine = charset.index + charset[0].length;
    return html.slice(0, fine) + nuovi + html.slice(fine);
  }
  const head = /<head[^>]*>/i.exec(html);
  if (head) {
    const fine = head.index + head[0].length;
    return html.slice(0, fine) + nuovi + html.slice(fine);
  }
  return nuovi + html;
}

export function cspIronHorse(): Plugin {
  return {
    name: 'ironhorse-csp',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => aggiungiIntestazioni(html) },
  };
}
