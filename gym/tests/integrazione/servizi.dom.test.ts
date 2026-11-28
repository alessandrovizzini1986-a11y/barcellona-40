// Servizi (contratto §2, §3.14, §4.3, §4.4; C-03, C-05, C-14, C-15; INV-204, INV-206, INV-208): reazioni agli eventi
// dell'Archivio nell'ordine di §4.4 con un archivio finto, l'ordine unico del rientro e della pagina nascosta, esegui()
// con eccezione sincrona, promessa rifiutata ed ErroreOccupato, il Report rifatto a ogni ritorno sulla tab; con un
// Archivio vero su fake-indexeddb, i target della card dopo «Azzera lo storico» (INV-208) e dopo un import (INV-206).
// Guscio vero di gym/index.html in happy-dom; dati sintetici.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { giornoSuggerito } from '../../src/dominio/giorno.ts';
import { targetTxt } from '../../src/dominio/target.ts';
import { ErroreOccupato, apriArchivio } from '../../src/persistenza/archivio.ts';
import { testo } from '../../src/ui/testi.ts';
import { CONTROLLO_SW_MS, T, creaServizi, type ServiziApp } from '../../src/app/servizi.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { archivioFinto, montaGuscio, toastMostrati, type ArchivioFinto } from './aiuti.ts';

const ORA = new Date('2026-11-16T18:00:00+01:00');

let a: ArchivioFinto;
let s: ServiziApp;

function crea(o: Parameters<typeof archivioFinto>[0] = {}): void {
  a = archivioFinto(o);
  s = creaServizi({ modo: 'proprietario', archivio: a, rapporto: null, doc: document, win: window });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'] });
  vi.setSystemTime(ORA);
  localStorage.clear();
  azzeraDiagnostica();
  montaGuscio();
  crea();
});
afterEach(() => { vi.useRealTimers(); });

/** L'ordine delle chiamate fra spie diverse. */
const ordine = (...spie: { mock: { invocationCallOrder: number[] } }[]): number[] => spie.map((x) => x.mock.invocationCallOrder[0] ?? -1);

