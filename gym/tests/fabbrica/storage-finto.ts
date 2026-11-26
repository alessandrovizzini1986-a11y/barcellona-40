/* Storage in memoria (localStorage finto) con spie sulle chiamate e quota simulabile (contratto §1.2, §7.2). */

export interface ChiamataStorage {
  readonly metodo: 'getItem' | 'setItem' | 'removeItem' | 'clear' | 'key';
  readonly chiave?: string;
  readonly valore?: string;
}

export interface StorageFinto extends Storage {
  /** Ogni chiamata, in ordine. */
  readonly chiamate: ChiamataStorage[];
  /** Copia del contenuto attuale. */
  dati(): Record<string, string>;
  /** Limite in caratteri (chiavi + valori, come conta il browser in UTF-16); null = nessun limite. Oltre: setItem lancia
   *  DOMException 'QuotaExceededError' e non cambia nulla. */
  impostaQuota(caratteri: number | null): void;
}

export function creaStorageFinto(iniziale: Record<string, string> = {}, opz: { quota?: number | null } = {}): StorageFinto {
  const mappa = new Map<string, string>(Object.entries(iniziale));
  const chiamate: ChiamataStorage[] = [];
  let quota = opz.quota ?? null;
  const occupato = (senza: string): number => {
    let n = 0;
    for (const [k, v] of mappa) if (k !== senza) n += k.length + v.length;
    return n;
  };
  return {
    chiamate,
    get length() { return mappa.size; },
    key(i: number): string | null {
      chiamate.push({ metodo: 'key' });
      return [...mappa.keys()][i] ?? null;
    },
    getItem(chiave: string): string | null {
      chiamate.push({ metodo: 'getItem', chiave });
      return mappa.get(String(chiave)) ?? null;
    },
    setItem(chiave: string, valore: string): void {
      const k = String(chiave), v = String(valore);
      chiamate.push({ metodo: 'setItem', chiave: k, valore: v });
      if (quota !== null && occupato(k) + k.length + v.length > quota) {
        // conta solo il name, come nel codice che lo riconosce; il testo è nostro, non quello di un browser
        throw new DOMException("Quota superata scrivendo '" + k + "'.", 'QuotaExceededError');
      }
      mappa.set(k, v);
    },
    removeItem(chiave: string): void {
      chiamate.push({ metodo: 'removeItem', chiave });
      mappa.delete(String(chiave));
    },
    clear(): void {
      chiamate.push({ metodo: 'clear' });
      mappa.clear();
    },
    dati: () => Object.fromEntries(mappa),
    impostaQuota: (caratteri) => { quota = caratteri; },
  };
}
