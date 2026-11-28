// Vista trainer (contratto §3.14, §4.5; C-32, C-33; INV-008, INV-187, INV-192, INV-193): i servizi sono oggetti nulli
// dichiarati che non scrivono nulla; nessun servizio legge o scrive localStorage né apre IndexedDB; cassetto, Focus
// Bar, avviso perso e sezione Dati non sono montati; un Archivio nuovo si sostituisce dietro il getter senza ricaricare.
// Archivio vero in sola lettura (apriArchivio con idb e storage null), guscio vero di gym/index.html, dati sintetici.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Archivio, Stato } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { apriArchivio } from '../../src/persistenza/archivio.ts';
import { disegnaBannerTrainer } from '../../src/app/trainer.ts';
import { creaServizi, type ServiziApp } from '../../src/app/servizi.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { montaGuscio, toastMostrati } from './aiuti.ts';

const ORA = new Date('2026-11-20T18:00:00+01:00');

const pubblicato = (n: number): Stato => stato(Array.from({ length: n }, (_, i) => seduta({
  id: '2026-11-0' + String(i + 2) + '-t', data: '2026-11-0' + String(i + 2), scheda: 2, settimana: 4, giorno: i % 2 ? 'B' : 'A',
  esercizi: i % 2 ? { 'dip-assistiti': [S(-35, 6)] } : { 'hack-squat': [S(17.5, 6), S(17.5, 6)] },
})));

async function solaLettura(st: Stato): Promise<Archivio> {
  const { archivio } = await apriArchivio({
    idb: null, storage: null, catalogo, adesso: () => Date.now(), versioneApp: 'prova', schedaAttivaId: () => 2,
    persistenzaStorage: null, installata: false,
  }, { solaLettura: st });
  return archivio;
}

let s: ServiziApp;
/** Spie sui metodi dell'istanza localStorage (sessionStorage per la guardia d'aggiornamento è ammesso). In happy-dom
 *  localStorage è un Proxy che lega i metodi all'istanza al primo accesso: una spia su Storage.prototype non le vede. */
interface Spia { mock: { calls: unknown[] }; mockClear: () => void }
let ls: { set: Spia; get: Spia; rem: Spia };
const idbOpen = vi.fn();

/** §3.14: dopo le chiamate del caso, nessuna lettura o scrittura di localStorage e nessuna apertura di IndexedDB. */
function nienteStorage(): void {
  expect(ls.set.mock.calls.length).toBe(0);
  expect(ls.get.mock.calls.length).toBe(0);
  expect(ls.rem.mock.calls.length).toBe(0);
  expect(localStorage.length).toBe(0);                     // niente gym_voce, gym_timer, chiavi del trainer
  expect(idbOpen).not.toHaveBeenCalled();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'] });
  vi.setSystemTime(ORA);
  azzeraDiagnostica();
  localStorage.clear();
  montaGuscio();
  document.body.classList.add('trainer');
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: { open: idbOpen, deleteDatabase: idbOpen } });
  idbOpen.mockClear();
  ls = {
    set: vi.spyOn(localStorage, 'setItem'), get: vi.spyOn(localStorage, 'getItem'),
    rem: vi.spyOn(localStorage, 'removeItem'),
  };
  s = creaServizi({ modo: 'trainer', archivio: await solaLettura(pubblicato(3)), rapporto: null, doc: document, win: window,
    bannerTrainer: (h) => { disegnaBannerTrainer(h, { tipo: 'ok', stato: s.archivio.stato, aggiornato: '2026-11-20T19:00:00.000Z', daCache: false, msDecifra: 1 }, '2026-11-20T19:00:00.000Z'); } });
});
afterEach(() => { vi.useRealTimers(); });