describe('§4.4: eventi dell\'Archivio', () => {
  it('cambiato{struttura:true}: dominio.invalida → contestoVivo.ricalcola → router.invalida(motivo); intestazione e schermo', () => {
    const inv = vi.spyOn(s.dominio, 'invalida'), ric = vi.spyOn(s.contestoVivo, 'ricalcola'), rt = vi.spyOn(s.router, 'invalida');
    const int = vi.spyOn(s.intestazione, 'aggiorna'), sch = vi.spyOn(s.schermo, 'aggiorna');
    const rev = s.dominio.rev;
    a.emetti({ tipo: 'cambiato', motivo: 'elimina-seduta', struttura: true, gen: 1 });
    expect(s.dominio.rev).toBe(rev + 1);                       // INV-206/208: target dalla cache svuotata
    expect(rt).toHaveBeenCalledWith('elimina-seduta');
    const [i, r, v] = ordine(inv, ric, rt);
    expect(i).toBeLessThan(r!);
    expect(r).toBeLessThan(v!);
    expect(int).toHaveBeenCalled();
    expect(sch).toHaveBeenCalled();
  });

  it('cambiato{struttura:false}: niente dominio.invalida né schermo, ma il Contesto si ricalcola (C-05)', () => {
    const inv = vi.spyOn(s.dominio, 'invalida'), ric = vi.spyOn(s.contestoVivo, 'ricalcola'), rt = vi.spyOn(s.router, 'invalida');
    const sch = vi.spyOn(s.schermo, 'aggiorna');
    a.emetti({ tipo: 'cambiato', motivo: 'serie-valore', struttura: false, gen: 1 });
    expect(inv).not.toHaveBeenCalled();
    expect(sch).not.toHaveBeenCalled();
    expect(ric).toHaveBeenCalledTimes(1);
    expect(rt).toHaveBeenCalledWith('serie-valore');
  });

  it.each([true, false])('cambiato{struttura:%s}: focusBar.aggiorna dopo router.invalida(motivo)', (struttura) => {
    crea({ stato: stato([seduta({ id: 'aperta', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'A', chiusa: false,
      inizio: ORA.getTime(), esercizi: { 'hack-squat': [S(10, 6)] } })]) });
    const fb = document.querySelector<HTMLElement>('#focus-bar');
    const motivo = struttura ? 'elimina-seduta' : 'serie-valore';
    let nascostaAlRidisegno: HTMLElement['hidden'] | null = null;
    vi.spyOn(s.router, 'invalida').mockImplementation((m) => { if (m === motivo) nascostaAlRidisegno = fb?.hidden ?? null; });
    expect(fb?.hidden).toBe(true);                             // la Focus Bar non si disegna alla creazione
    a.emetti({ tipo: 'cambiato', motivo, struttura, gen: 1 });
    expect(nascostaAlRidisegno).toBe(true);
    expect(fb?.hidden).toBe(false);                            // la seduta in corso la mostra
    expect(fb?.innerHTML).not.toBe('');
  });

  it('la prima scrittura fa nascere la seduta in corso: invalida(\'contesto\') PRIMA di invalida(motivo) (nota 8)', () => {
    const rt = vi.spyOn(s.router, 'invalida');
    expect(s.contesto().daSeduta).toBeNull();
    void a.modifica('serie-fatta', (st) => {
      st.sessioni.push(seduta({ id: 'nuova', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'A', chiusa: false,
        inizio: ORA.getTime(), esercizi: { 'hack-squat': [S(10, 6)] } }));
    });
    expect(s.contesto().daSeduta).toBe('nuova');
    expect(rt.mock.calls.map((c) => c[0])).toEqual(['contesto', 'serie-fatta']);
  });

  it('INV-204: un import (ripristino dal sito compreso) rimette il giorno consigliato prima del ridisegno', () => {
    crea({ stato: stato([seduta({ id: 'x', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(10, 6)] } })]) });
    s.ui.giorno = 'A';
    const rt = vi.spyOn(s.router, 'invalida');
    let giornoAlRidisegno: string | null = null;
    rt.mockImplementation(() => { giornoAlRidisegno = s.ui.giorno; });
    a.emetti({ tipo: 'cambiato', motivo: 'import', struttura: true, gen: 1 });
    const atteso = giornoSuggerito(s.dominio, s.contesto());
    expect(atteso).toBe('B');
    expect(s.ui.giorno).toBe(atteso);
    expect(giornoAlRidisegno).toBe(atteso);
  });

  it('un evento che non è un import non tocca il giorno scelto', () => {
    s.ui.giorno = 'B';
    a.emetti({ tipo: 'cambiato', motivo: 'chiusura', struttura: true, gen: 1 });
    expect(s.ui.giorno).toBe('B');
  });

  it('ricaricato: dominio, Contesto, cassetto chiuso, invalida(\'ricaricato\'); toast solo per il conflitto', () => {
    const inv = vi.spyOn(s.dominio, 'invalida'), ric = vi.spyOn(s.contestoVivo, 'ricalcola');
    const cas = vi.spyOn(s.cassetto, 'chiudi'), rt = vi.spyOn(s.router, 'invalida');
    a.emetti({ tipo: 'ricaricato', perche: 'errore' });
    expect(toastMostrati()).toEqual([]);                       // il toast dell'errore lo dà esegui
    a.emetti({ tipo: 'ricaricato', perche: 'conflitto' });
    expect(toastMostrati()).toEqual([T.conflitto]);
    expect(inv).toHaveBeenCalledTimes(2);
    expect(ric).toHaveBeenCalledTimes(2);
    expect(cas).toHaveBeenCalledTimes(2);
    expect(rt).toHaveBeenCalledWith('ricaricato');
    const [c, v] = ordine(cas, rt);
    expect(c).toBeLessThan(v!);
  });

  it('degradato e avviso: toast warn; degradato + avviso con lo stesso testo = un toast (bp-1 §8.4)', () => {
    a.emetti({ tipo: 'degradato', causa: 'quota' });
    expect(toastMostrati()).toEqual([testo('salva.quota')]);
    a.emetti({ tipo: 'degradato', causa: 'connessione-persa' });
    a.emetti({ tipo: 'avviso', testo: T.degradato });
    expect(toastMostrati()).toEqual([testo('salva.quota'), T.degradato]);
    a.emetti({ tipo: 'avviso', testo: 'Chiudi le altre finestre di IronHorse per finire l\'aggiornamento.' });
    expect(toastMostrati()).toHaveLength(3);
    expect(document.querySelectorAll('#toasts .toast.warn')).toHaveLength(3);
  });

  it('gli ascoltatori non scrivono (C-42): nessuna modifica durante gli eventi', () => {
    const m = vi.spyOn(a, 'modifica'), so = vi.spyOn(a, 'sostituisci');
    for (const e of [
      { tipo: 'cambiato', motivo: 'import', struttura: true, gen: 1 }, { tipo: 'ricaricato', perche: 'conflitto' },
      { tipo: 'degradato', causa: 'quota' }, { tipo: 'avviso', testo: 'x' }, { tipo: 'salvato', motivo: 'chiusura', rev: 2 },
    ] as const) a.emetti(e);
    expect(m).not.toHaveBeenCalled();
    expect(so).not.toHaveBeenCalled();
  });
});

