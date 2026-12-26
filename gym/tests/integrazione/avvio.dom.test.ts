// Avvio del proprietario (contratto §4.2; INV-013, INV-014, INV-215, INV-228; C-30, C-35): con IndexedDB finto
// (fake-indexeddb, nuovo per test) e il mirror della 1.0 seminato. Si disegna solo la vista Allenamento; giorno del
// boot; toast di ripresa dopo 700 ms; nessuna scrittura dopo apriArchivio (nemmeno col GPS silenzioso); tour dopo
// 900 ms al primo avvio (D-T4) e con «?»; data-ih-avvio = 'ok'; la versione del SW in diagnostica. Più toastAvvio e
// ripristinoAutomatico su servizi finti.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { avviaProtetto } from '../../src/errori/confine.ts';
import { testoDiagnostica } from '../../src/errori/diagnostica.ts';
import { versioneSW } from '../../src/pwa/registra.ts';
import type * as Registra from '../../src/pwa/registra.ts';
import { T } from '../../src/ui/dati/fogli.ts';
import { testo } from '../../src/ui/testi.ts';
import { TESTO_RICONCILIATE, avviaProprietario, ripristinoAutomatico, toastAvvio } from '../../src/app/avvio.ts';
import { creaServizi } from '../../src/app/servizi.ts';
import { installaPonteFinto } from '../fabbrica/ponte-finto.ts';
import { S, seduta, stato, statoV3 } from '../fabbrica/sintetico.ts';
import { archivioFinto, montaGuscio, toastMostrati } from './aiuti.ts';

// in happy-dom non c'è SW: versioneSW resta quella vera (null) tranne dove un test le fa rispondere una versione
vi.mock('../../src/pwa/registra.ts', async (originale) => {
  const vero = await originale<typeof Registra>();
  return { ...vero, versioneSW: vi.fn(vero.versioneSW) };
});

const ORA = new Date('2026-11-16T18:30:00+01:00');
const OGGI = '2026-11-16';

/** Una seduta chiusa di giovedì scorso e la seduta di oggi con due serie fatte (forma 1.0, come in gym_v1). */
function mirror(extra: Partial<Parameters<typeof statoV3>[1]> = {}): string {
  return JSON.stringify(statoV3([
    seduta({ id: '2026-11-12-a', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
    seduta({ id: OGGI + '-b', data: OGGI, scheda: 2, settimana: 6, giorno: 'A', chiusa: false, inizio: ORA.getTime() - 20 * 60_000,
      esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(null, null, false)] } }),
  ], extra));
}

let geo: { getCurrentPosition: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: ORA });
  localStorage.clear();
  montaGuscio();
  delete document.documentElement.dataset['ihAvvio'];
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: new IDBFactory() });
  geo = { getCurrentPosition: vi.fn((ok: PositionCallback) => { ok({ coords: { latitude: 45.07, longitude: 7.68 } } as GeolocationPosition); }) };
  Object.defineProperty(window.navigator, 'geolocation', { configurable: true, value: geo });
});
afterEach(() => {
  vi.useRealTimers();
  delete (window as { IronHorseNativo?: unknown }).IronHorseNativo;
});

