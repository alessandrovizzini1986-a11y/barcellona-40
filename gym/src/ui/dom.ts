/* DOM sicuro (contratto §3.9, §5.1, INV-225): escape di ogni valore dinamico, template `html`, selettori, delega sugli
   host con [data-a] (come r.2376–2503), preferenza «riduci movimento». Nessuno stato. */

const ENTITA: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** r.1055: `String(s ?? '')` con & < > " ' sostituiti. */
export function esc(s: unknown): string {
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- come r.1055: qualunque valore diventa testo
  return String(s ?? '').replace(/[&<>"']/g, (c) => ENTITA[c] ?? c);
}

/** Frammento HTML già sicuro (render annidati, SVG): il tag `html` lo inserisce così com'è. */
export interface Grezzo { readonly grezzo: string }

export function grezzo(s: string): Grezzo {
  return { grezzo: s };
}

function eGrezzo(v: unknown): v is Grezzo {
  return typeof v === 'object' && v !== null && typeof (v as { grezzo?: unknown }).grezzo === 'string';
}

function valore(v: unknown): string {
  if (eGrezzo(v)) return v.grezzo;
  if (Array.isArray(v)) return v.map(valore).join('');
  return esc(v);
}

/** Template sicuro: ogni ${valore} passa da esc() salvo i Grezzo e gli array di Grezzo (uniti senza separatore).
 *  null e undefined diventano ''. */
export function html(parti: TemplateStringsArray, ...valori: unknown[]): Grezzo {
  let s = parti[0] ?? '';
  for (let i = 0; i < valori.length; i++) s += valore(valori[i]) + (parti[i + 1] ?? '');
  return { grezzo: s };
}

export function $<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(sel);
}

export function $$<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(sel));
}

/** Delega sugli elementi [data-a] dentro host: un solo ascoltatore. `toggle` di <details> non risale, quindi si ascolta
 *  in cattura. Restituisce la funzione che lo toglie. */
export function delega(host: HTMLElement, tipo: 'click' | 'input' | 'change' | 'toggle',
  gestore: (azione: string, el: HTMLElement, e: Event) => void): () => void {
  const cattura = tipo === 'toggle';
  const ascolta = (e: Event): void => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const el = t.closest<HTMLElement>('[data-a]');
    if (!el || !host.contains(el)) return;
    const azione = el.dataset['a'];
    if (azione) gestore(azione, el, e);
  };
  host.addEventListener(tipo, ascolta, cattura);
  return () => { host.removeEventListener(tipo, ascolta, cattura); };
}

/** prefers-reduced-motion: reduce (r.1739, r.1755, r.3468). Senza matchMedia → false. */
export function riduciMovimento(win: Window = window): boolean {
  return typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
