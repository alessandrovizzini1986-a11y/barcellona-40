/* Gestore globale degli errori (bp-5 §8.2, INV-016): error, unhandledrejection, securitypolicyviolation con
   addEventListener (mai window.onerror =). Ogni evento diventa una voce di diagnostica; agli errori veri segue un toast
   generico, al massimo uno ogni 10 s. Nessun preventDefault: la console degli strumenti di sviluppo resta utile.
   errori/ non importa ui/testi.ts (§3.0): il testo è errore.globale di ui/testi.ts, ripetuto alla lettera. */
import type { EpochMs } from '../types.ts';
import { annota, tenta } from './diagnostica.ts';

const TESTO = 'Qualcosa non ha funzionato. I dati salvati sono al sicuro. (Dettagli: Impostazioni → Diagnostica)';
const PAUSA_TOAST_MS = 10_000;

const nome = (x: unknown): string =>
  typeof x === 'object' && x !== null && typeof (x as { name?: unknown }).name === 'string' ? (x as { name: string }).name : '';

/** Solo il nome del file: niente percorsi (e niente frammenti con la chiave) nella diagnostica. */
const base = (f: string): string => f.replace(/[?#].*$/, '').split('/').pop() ?? '';

export function installaGestoreGlobale(o: { avvisa: (testo: string) => void; finestra?: Window; adesso?: () => EpochMs }): () => void {
  const win = o.finestra ?? window;
  const adesso = o.adesso ?? Date.now;
  let ultimoToast = -Infinity;
  const avvisa = (): void => {
    const t = adesso();
    if (t - ultimoToast < PAUSA_TOAST_MS) return;
    ultimoToast = t;
    tenta('globale.avvisa', () => { o.avvisa(TESTO); }, 'errore');
  };

  const suErrore = (e: Event): void => {
    const ev = e as ErrorEvent;
    const messaggio = typeof ev.message === 'string' ? ev.message : '';
    if (messaggio === 'Script error.' && !ev.error) {
      annota('info', 'globale', messaggio);           // script di un'altra origine: con la CSP non dovrebbero esistere
      return;
    }
    if (/ResizeObserver loop/.test(messaggio)) {
      annota('debug', 'globale', messaggio);
      return;
    }
    annota('errore', 'globale', ev.error ?? messaggio, {
      file: base(typeof ev.filename === 'string' ? ev.filename : ''), riga: ev.lineno || 0, colonna: ev.colno || 0,
    });
    avvisa();
  };

  const suRifiuto = (e: Event): void => {
    const motivo: unknown = (e as PromiseRejectionEvent).reason;
    const n = nome(motivo);
    if (n === 'AbortError') { annota('debug', 'globale', motivo); return; }
    if (n === 'NotAllowedError') { annota('info', 'globale', motivo); return; }   // share, wake lock, voce senza gesto
    annota('errore', 'globale', motivo);
    avvisa();
  };

  const suViolazione = (e: Event): void => {
    const v = e as SecurityPolicyViolationEvent;
    annota('avviso', 'csp', 'violazione ' + String(v.violatedDirective), {
      direttiva: String(v.violatedDirective), bloccato: String(v.blockedURI),
    });
  };

  win.addEventListener('error', suErrore);
  win.addEventListener('unhandledrejection', suRifiuto);
  win.addEventListener('securitypolicyviolation', suViolazione);
  return () => {
    win.removeEventListener('error', suErrore);
    win.removeEventListener('unhandledrejection', suRifiuto);
    win.removeEventListener('securitypolicyviolation', suViolazione);
  };
}