describe('C-32: servizi nulli in vista trainer', () => {
  it('motore, schermo, cassetto, serie, allenamento, luogo, avviso perso: nessuna scrittura, errori annotati', async () => {
    s.motore.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
    s.motore.aggiungi(15);
    s.motore.ferma();
    s.motore.riconcilia();
    s.motore.sospendi();
    expect(s.motore.stato()).toBeNull();
    expect(s.motore.attivo()).toBe(false);
    s.schermo.tocco();
    s.schermo.aggiorna();
    s.schermo.impostaModalita('timer');
    expect(s.schermo.stato()).toBe('non-supportato');
    s.cassetto.apri({ exId: 'hack-squat', i: 0, campo: 'kg' });
    expect(s.cassetto.aperto()).toBeNull();
    await s.serie.imposta({ exId: 'hack-squat', i: 0, campo: 'kg' }, 20);
    await s.serie.spunta('hack-squat', 0);
    expect(s.serie.cella({ exId: 'hack-squat', i: 0, campo: 'kg' })).toBeNull();
    expect(s.allenamento.sedutaInCorso()).toBeNull();
    expect(s.allenamento.prossimaSerie()).toBeNull();
    expect(s.allenamento.testoProssima()).toBeNull();
    expect(s.allenamento.segnaPlank('plank', 0, 35, Date.now(), true, 'x')).toMatchObject({ segnata: false });
    s.allenamento.vaiAllaSerie();
    s.luogo.rileva(true);
    s.luogo.rileva(false);
    s.avvisoPerso.chiudi();
    const errori = leggiDiagnostica().filter((v) => v.dove === 'trainer' && v.livello === 'errore').map((v) => v.messaggio);
    expect(errori).toEqual(expect.arrayContaining(['motore.avvia in vista trainer', 'serie.imposta in vista trainer',
      'serie.spunta in vista trainer', 'allenamento.segnaPlank in vista trainer']));
    expect(s.archivio.stato.sessioni.every((x) => x.chiusa)).toBe(true);
    nienteStorage();
  });

  it('segreti solo in memoria; voce senza gym_voce; esegui su una scrittura → ErroreSolaLettura annotato, senza toast', async () => {
    expect(s.segreti.persistente).toBe(false);
    await s.segreti.scrivi({ chiaveTrainer: 'ProvaIronHorse2026xyzQ' });
    expect((await s.segreti.leggi()).chiaveTrainer).toBe('ProvaIronHorse2026xyzQ');
    s.voce.impostaLivello('media', null);
    s.esegui('prova', () => s.archivio.modifica('pref', (st) => { st.pref.geo = true; }));
    expect(toastMostrati()).toEqual([]);
    expect(leggiDiagnostica().some((v) => v.dove === 'azione:prova')).toBe(true);
    expect(s.archivio.stato.pref.geo).toBeNull();
    nienteStorage();
  });

  it('disegni, ciclo di vita e tick: nessun localStorage, nessun IndexedDB (INV-008, INV-192)', () => {
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'storico');
    s.router.mostra('report');
    s.router.mostra('storico');
    s.contestoVivo.avvia();
    vi.advanceTimersByTime(65_000);
    s.cicloVita.nascosta?.();
    s.cicloVita.visibile?.(false);
    s.cicloVita.uscita?.();
    s.aggiornaBarre();
    nienteStorage();
  });

  // Controprova della guardia: ogni caso parte con la guardia verde e fa una sola operazione, che da sola deve farla
  // fallire. Le scritture lasciano localStorage vuoto, quindi le vede solo la spia della loro operazione.
  it('controprova della guardia: una lettura diretta fa fallire nienteStorage', () => {
    expect(nienteStorage).not.toThrow();
    localStorage.getItem('gym_voce');
    expect(nienteStorage).toThrow();
  });

  it('controprova della guardia: una scrittura poi annullata fa fallire nienteStorage (spia di setItem)', () => {
    expect(nienteStorage).not.toThrow();
    localStorage.setItem('gym_voce', 'media');
    localStorage.removeItem('gym_voce');
    ls.rem.mockClear();                                      // resta contata solo la scrittura
    expect(localStorage.length).toBe(0);
    expect(nienteStorage).toThrow();
  });

  it('controprova della guardia: una rimozione fa fallire nienteStorage (spia di removeItem)', () => {
    expect(nienteStorage).not.toThrow();
    localStorage.removeItem('gym_voce');
    expect(localStorage.length).toBe(0);
    expect(nienteStorage).toThrow();
  });
});