describe('§4.2: avvio del proprietario', () => {
  it('solo la vista Allenamento, il giorno della seduta di oggi, il toast di ripresa dopo 700 ms (INV-014)', async () => {
    localStorage.setItem(CHIAVI_LS.dati, mirror());
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    await avviaProprietario();
    expect(document.querySelector('#workoutList article.ex')).not.toBeNull();
    expect(document.querySelector('#planList')).toBeNull();               // §4.6: le altre al primo mostra
    expect(document.querySelector('#sessList')).toBeNull();
    expect(document.querySelector('#reportBody')).toBeNull();
    expect(document.querySelector('#dayChips button.on')?.getAttribute('data-g')).toBe('A');   // INV-062
    expect(document.querySelector('#hiText')?.textContent).not.toBe('');
    expect(toastMostrati()).toEqual([]);
    await vi.waitFor(() => { expect(toastMostrati()).toEqual([testo('avvio.ripresa', { n: 2 })]); }, { timeout: 2000 });
  });

  it('nessuna scrittura dopo apriArchivio: disegno, timer, GPS silenzioso (C-30, C-35); il luogo si vede comunque', async () => {
    localStorage.setItem(CHIAVI_LS.dati, mirror({
      pref: { geo: true }, luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.07, lng: 7.68 }],
    }));
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    await avviaProprietario();
    const dopoAvvio = localStorage.getItem(CHIAVI_LS.dati);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);              // INV-215
    await vi.waitFor(() => { expect(document.querySelector('#placeName')?.textContent).toBe('Palestra Prova 1'); });
    await new Promise((ok) => { setTimeout(ok, 1100); });                  // toast, tutorial, commit eventuali
    expect(localStorage.getItem(CHIAVI_LS.dati)).toBe(dopoAvvio);
    const mir = JSON.parse(dopoAvvio ?? '{}') as { sessioni: { id: string; luogoId?: string }[] };
    expect(mir.sessioni.map((x) => x.id)).toEqual(['2026-11-12-a', OGGI + '-b']);   // nessuna seduta nuova
    expect(mir.sessioni.every((x) => x.luogoId === undefined)).toBe(true);           // il silenzioso non scrive
  });

  it('primo avvio: il tour atleta parte da solo dopo 900 ms (D-T4); Salta segna tour_athlete_v2_done e gym_tut_v1 (D-T2); «?» lo riapre', async () => {
    await avviaProprietario();
    expect(document.querySelector('#tutHost .tut')).toBeNull();
    await vi.waitFor(() => { expect(document.querySelector('#tutHost .tut.pronto')).not.toBeNull(); }, { timeout: 3000 });
    expect(document.querySelector('#tutHost .tut-n')?.textContent).toBe('1 / 8');
    (document.querySelector('[data-a="tut-salta"]') as HTMLElement).click();
    expect(localStorage.getItem(CHIAVI_LS.tourAtleta)).toBe('1');
    expect(localStorage.getItem(CHIAVI_LS.tutorial)).toBe('1');
    expect(document.querySelector('#tutHost')?.childElementCount).toBe(0);
    (document.querySelector('#btnHelp') as HTMLElement).click();
    await vi.waitFor(() => { expect(document.querySelector('#tutHost .tut.pronto')).not.toBeNull(); }, { timeout: 3000 });
    (document.querySelector('[data-a="tut-salta"]') as HTMLElement).click();
    expect(document.querySelector('#tutHost')?.childElementCount).toBe(0);
  });

  it('D-T2: gym_tut_v1 della 1.0 da solo non decide più niente, il tour parte lo stesso; tour_athlete_v2_done sì', async () => {
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    await avviaProprietario();
    await vi.waitFor(() => { expect(document.querySelector('#tutHost .tut.pronto')).not.toBeNull(); }, { timeout: 3000 });
    (document.querySelector('[data-a="tut-salta"]') as HTMLElement).click();
    montaGuscio();
    await avviaProprietario();
    await new Promise((ok) => { setTimeout(ok, 1500); });
    expect(document.querySelector('#tutHost .tut')).toBeNull();
  });

  it('D-T4: con una seduta in corso con serie spuntate il tour non parte da solo', async () => {
    localStorage.setItem(CHIAVI_LS.dati, mirror());
    await avviaProprietario();
    await new Promise((ok) => { setTimeout(ok, 1500); });
    expect(document.querySelector('#tutHost .tut')).toBeNull();
    expect(localStorage.getItem(CHIAVI_LS.tourAtleta)).toBeNull();
  });

  it('CRITICA M3: col toast «copia di sicurezza» il tour non parte da solo (il velo lo coprirebbe): riprova al prossimo avvio', async () => {
    localStorage.setItem(CHIAVI_LS.dati, '{rotto');
    localStorage.setItem(CHIAVI_LS.bak, JSON.stringify(statoV3([seduta({ id: '2026-11-12-a', data: '2026-11-12', scheda: 2,
      settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } })])));
    await avviaProprietario();
    await vi.waitFor(() => { expect(toastMostrati()).toContain(testo('avvio.copiaSicurezza')); }, { timeout: 2000 });
    await new Promise((ok) => { setTimeout(ok, 600); });
    expect(document.querySelector('#tutHost .tut')).toBeNull();
    expect(localStorage.getItem(CHIAVI_LS.tourAtleta)).toBeNull();
  });

  it('diagnostica: dopo la registrazione del SW la riga è «IronHorse 2.0 · <versione SW>», col nome una volta sola', async () => {
    vi.mocked(versioneSW).mockResolvedValueOnce('ab12cd34');
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    await avviaProprietario();
    await vi.waitFor(() => {
      expect(testoDiagnostica({ ua: 'prova', standalone: false, modalita: 'idb' }).split('\n')[0]).toBe('IronHorse 2.0 · ab12cd34');
    });
  });

  it('app Android, info() che all\'avvio risponde ancora «origine»: l\'avvio aspetta, e i Servizi nascono con gli adattatori nativi', async () => {
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    localStorage.setItem(CHIAVI_LS.benvenutoApp, '1');
    const f = installaPonteFinto({}, window);
    vi.spyOn(window, 'fetch').mockResolvedValue(new Response('', { status: 404 }));   // versione.json dell'app: mai la rete
    const buona = f.info();
    let riconosciuta = false;
    f.info = () => (riconosciuta ? buona : '{"ok":false,"errore":"origine"}');
    setTimeout(() => { riconosciuta = true; }, 250);                       // il guscio riconosce la pagina un attimo dopo
    await avviaProprietario();
    expect(riconosciuta).toBe(true);
    // la voce è quella del telefono (creaServizi ne chiede lo stato al guscio) e il timer è del guscio (chiede i permessi)
    expect(f.messaggi.map((m) => m['tipo'])).toEqual(expect.arrayContaining(['voce-stato', 'permessi']));
  });

  it('con avviaProtetto (main.ts): data-ih-avvio = ok; un errore prima del disegno → «errore» e schermata', async () => {
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    await avviaProtetto(avviaProprietario, { schermataErrore: () => undefined });
    expect(document.documentElement.dataset['ihAvvio']).toBe('ok');
    document.getElementById('testata')?.remove();                          // un host che manca: l'avvio si ferma
    const schermata = vi.fn();
    await avviaProtetto(avviaProprietario, { schermataErrore: schermata });
    expect(document.documentElement.dataset['ihAvvio']).toBe('errore');
    expect(schermata).toHaveBeenCalledTimes(1);
  });
});

