// Schermo acceso (bp-2 §7, T-SC-01…06, C-15, C-16; INV-133, INV-134, N-06).
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS, COSTANTI } from '../../src/costanti.ts';
import { creaGestoreSchermo } from '../../src/schermo/gestore.ts';
import { leggiModalitaSchermo, serveSchermo } from '../../src/schermo/politica.ts';
import type { IngressoPolitica } from '../../src/schermo/politica.ts';
import { creaControlloSchermo } from '../../src/schermo/wakelock.ts';
import type { AllenamentoPerTimer, MotoreTimer } from '../../src/types.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

const BASE: IngressoPolitica = { modalita: 'seduta', trainer: false, timerAttivo: false, rtInCorsa: false, sedutaInCorso: true, msDaUltimoTocco: 0 };
const MIN = 60_000;

describe('T-SC-01 serveSchermo', () => {
  const s = (p: Partial<IngressoPolitica>): boolean => serveSchermo({ ...BASE, ...p });
  it('trainer e «mai» sempre spento, anche con un timer', () => {
    expect(s({ trainer: true, timerAttivo: true })).toBe(false);
    expect(s({ modalita: 'mai', timerAttivo: true, rtInCorsa: true })).toBe(false);
  });
  it('timer e RT accendono in ogni modalità diversa da «mai» (A1: anche il recupero)', () => {
    for (const modalita of ['seduta', 'timer'] as const) {
      expect(s({ modalita, sedutaInCorso: false, timerAttivo: true })).toBe(true);
      expect(s({ modalita, sedutaInCorso: false, rtInCorsa: true, msDaUltimoTocco: 60 * MIN })).toBe(true);
    }
  });
  it('seduta: acceso con una seduta in corso fino a 20 minuti senza tocchi (19:59 sì, 20:00 no)', () => {
    expect(s({ msDaUltimoTocco: 20 * MIN - 1000 })).toBe(true);
    expect(s({ msDaUltimoTocco: COSTANTI.inattivitaSchermoMs })).toBe(false);
    expect(s({ modalita: 'timer' })).toBe(false);
  });
  it('seduta fantasma o dimenticata (sedutaInCorso false) → spento', () => {
    expect(s({ sedutaInCorso: false })).toBe(false);
  });
  it('N-06: la pausa dell\'RT non spegne se c\'è un plank in corso', () => {
    expect(s({ modalita: 'timer', rtInCorsa: false, timerAttivo: true })).toBe(true);
  });
  it('leggiModalitaSchermo: default seduta', () => {
    expect(leggiModalitaSchermo(null)).toBe('seduta');
    expect(leggiModalitaSchermo('timer')).toBe('timer');
    expect(leggiModalitaSchermo('mai')).toBe('mai');
    expect(leggiModalitaSchermo('"timer"')).toBe('seduta');
    expect(leggiModalitaSchermo('acceso')).toBe('seduta');
  });
});

type Sent = EventTarget & { released: boolean; release(): Promise<void> };
function apiFinta() {
  const richieste: { ok: (s: Sent) => void; ko: (e: unknown) => void }[] = [];
  const sentinelle: Sent[] = [];
  let rilasci = 0;
  const nuova = (): Sent => {
    const t = new EventTarget() as Sent;
    Object.assign(t, {
      released: false,
      release: () => {
        if (!t.released) { (t as { released: boolean }).released = true; rilasci++; t.dispatchEvent(new Event('release')); }
        return Promise.resolve();
      },
    });
    sentinelle.push(t);
    return t;
  };
  return {
    api: { request: (): Promise<Sent> => new Promise<Sent>((ok, ko) => { richieste.push({ ok, ko }); }) },
    richieste, sentinelle, rilasci: () => rilasci,
    concedi: async (i = richieste.length - 1) => { richieste[i]?.ok(nuova()); await Promise.resolve(); await Promise.resolve(); },
    rifiuta: async (i = richieste.length - 1) => { richieste[i]?.ko(new DOMException('no', 'NotAllowedError')); await Promise.resolve(); await Promise.resolve(); },
  };
}
function docFinto() {
  const t = new EventTarget();
  const registrati: string[] = [];
  const vis: { visibilityState: DocumentVisibilityState } = { visibilityState: 'visible' };
  const doc = Object.assign(t, vis);
  const add = t.addEventListener.bind(t);
  doc.addEventListener = (tipo: string, f: EventListenerOrEventListenerObject | null, o?: boolean | AddEventListenerOptions) => {
    registrati.push(tipo);
    add(tipo, f, o);
  };
  return { doc, registrati, evento: (n: string) => { t.dispatchEvent(new Event(n)); } };
}