describe('§4.5: cosa c\'è e cosa non c\'è in vista trainer', () => {
  it('solo Storico e Report; niente cassetto, Focus Bar, avviso perso, sezione Dati, 📍; saluto fisso; banner', () => {
    expect(s.viste.map((v) => v.id)).toEqual(['storico', 'report']);
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'storico');
    expect(document.querySelector('#cassetto')?.innerHTML).toBe('');
    expect(document.querySelector('#focus-bar')?.innerHTML).toBe('');
    expect(document.querySelector('#avviso-perso')?.innerHTML).toBe('');
    expect(document.querySelector('#datiHost')?.innerHTML).toBe('');
    expect(document.querySelector('#placeBtn')).toBeNull();                       // INV-193
    expect(document.querySelector('#hiText')?.textContent).toBe('Allenamenti di Ale');   // INV-191
    vi.advanceTimersByTime(31_000);
    s.contestoVivo.avvia();
    expect(document.querySelector('#hiText')?.textContent).toBe('Allenamenti di Ale');
    const b = document.querySelector('[data-testid="banner-trainer"]');
    expect(b?.textContent).toContain('🧑‍🏫 Vista trainer · sola lettura');
    expect(b?.textContent).toContain('Storico di Alessandro · aggiornato al 20 novembre 2026 alle 20:00');   // INV-189
    expect(document.querySelectorAll('#sessList details.sess')).toHaveLength(3);
  });

  it('C-33: un Archivio nuovo dietro il getter, poi dominio, Contesto e viste ricalcolati, senza ricaricare', async () => {
    s.router.avvia(s.viste, 'storico');
    const prima = s.archivio, rev = s.dominio.rev;
    const rt = vi.spyOn(s.router, 'invalida');
    const nuovo = await solaLettura(pubblicato(5));
    s.sostituisciArchivio(nuovo);
    expect(s.archivio).toBe(nuovo);
    expect(s.archivio).not.toBe(prima);
    expect(s.dominio.sessioni()).toHaveLength(5);
    expect(s.dominio.rev).toBe(rev + 1);
    expect(rt).toHaveBeenCalledWith('ricaricato');
    s.router.assicuraDisegnata('storico');                    // il frame del router, senza dipendere dal rAF finto
    expect(document.querySelectorAll('#sessList details.sess')).toHaveLength(5);
  });
});

describe('disegnaBannerTrainer (INV-189)', () => {
  const h = (): HTMLElement => document.createElement('div');
  it('senza sedute: «Nessuno storico pubblicato per ora.»; in errore titolo, testo e «Riprova»; prima del caricamento vuoto', () => {
    const a = h();
    disegnaBannerTrainer(a, { tipo: 'ok', stato: stato([]), aggiornato: null, daCache: false, msDecifra: 0 }, null);
    expect(a.textContent).toContain('Nessuno storico pubblicato per ora.');
    const b = h();
    disegnaBannerTrainer(b, { tipo: 'errore', motivo: 'chiave-mancante', titolo: 'Manca la chiave', testo: 'Apri il link <completo>' }, null);
    expect(b.querySelector('[data-testid="errore-trainer"]')?.textContent).toBe('Manca la chiaveApri il link <completo>');
    expect(b.querySelector('[data-a="trainer-riprova"]')?.textContent).toBe('Riprova');
    expect(b.innerHTML).toContain('&lt;completo&gt;');
    const c = h();
    c.innerHTML = 'vecchio';
    disegnaBannerTrainer(c, null, null);
    expect(c.innerHTML).toBe('');
  });
});