describe('§4.2 punti 9 e 10 su servizi con archivio finto', () => {
  it('toastAvvio: copia di sicurezza dopo 900 ms, sedute riconciliate subito, ripresa dopo 700 ms', async () => {
    const a = archivioFinto({ stato: stato([seduta({ id: 'x', data: OGGI, scheda: 2, settimana: 6, giorno: 'A', chiusa: false,
      inizio: ORA.getTime() - 60_000, esercizi: { 'hack-squat': [S(10, 6)] } })]) });
    const s = creaServizi({ modo: 'proprietario', archivio: a, rapporto: null, doc: document, win: window });
    toastAvvio(s, { daCopiaDiSicurezza: true, riconciliate: 3 }, window);
    expect(toastMostrati()).toEqual([TESTO_RICONCILIATE.replace('{n}', '3')]);
    await vi.waitFor(() => { expect(toastMostrati()).toHaveLength(3); }, { timeout: 2000 });
    expect(toastMostrati()).toEqual([TESTO_RICONCILIATE.replace('{n}', '3'), testo('avvio.ripresa', { n: 1 }), testo('avvio.copiaSicurezza')]);
  });

  it('ripristinoAutomatico: mai con sedute chiuse con serie o dopo un azzeramento; senza chiave niente rete (C-29)', async () => {
    const f = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));
    vi.stubGlobal('fetch', f);
    const conChiuse = archivioFinto({ stato: stato([seduta({ id: 'c', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B',
      esercizi: { 'dip-assistiti': [S(-35, 6)] } })]) });
    expect(ripristinoAutomatico(creaServizi({ modo: 'proprietario', archivio: conChiuse, rapporto: null, doc: document, win: window }), window)).toBeNull();
    const azzerato = archivioFinto({ meta: { noAutoRipristino: true } });
    expect(ripristinoAutomatico(creaServizi({ modo: 'proprietario', archivio: azzerato, rapporto: null, doc: document, win: window }), window)).toBeNull();
    const vuoto = creaServizi({ modo: 'proprietario', archivio: archivioFinto(), rapporto: null, doc: document, win: window });
    await ripristinoAutomatico(vuoto, window);
    expect(f).not.toHaveBeenCalled();
    await vuoto.segreti.scrivi({ chiaveTrainer: 'ProvaIronHorse2026xyzQ' });
    await ripristinoAutomatico(vuoto, window);
    expect(f).toHaveBeenCalledTimes(2);   // 22/12: prima il repository dei dati, poi il sito
    expect(String((f.mock.calls.at(-1) as unknown[])[0])).toMatch(/storico\.enc\.json\?t=\d+$/);
    expect(toastMostrati()).toEqual([]);                                   // in automatico un 404 tace
    vi.unstubAllGlobals();
  });
});