describe('controllo del lock (T-SC-02…06, C-15)', () => {
  it('C-15: registra solo click e keydown, mai visibilitychange né pageshow', () => {
    const d = docFinto();
    creaControlloSchermo({ api: apiFinta().api, doc: d.doc });
    expect(d.registrati.sort()).toEqual(['click', 'keydown']);
  });
  it('T-SC-02: imposta(true) da visibile → 1 richiesta; da nascosta → 0; doppio imposta(true) → 1 sola', async () => {
    const a = apiFinta();
    const d = docFinto();
    const c = creaControlloSchermo({ api: a.api, doc: d.doc });
    c.imposta(true);
    c.imposta(true);
    expect(a.richieste).toHaveLength(1);
    expect(c.stato()).toBe('richiesta');
    await a.concedi();
    expect(c.stato()).toBe('attivo');
    c.imposta(true);
    expect(a.richieste).toHaveLength(1);
    const n = apiFinta();
    const nd = docFinto();
    nd.doc.visibilityState = 'hidden';
    creaControlloSchermo({ api: n.api, doc: nd.doc }).imposta(true);
    expect(n.richieste).toHaveLength(0);
  });
  it('T-SC-03: richiesta rifiutata → serve-tocco; click → nuova richiesta; pointerdown → nessuna', async () => {
    const a = apiFinta();
    const d = docFinto();
    const c = creaControlloSchermo({ api: a.api, doc: d.doc });
    c.imposta(true);
    await a.rifiuta();
    expect(c.stato()).toBe('serve-tocco');
    d.evento('pointerdown');
    expect(a.richieste).toHaveLength(1);
    d.evento('click');
    expect(a.richieste).toHaveLength(2);
    await a.concedi();
    expect(c.stato()).toBe('attivo');
    d.evento('keydown');
    expect(a.richieste).toHaveLength(2);
  });
  it('T-SC-04: rilascio del sistema → libero; visibilitychange da solo non ritenta; imposta(true) (gestore.aggiorna al rientro) sì', async () => {
    const a = apiFinta();
    const d = docFinto();
    const c = creaControlloSchermo({ api: a.api, doc: d.doc });
    const stati: string[] = [];
    c.suCambio((s) => { stati.push(s); });
    c.imposta(true);
    await a.concedi();
    await a.sentinelle[0]?.release();
    expect(c.stato()).toBe('libero');
    d.evento('visibilitychange');
    expect(a.richieste).toHaveLength(1);
    c.imposta(true);
    expect(a.richieste).toHaveLength(2);
    expect(stati).toEqual(['richiesta', 'attivo', 'libero', 'richiesta']);
  });
  it('T-SC-05: imposta(false) durante una richiesta in volo → la sentinella arrivata si rilascia', async () => {
    const a = apiFinta();
    const c = creaControlloSchermo({ api: a.api, doc: docFinto().doc });
    c.imposta(true);
    c.imposta(false);
    await a.concedi();
    expect(a.rilasci()).toBe(1);
    expect(c.stato()).toBe('libero');
  });
  it('imposta(false) con il lock attivo lo rilascia; distruggi toglie gli ascoltatori', async () => {
    const a = apiFinta();
    const d = docFinto();
    const c = creaControlloSchermo({ api: a.api, doc: d.doc });
    c.imposta(true);
    await a.concedi();
    c.imposta(false);
    expect(a.rilasci()).toBe(1);
    c.imposta(true);
    await a.rifiuta();
    c.distruggi();
    d.evento('click');
    expect(a.richieste).toHaveLength(2);
  });
  it('T-SC-06: API assente → non-supportato, nessuna eccezione; request che lancia → serve-tocco', () => {
    const c = creaControlloSchermo({ api: null, doc: docFinto().doc });
    expect(() => { c.imposta(true); c.imposta(false); }).not.toThrow();
    expect(c.stato()).toBe('non-supportato');
    const r = creaControlloSchermo({ api: { request: () => { throw new Error('no'); } }, doc: docFinto().doc });
    r.imposta(true);
    expect(r.stato()).toBe('serve-tocco');
  });
});

