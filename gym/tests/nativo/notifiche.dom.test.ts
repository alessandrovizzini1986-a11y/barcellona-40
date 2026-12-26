// Il permesso delle notifiche nell'app Android: il foglio arriva alla prima partenza di un recupero col permesso che
// manca, un attimo dopo e solo se lo schermo è libero; «Attiva» chiede il permesso al guscio e l'esito torna come evento;
// dopo una proposta, per due settimane non se ne riparla. Ponte finto, storage finto, attese a comando.
import { beforeEach, describe, expect, it } from 'vitest';
import { ATTESA_MS, RIPROPONI_MS, T_NOTIFICHE, creaNotificheNative } from '../../src/app/notifiche-nativo.ts';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { EVENTO_NATIVO, creaPonte } from '../../src/nativo/ponte.ts';
import { installaPonteFinto, type PonteFinto } from '../fabbrica/ponte-finto.ts';
import { creaStorageFinto, type StorageFinto } from '../fabbrica/storage-finto.ts';

const T0 = new Date('2026-12-28T18:00:00+01:00').getTime();
let host: HTMLElement;
let finto: PonteFinto;
let storage: StorageFinto;
let ora: number;
let libero: boolean;
let attese: { f: () => void; ms: number }[];
let toast: [string, string | undefined][];
let n: ReturnType<typeof creaNotificheNative>;
let cambi: number;
let create = 0;

function crea(o: { notifiche?: boolean; iniziale?: Record<string, string>; storage?: null } = {}): void {
  finto = installaPonteFinto({ risposte: { permessi: { ok: true, notifiche: o.notifiche ?? false, svegliaEsatta: true } } }, window);
  storage = creaStorageFinto(o.iniziale ?? {});
  // ogni caso ne crea una sulla stessa finestra, e quelle di prima restano in ascolto: conta solo l'ultima
  const mia = ++create;
  n = creaNotificheNative({
    ponte: creaPonte(window), host, storage: o.storage === null ? null : storage, ora: () => ora, libero: () => libero,
    pianifica: (f, ms) => { attese.push({ f, ms }); }, toast: (t, s) => { toast.push([t, s]); }, suCambio: () => { if (mia === create) cambi++; },
  });
}
const scadi = (): void => { for (const a of attese.splice(0)) a.f(); };
const tipi = (): unknown[] => finto.messaggi.map((m) => m['tipo']);
const foglio = (): HTMLElement | null => host.querySelector<HTMLElement>('.sheet');
const tocca = (sel: string): void => { foglio()?.querySelector<HTMLElement>(sel)?.click(); };

beforeEach(() => {
  document.body.innerHTML = '<div id="sheetHost"></div>';
  host = document.getElementById('sheetHost') as HTMLElement;
  ora = T0;
  libero = true;
  attese = [];
  toast = [];
  cambi = 0;
});

