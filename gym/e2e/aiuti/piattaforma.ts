/* Piattaforma finta per gli E2E (contratto §7.4; bp-2 §15.2 stub-piattaforma, bp-5 §9.6 piattaformaFinta), via
   addInitScript: visibilità comandabile, wake lock finto, spie su vibrate, speechSynthesis, share, clipboard, print.
   Il registro sta in window.__ihPiattaforma e si legge con registroPiattaforma(). */
import type { Page } from '@playwright/test';

export interface RegistroPiattaforma {
  visibilita: 'visible' | 'hidden';
  vibrazioni: (number | number[])[];
  parlato: string[];
  wakeLock: { richieste: number; rilasci: number; attivi: number };
  condivisioni: { titolo: string | null; testo: string | null; url: string | null; file: string[] }[];
  appunti: string | null;
  stampe: number;
}

export interface OpzioniPiattaforma {
  /** true: navigator.share/canShare spiati (risolvono); false (predefinito): rimossi, così si scarica sempre. */
  share?: boolean;
  /** true (predefinito): appunti finti in memoria; false: writeText/readText rifiutano (NotAllowedError). */
  clipboard?: boolean;
  /** true (predefinito): navigator.wakeLock finto; false: rimosso (stato «non-supportato»). */
  wakeLock?: boolean;
}

export async function piattaformaFinta(page: Page, o: OpzioniPiattaforma = {}): Promise<void> {
  await page.addInitScript((opz) => {
    const reg: RegistroPiattaforma = {
      visibilita: 'visible', vibrazioni: [], parlato: [], wakeLock: { richieste: 0, rilasci: 0, attivi: 0 },
      condivisioni: [], appunti: null, stampe: 0,
    };
    (window as unknown as { __ihPiattaforma: RegistroPiattaforma }).__ihPiattaforma = reg;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => reg.visibilita });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => reg.visibilita === 'hidden' });
    const nav = navigator as unknown as Record<string, unknown>;
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true, value: (p: number | number[]) => { reg.vibrazioni.push(p); return true; },
    });
    const proto = Navigator.prototype as unknown as Record<string, unknown>;
    if (opz.wakeLock === false) delete proto.wakeLock;
    else {
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: (tipo: string) => {
            reg.wakeLock.richieste++;
            reg.wakeLock.attivi++;
            const ascolti: (() => void)[] = [];
            let rilasciato = false;
            return Promise.resolve({
              type: tipo,
              get released() { return rilasciato; },
              release: () => {
                if (!rilasciato) { rilasciato = true; reg.wakeLock.rilasci++; reg.wakeLock.attivi--; for (const f of ascolti) f(); }
                return Promise.resolve();
              },
              addEventListener: (ev: string, f: () => void) => { if (ev === 'release') ascolti.push(f); },
              removeEventListener: () => undefined,
              onrelease: null,
            });
          },
        },
      });
    }
    if ('speechSynthesis' in window) {
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { reg.parlato.push(u.text); };
      speechSynthesis.cancel = () => undefined;
    }
    if (opz.share === true) {
      nav.canShare = () => true;
      nav.share = (d: ShareData) => {
        reg.condivisioni.push({ titolo: d.title ?? null, testo: d.text ?? null, url: d.url ?? null, file: (d.files ?? []).map((f) => f.name) });
        return Promise.resolve();
      };
    } else {
      delete proto.share;
      delete proto.canShare;
    }
    const negato = (): Promise<never> => Promise.reject(new DOMException('Appunti negati (test)', 'NotAllowedError'));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: opz.clipboard === false
        ? { writeText: negato, readText: negato }
        : {
          writeText: (t: string) => { reg.appunti = t; return Promise.resolve(); },
          readText: () => Promise.resolve(reg.appunti ?? ''),
        },
    });
    window.print = () => { reg.stampe++; };
  }, o);
}

/** Cambia la visibilità della pagina e invia visibilitychange (con pagehide/pageshow non si tocca nulla). */
export async function impostaVisibilita(page: Page, v: 'visible' | 'hidden'): Promise<void> {
  await page.evaluate((vis) => {
    (window as unknown as { __ihPiattaforma: RegistroPiattaforma }).__ihPiattaforma.visibilita = vis;
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
}

export async function registroPiattaforma(page: Page): Promise<RegistroPiattaforma> {
  return page.evaluate(() => (window as unknown as { __ihPiattaforma: RegistroPiattaforma }).__ihPiattaforma);
}