describe('bp-5 §8.3: «Copia dettagli» della schermata «IronHorse non è partito» (main.ts)', () => {
  afterEach(() => { Reflect.deleteProperty(navigator, 'clipboard'); });

  /** main.ts gira all'import: moduli nuovi, Clipboard API finta, un host che manca (l'avvio si ferma), poi il tocco. */
  async function copiaDettagli(writeText: ((t: string) => Promise<void>) | null): Promise<HTMLElement> {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    document.getElementById('testata')?.remove();
    vi.resetModules();
    await import('../../src/main.ts');
    await vi.waitFor(() => { expect(document.documentElement.dataset['ihAvvio']).toBe('errore'); });
    const el = document.querySelector<HTMLElement>('.avvio-errore');
    if (!el) throw new Error('schermata d\'errore assente');
    el.querySelector<HTMLElement>('[data-a="avvio-copia"]')?.click();
    return el;
  }

  it.each([
    ['writeText rifiutato (NotAllowedError, WebView)', () => Promise.reject(new DOMException('negato', 'NotAllowedError'))],
    ['senza Clipboard API (contesto non sicuro)', null],
  ] as const)('%s: dettagli nel <pre> aperto e selezionato, con il toast di copia a mano', async (_caso, writeText) => {
    const el = await copiaDettagli(writeText);
    await vi.waitFor(() => { expect(toastMostrati()).toEqual([T.copiaNo]); });
    expect(el.querySelector('details')?.open).toBe(true);
    const pre = el.querySelector('pre')?.textContent ?? '';
    expect(pre).toContain('IronHorse 2.0');                                // la riga di testoDiagnostica
    expect(document.getSelection()?.toString()).toBe(pre);
  });

  it('copia riuscita: i dettagli negli appunti e il toast di conferma', async () => {
    const scritto = vi.fn<(t: string) => Promise<void>>(() => Promise.resolve());
    const el = await copiaDettagli(scritto);
    await vi.waitFor(() => { expect(toastMostrati()).toEqual([T.copiato]); });
    expect(scritto).toHaveBeenCalledTimes(1);
    expect(scritto.mock.calls[0]?.[0]).toContain('IronHorse 2.0');
    expect(el.querySelector('details')?.open).toBe(false);
  });
});
