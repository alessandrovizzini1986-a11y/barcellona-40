/* CacheStorage in memoria per i test della logica del SW (bp-2 §15.1 helpers/cache-finta). Le risposte si salvano come
   byte + intestazioni: put() consuma il corpo come il browser, match() restituisce ogni volta una risposta nuova. */

interface Salvata { corpo: ArrayBuffer; status: number; statusText: string; headers: [string, string][] }

const chiaveDi = (r: RequestInfo | URL): string => (typeof r === 'string' ? r : r instanceof URL ? r.href : r.url);

export class CacheFinta {
  readonly voci = new Map<string, Salvata>();
  /** true: put() lancia QuotaExceededError (quota piena). */
  piena = false;

  match(r: RequestInfo | URL): Promise<Response | undefined> {
    const v = this.voci.get(chiaveDi(r));
    if (!v) return Promise.resolve(undefined);
    return Promise.resolve(new Response(v.corpo.slice(0), { status: v.status, statusText: v.statusText, headers: v.headers }));
  }

  async put(r: RequestInfo | URL, risposta: Response): Promise<void> {
    if (this.piena) throw new DOMException('Quota piena (test)', 'QuotaExceededError');
    const corpo = await risposta.arrayBuffer();
    this.voci.set(chiaveDi(r), { corpo, status: risposta.status, statusText: risposta.statusText, headers: [...risposta.headers] });
  }

  delete(r: RequestInfo | URL): Promise<boolean> {
    return Promise.resolve(this.voci.delete(chiaveDi(r)));
  }

  keys(): Promise<Request[]> {
    return Promise.resolve([...this.voci.keys()].map((k) => new Request(k)));
  }

  /** Mette una risposta senza passare da put() (stato iniziale dei test). */
  semina(url: string, corpo: string, headers: Record<string, string> = {}, status = 200): void {
    this.voci.set(url, { corpo: new TextEncoder().encode(corpo).buffer, status, statusText: '', headers: Object.entries(headers) });
  }
}

export class CacheStorageFinta {
  readonly cache = new Map<string, CacheFinta>();

  open(nome: string): Promise<CacheFinta> {
    let c = this.cache.get(nome);
    if (!c) {
      c = new CacheFinta();
      this.cache.set(nome, c);
    }
    return Promise.resolve(c);
  }

  keys(): Promise<string[]> {
    return Promise.resolve([...this.cache.keys()]);
  }

  delete(nome: string): Promise<boolean> {
    return Promise.resolve(this.cache.delete(nome));
  }

  has(nome: string): Promise<boolean> {
    return Promise.resolve(this.cache.has(nome));
  }

  /** Tutte le chiavi di tutte le cache (per controllare che non ci siano query o frammenti). */
  tutteLeChiavi(): string[] {
    return [...this.cache.values()].flatMap((c) => [...c.voci.keys()]);
  }

  comeCacheStorage(): CacheStorage {
    return this as unknown as CacheStorage;
  }
}