describe('§4.4: ciclo di vita (ordine unico, C-15)', () => {
  it('nascosta: body.pausa, motore sospeso, Contesto sospeso, flush (INV-230)', () => {
    const mot = vi.spyOn(s.motore, 'sospendi'), cv = vi.spyOn(s.contestoVivo, 'sospendi');
    s.cicloVita.nascosta?.();
    expect(document.body.classList.contains('pausa')).toBe(true);
    expect(mot).toHaveBeenCalled();
    expect(cv).toHaveBeenCalled();
    expect(a.spie.flush).toHaveBeenCalled();
  });

  it('rientro: 1 contesto, 2 ricaricaSeCambiato, 3 riconcilia, 5 schermo, 7 body.pausa tolto', () => {
    s.cicloVita.nascosta?.();
    const cv = vi.spyOn(s.contestoVivo, 'avvia'), ric = a.spie.ricaricaSeCambiato, mot = vi.spyOn(s.motore, 'riconcilia');
    const sch = vi.spyOn(s.schermo, 'aggiorna');
    let pausaAlloSchermo: boolean | null = null;
    sch.mockImplementation(() => { pausaAlloSchermo = document.body.classList.contains('pausa'); });
    s.cicloVita.visibile?.(false);
    const [c, r, m, x] = ordine(cv, ric, mot, sch);
    expect(c).toBeLessThan(r!);
    expect(r).toBeLessThan(m!);
    expect(m).toBeLessThan(x!);
    expect(pausaAlloSchermo).toBe(true);
    expect(document.body.classList.contains('pausa')).toBe(false);
  });

  it('6: il controllo d\'aggiornamento del SW al rientro, al massimo una volta all\'ora (INV-231)', () => {
    const update = vi.fn(() => Promise.resolve());
    s.impostaRegistrazione({ update } as unknown as ServiceWorkerRegistration);
    s.cicloVita.visibile?.(false);
    expect(update).not.toHaveBeenCalled();
    vi.setSystemTime(ORA.getTime() + CONTROLLO_SW_MS);
    s.cicloVita.visibile?.(false);
    s.cicloVita.visibile?.(false);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('4: con un RT in corsa il rientro ridisegna (cronometro)', () => {
    crea({ stato: stato([seduta({ id: 'rt', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'B', chiusa: false,
      inizio: ORA.getTime() - 60_000, esercizi: {}, rt: { 'push-up-ginocchia': { reps: null, sec: 10, start: ORA.getTime() - 5000 } } })]) });
    const rt = vi.spyOn(s.router, 'invalida');
    s.cicloVita.visibile?.(false);
    expect(rt).toHaveBeenCalledWith('ui');
  });

  it('uscita (pagehide): flush', () => {
    s.cicloVita.uscita?.();
    expect(a.spie.flush).toHaveBeenCalled();
  });
});

describe('esegui (C-03): azioneProtetta di P06', () => {
  it('chiama fn subito, nel gesto, e non lancia', () => {
    let chiamata = false;
    s.esegui('prova', () => { chiamata = true; });
    expect(chiamata).toBe(true);
    expect(toastMostrati()).toEqual([]);
  });

  it('eccezione sincrona → annota, toast «Azione non riuscita: riprova.», router.invalida(\'ui\')', () => {
    const rt = vi.spyOn(s.router, 'invalida');
    expect(() => { s.esegui('rotta', () => { throw new Error('guasto di prova'); }); }).not.toThrow();
    expect(toastMostrati()).toEqual([testo('errore.azione')]);
    expect(rt).toHaveBeenCalledWith('ui');
    expect(leggiDiagnostica().some((v) => v.dove === 'azione:rotta' && v.messaggio.includes('guasto di prova'))).toBe(true);
  });

  it('promessa rifiutata → stesso trattamento, dopo il gesto', async () => {
    const rt = vi.spyOn(s.router, 'invalida');
    s.esegui('asincrona', () => Promise.reject(new Error('rifiuto di prova')));
    expect(toastMostrati()).toEqual([]);
    await vi.waitFor(() => { expect(toastMostrati()).toEqual([testo('errore.azione')]); });
    expect(rt).toHaveBeenCalledWith('ui');
    expect(leggiDiagnostica().some((v) => v.dove === 'azione:asincrona')).toBe(true);
  });

  it('ErroreOccupato (un sostituisci in volo, C-07) → «Un attimo: sto finendo di salvare.»', () => {
    s.esegui('occupato', () => { throw new ErroreOccupato(); });
    expect(toastMostrati()).toEqual([testo('azione.occupato')]);
    expect(document.querySelector('#toasts .toast')?.classList.contains('warn')).toBe(true);
  });
});

describe('router: primaDiMostrare (nota 4, r.3465)', () => {
  it('la tab va in ui.tab, il cassetto si chiude, il Report si rifà a ogni ritorno', () => {
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'allenamento');
    const report = s.viste.find((v) => v.id === 'report');
    if (!report) throw new Error('manca il Report');
    const dis = vi.spyOn(report, 'disegna');
    const cas = vi.spyOn(s.cassetto, 'chiudi');
    s.router.mostra('report');
    expect(s.ui.tab).toBe('report');
    expect(cas).toHaveBeenCalled();
    expect(dis).toHaveBeenCalledTimes(1);
    s.router.mostra('scheda');
    s.router.mostra('report');
    expect(dis).toHaveBeenCalledTimes(2);                      // senza nessuna invalida in mezzo
  });

  it('le quattro viste sono avvolte da proteggiVista: una che lancia mostra il riquadro', () => {
    const scheda = s.viste.find((v) => v.id === 'scheda');
    expect(s.viste.map((v) => v.id)).toEqual(['allenamento', 'scheda', 'storico', 'report']);
    s.router.avvia(s.viste, 'allenamento');
    vi.spyOn(s, 'contesto').mockImplementation(() => { throw new Error('vista rotta di prova'); });
    s.router.mostra('scheda');
    expect(scheda?.host.querySelector('.riquadro-errore[role="alert"]')).not.toBeNull();
  });
});

describe('D-54 attraverso la composizione: il report giornaliero riceve schedaCompilata dallo Storico (§3.13)', () => {
  it('le serie oltre il target mostrano «—», mai «undefined»', () => {
    const giorno = '2026-11-12';
    crea({ stato: stato([seduta({ id: giorno + '-x', data: giorno, scheda: 2, settimana: 5, giorno: 'A',
      esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 9), S(17.5, 5), S(15, 8)] } })]) });
    s.ui.periodoReport = 'd:' + giorno;
    s.router.avvia(s.viste, 'report');
    const corpo = document.querySelector('#reportBody');
    expect(corpo?.innerHTML).toContain('scheda compilata');
    // la colonna «Scheda» delle serie 5 e 6 (il target di hack-squat ne ha 4): «—»
    const hack = Array.from(corpo?.querySelectorAll('.sc') ?? []).find((x) => x.textContent?.includes('Hack squat'));
    const oltre = Array.from(hack?.querySelectorAll('.scr') ?? []).filter((r) => ['5', '6'].includes(r.querySelector('.n')?.textContent ?? ''));
    expect(oltre.map((r) => r.querySelector('.t')?.textContent)).toEqual(['—', '—']);
    expect(corpo?.innerHTML).not.toContain('undefined');
  });
});