describe('quando proporlo', () => {
  it('permesso che manca: il foglio arriva un attimo dopo la partenza del recupero, breve, con «Attiva» e «Non ora»', () => {
    crea();
    n.suRecupero();
    expect(tipi()).toEqual(['permessi']);
    expect(foglio()).toBeNull();
    expect(attese.map((a) => a.ms)).toEqual([ATTESA_MS]);
    scadi();
    expect(foglio()?.className).toBe('sheet f3 f3-recupero');
    expect(foglio()?.querySelector('h3')?.textContent).toBe('Ti avviso quando finisce il recupero');
    expect(foglio()?.querySelector('.f3-testo')?.textContent).toContain('Anche a schermo spento');
    expect([...(foglio()?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['Attiva', 'Non ora']);
    expect(storage.getItem(CHIAVI_LS.notificheApp)).toBe(String(T0));
  });
  it('permesso già dato: nessun foglio, e per questa apertura dell\'app non lo si richiede più al guscio', () => {
    crea({ notifiche: true });
    n.suRecupero();
    n.suRecupero();
    expect(tipi()).toEqual(['permessi']);
    expect(attese).toEqual([]);
    expect(storage.getItem(CHIAVI_LS.notificheApp)).toBeNull();
  });
  it('schermo occupato (un foglio, il cassetto, il tour, o il recupero già finito): niente foglio; si riprova al recupero dopo', () => {
    crea();
    libero = false;
    n.suRecupero();
    scadi();
    expect(foglio()).toBeNull();
    expect(storage.getItem(CHIAVI_LS.notificheApp)).toBeNull();
    libero = true;
    n.suRecupero();
    scadi();
    expect(foglio()).not.toBeNull();
    expect(tipi()).toEqual(['permessi', 'permessi']);
  });
  it('un recupero che parte mentre il foglio sta per arrivare, o è già stato proposto, non ne apre un altro', () => {
    crea();
    n.suRecupero();
    n.suRecupero();
    expect(attese).toHaveLength(1);
    scadi();
    tocca('[data-close]');
    n.suRecupero();
    expect(attese).toEqual([]);
    expect(tipi()).toEqual(['permessi']);
  });
  it('il guscio non sa dire dei permessi (risposta senza il campo, o ponte rotto): nessun foglio', () => {
    crea();
    finto.risposte['permessi'] = { ok: true };
    n.suRecupero();
    finto.risposte['permessi'] = { ok: false, errore: 'interno' };
    n.suRecupero();
    expect(attese).toEqual([]);
  });
});

describe('la scelta resta sul telefono', () => {
  it('«Non ora» (o il foglio chiuso in un altro modo): per due settimane non si chiede nemmeno al guscio', () => {
    crea();
    n.suRecupero();
    scadi();
    tocca('[data-close]');
    expect(foglio()).toBeNull();
    expect(tipi()).toEqual(['permessi']);

    // un altro avvio dell'app, dieci giorni dopo: silenzio
    ora = T0 + 10 * 86_400_000;
    crea({ iniziale: storage.dati() });
    n.suRecupero();
    expect(tipi()).toEqual([]);
    expect(attese).toEqual([]);

    // passate le due settimane, col permesso che manca ancora: lo si ripropone, e la data si aggiorna
    ora = T0 + RIPROPONI_MS + 1;
    crea({ iniziale: storage.dati() });
    n.suRecupero();
    scadi();
    expect(foglio()).not.toBeNull();
    expect(storage.getItem(CHIAVI_LS.notificheApp)).toBe(String(ora));
  });
  it('senza localStorage: una proposta per apertura dell\'app, e nessun errore', () => {
    crea({ storage: null });
    n.suRecupero();
    scadi();
    expect(foglio()).not.toBeNull();
    tocca('[data-close]');
    n.suRecupero();
    expect(attese).toEqual([]);
  });
  it('una data illeggibile vale come «mai proposto»', () => {
    crea({ iniziale: { [CHIAVI_LS.notificheApp]: 'ieri' } });
    n.suRecupero();
    expect(attese).toHaveLength(1);
  });
});

describe('«Attiva»', () => {
  const esito = (notifiche: boolean): void => {
    window.dispatchEvent(new CustomEvent(EVENTO_NATIVO, { detail: { tipo: 'permessi', notifiche, svegliaEsatta: true } }));
  };
  it('chiede il permesso al guscio e chiude il foglio; concesso → lo dice', () => {
    crea();
    n.suRecupero();
    scadi();
    tocca('[data-a="notifiche-attiva"]');
    expect(foglio()).toBeNull();
    expect(tipi()).toEqual(['permessi', 'chiedi-notifiche']);
    expect(toast).toEqual([]);
    esito(true);
    expect(toast).toEqual([[T_NOTIFICHE.attive, 'good']]);
    esito(true);                                                    // un secondo evento (un rientro nell'app) non ripete il messaggio
    expect(toast).toHaveLength(1);
  });
  it('negato: dice dove si riattivano, senza insistere', () => {
    crea();
    n.suRecupero();
    scadi();
    tocca('[data-a="notifiche-attiva"]');
    esito(false);
    expect(toast).toEqual([[T_NOTIFICHE.negate, 'warn']]);
    n.suRecupero();
    expect(attese).toEqual([]);
  });
});

describe('lo stato del permesso, per il pannello «Schermo»', () => {
  const esito = (notifiche: boolean): void => {
    window.dispatchEvent(new CustomEvent(EVENTO_NATIVO, { detail: { tipo: 'permessi', notifiche, svegliaEsatta: true } }));
  };
  it('attive() lo chiede al guscio la prima volta e poi lo ricorda; nessun messaggio prima che serva', () => {
    crea();
    expect(tipi()).toEqual([]);
    expect(n.attive()).toBe(false);
    expect(n.attive()).toBe(false);
    expect(tipi()).toEqual(['permessi']);
    expect(cambi).toBe(0);                                          // lo sta leggendo chi disegna: niente ridisegno
  });
  it('cambia con l\'evento «permessi», col rientro (rileggi) e a ogni recupero; chi lo mostra viene avvisato solo se cambia', () => {
    crea();
    n.rileggi();                                                    // nessuno l'ha ancora mostrato: non serve chiederlo
    expect(tipi()).toEqual([]);
    expect(n.attive()).toBe(false);
    esito(true);
    expect([n.attive(), cambi]).toEqual([true, 1]);
    esito(true);
    expect(cambi).toBe(1);
    finto.risposte['permessi'] = { ok: true, notifiche: false, svegliaEsatta: true };
    n.rileggi();                                                    // tolto dalle impostazioni di Android
    expect([n.attive(), cambi]).toEqual([false, 2]);
    expect(toast).toEqual([]);                                      // nessuno ha toccato «Attiva»: niente messaggi
  });
  it('chiedi() è la richiesta del foglio: l\'esito arriva con l\'evento e si dice una volta', () => {
    crea();
    n.chiedi();
    expect(tipi()).toEqual(['chiedi-notifiche']);
    esito(true);
    expect(toast).toEqual([[T_NOTIFICHE.attive, 'good']]);
    expect(n.attive()).toBe(true);
  });
  it('guscio che non lo sa dire: vale «attive», senza allarmi a vuoto', () => {
    crea();
    finto.risposte['permessi'] = { ok: false, errore: 'interno' };
    expect(n.attive()).toBe(true);
    finto.risposte['chiedi-notifiche'] = { ok: false, errore: 'interno' };
    n.chiedi();
    esito(false);                                                   // un evento che nessuno ha chiesto: lo stato sì, il messaggio no
    expect(n.attive()).toBe(false);
    expect(toast).toEqual([]);
  });
});