describe('gestore dello schermo', () => {
  function banco(o: { modalita?: string; trainer?: boolean } = {}) {
    const orologio = creaOrologioFinto();
    const storage = creaStorageFinto(o.modalita ? { [CHIAVI_LS.schermo]: o.modalita } : {});
    const imposte: boolean[] = [];
    let timer = false, rt = false, seduta = true;
    const controllo = {
      imposta: (v: boolean) => { imposte.push(v); }, stato: () => 'libero' as const, suCambio: () => () => undefined, distruggi: () => undefined,
    };
    const g = creaGestoreSchermo({
      controllo, storage, trainer: o.trainer ?? false,
      motore: () => ({ attivo: () => timer }) as unknown as MotoreTimer,
      allenamento: () => ({ rtInCorsa: () => rt, sedutaInCorso: () => (seduta ? { id: 's', inizio: 0 } : null) }) as unknown as AllenamentoPerTimer,
      ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla,
    });
    return { g, orologio, storage, imposte, set: (x: { timer?: boolean; rt?: boolean; seduta?: boolean }) => {
      timer = x.timer ?? timer; rt = x.rt ?? rt; seduta = x.seduta ?? seduta;
    } };
  }
  it('modalità letta da gym_schermo_v1 (default seduta) e scritta da impostaModalita', () => {
    expect(banco().g.modalita()).toBe('seduta');
    const b = banco({ modalita: 'timer' });
    expect(b.g.modalita()).toBe('timer');
    b.g.impostaModalita('mai');
    expect(b.storage.getItem(CHIAVI_LS.schermo)).toBe('mai');
    expect(b.imposte.at(-1)).toBe(false);
  });
  it('20 minuti senza tocchi né timer → rilascio da solo; il primo tocco dopo → di nuovo acceso', () => {
    const b = banco();
    b.g.aggiorna();
    expect(b.imposte).toEqual([true]);
    b.orologio.avanza(10 * MIN);
    b.g.tocco();
    b.orologio.avanza(10 * MIN);                  // 20 min dall'avvio, 10 dall'ultimo tocco: ancora acceso
    expect(b.imposte.at(-1)).toBe(true);
    b.orologio.avanza(10 * MIN);
    expect(b.imposte.at(-1)).toBe(false);
    expect(b.orologio.pendenti()).toBe(0);
    b.g.tocco();
    expect(b.imposte.at(-1)).toBe(true);
  });
  it('N-06: con un plank in corso la pausa dell\'RT (aggiorna) non spegne', () => {
    const b = banco({ modalita: 'timer' });
    b.set({ timer: true, rt: true });
    b.g.aggiorna();
    b.set({ rt: false });
    b.g.aggiorna();
    expect(b.imposte).toEqual([true, true]);
  });
  it('vista trainer: mai acceso e nessun controllo d\'inattività', () => {
    const b = banco({ trainer: true });
    b.set({ timer: true });
    b.g.aggiorna();
    expect(b.imposte).toEqual([false]);
    expect(b.orologio.pendenti()).toBe(0);
  });
});