describe('INV-206, INV-208 con l\'Archivio vero: i target della card si rileggono senza ricaricare la pagina (§4.4)', () => {
  /** Settimana 5 della Scheda 2, hack squat al massimo delle ripetizioni: in settimana 6 il target sale. */
  const STORIA: Sessione[] = [
    seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A',
      esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 8)] } }),
    seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
  ];
  /** La riga «Target settimana 6 · …» di hack squat che il dominio vero calcola su queste sedute. */
  const atteso = (sessioni: Sessione[]): string => {
    const e = catalogo.defById('hack-squat');
    if (!e) throw new Error('manca hack-squat');
    return 'Target settimana 6 · ' + targetTxt(creaDominio(catalogo, () => sessioni).appiattisci(e, 6));
  };
  const mostrato = (): string | null | undefined => document.querySelector('#workoutList article.ex[data-ex="hack-squat"] .tgline')?.textContent;
  const giornoA = (): void => { document.querySelector<HTMLElement>('#dayChips [data-g="A"]')?.click(); };

  /** App composta come in avvio.ts su un Archivio vero (IndexedDB finto), vista Allenamento sul giorno A. */
  async function avviaConArchivioVero(sessioni: Sessione[]): Promise<Awaited<ReturnType<typeof apriArchivio>>['archivio']> {
    vi.useRealTimers();                                        // fake-indexeddb e il rAF del router con i timer veri
    vi.useFakeTimers({ toFake: ['Date'], now: ORA });
    montaGuscio();
    const { archivio } = await apriArchivio({
      idb: new IDBFactory(), storage: localStorage, catalogo, adesso: Date.now, versioneApp: 'prova',
      schedaAttivaId: () => 2, persistenzaStorage: null, installata: false,
    });
    if (sessioni.length) await archivio.sostituisci(stato(sessioni), 'import');
    s = creaServizi({ modo: 'proprietario', archivio, rapporto: null, doc: document, win: window });
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'allenamento');
    giornoA();
    s.router.assicuraDisegnata('allenamento');
    return archivio;
  }

  it('i due target attesi sono diversi: la storia sposta il carico di hack squat', () => {
    expect(atteso(STORIA)).not.toBe(atteso([]));
  });

  it('INV-208: «Azzera lo storico» dal bottone vero → la card torna ai target di base, senza ricaricare', async () => {
    const archivio = await avviaConArchivioVero(STORIA);
    expect(mostrato()).toBe(atteso(STORIA));
    vi.spyOn(s, 'conferma').mockReturnValue(true);
    const salva = vi.spyOn(s, 'salvaFile').mockResolvedValue('scaricato');
    s.router.mostra('storico');
    document.querySelector<HTMLElement>('#btnWipeSess')?.click();
    await vi.waitFor(() => { expect(toastMostrati()).toContain(testo('azzera.storicoFatto')); });
    expect(salva).toHaveBeenCalledTimes(1);
    expect(archivio.stato.sessioni).toEqual([]);
    s.router.mostra('allenamento');                            // il tocco sulla tab: stessa pagina, stessi Servizi
    giornoA();
    s.router.assicuraDisegnata('allenamento');
    expect(mostrato()).toBe(atteso([]));
  });

  it('INV-206: un import su un telefono vuoto → la vista visibile si ridisegna coi target nuovi; il cambio di giorno non crea sedute', async () => {
    const archivio = await avviaConArchivioVero([]);
    expect(mostrato()).toBe(atteso([]));
    await archivio.sostituisci(stato(STORIA), 'import');       // la fine di ogni import e ripristino (§3.8)
    giornoA();                                                 // dopo l'import il giorno torna quello consigliato (INV-204)
    await vi.waitFor(() => { expect(mostrato()).toBe(atteso(STORIA)); });   // frame del router, nessun ricaricamento
    document.querySelector<HTMLElement>('#dayChips [data-g="B"]')?.click();
    giornoA();
    expect(archivio.stato.sessioni.map((x) => x.id)).toEqual(STORIA.map((x) => x.id));
  });
});
