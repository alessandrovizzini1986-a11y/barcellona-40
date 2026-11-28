// INV-016 [B] (contratto §6, C-30): il test d'insieme. (a) Un file rotto importato dalla sezione Dati viene rifiutato
// con il messaggio della 1.0 e niente si perde: gym_v1 identico byte per byte, stesse sedute in IndexedDB; (b) un
// errore lanciato fuori da tutto e una promessa rifiutata senza gestore danno UN solo toast generico e DUE voci di
// diagnostica, col gestore globale collegato come in main.ts. App vera (avviaProprietario) con IndexedDB finto, letto
// da una connessione a parte (leggiStore) senza passare dall'app.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Meta, Stato } from '../../src/types.ts';
import { CHIAVI_LS, IDB } from '../../src/costanti.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { installaGestoreGlobale } from '../../src/errori/globale.ts';
import { creaToast } from '../../src/ui/componenti/toast.ts';
import { testo } from '../../src/ui/testi.ts';
import { avviaProprietario } from '../../src/app/avvio.ts';
import { S, seduta, statoV3 } from '../fabbrica/sintetico.ts';
import { leggiStore } from '../persistenza/fabbrica.ts';
import { montaGuscio, toastMostrati } from './aiuti.ts';

const ORA = new Date('2026-11-20T18:00:00+01:00');
const GENERICO = 'Qualcosa non ha funzionato. I dati salvati sono al sicuro. (Dettagli: Impostazioni → Diagnostica)';

let idb: IDBFactory;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: ORA });
  localStorage.clear();
  azzeraDiagnostica();
  montaGuscio();
  idb = new IDBFactory();
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: idb });
});
afterEach(() => { vi.useRealTimers(); });

/** Stato e meta.rev salvati in IndexedDB. */
async function inIDB(): Promise<{ stato: Stato | undefined; rev: number | undefined }> {
  const kv = await leggiStore(idb, 'kv');
  return { stato: kv[IDB.kv.stato] as Stato | undefined, rev: (kv[IDB.kv.meta] as Meta | undefined)?.rev };
}

/** Sceglie un file nel #fileImport della sezione Dati, come fa il selettore del telefono. */
function scegli(nome: string, contenuto: string): void {
  const input = document.querySelector<HTMLInputElement>('#fileImport');
  if (!input) throw new Error('manca #fileImport');
  Object.defineProperty(input, 'files', { configurable: true, value: [new File([contenuto], nome, { type: 'application/json' })] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('INV-016 (a): import di un file rotto → rifiuto senza perdite', () => {
  it.each([
    ['JSON spezzato', 'palestra-backup-2026-11-19.json', '{"v":3,"sessioni":[{"id":'],
    ['versione futura', 'ironhorse-backup-2030.json', '{"v":9,"sessioni":[]}'],
    ['non è un oggetto', 'numero.json', '42'],
  ])('%s', async (_nome, file, contenuto) => {
    localStorage.setItem(CHIAVI_LS.dati, JSON.stringify(statoV3([
      seduta({ id: '2026-11-12-a', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
    ])));
    localStorage.setItem(CHIAVI_LS.tutorial, '1');
    localStorage.setItem(CHIAVI_LS.tourAtleta, '1');
    localStorage.setItem(CHIAVI_LS.noAuto, '1');
    await avviaProprietario();
    (document.querySelector('nav.tabs button[data-v="history"]') as HTMLElement).click();
    await vi.waitFor(() => { expect(document.querySelector('#fileImport')).not.toBeNull(); });
    const prima = localStorage.getItem(CHIAVI_LS.dati);
    const primaIDB = await inIDB();                                    // la migrazione dal mirror è già in IndexedDB
    expect(primaIDB.stato?.sessioni.map((x) => x.id)).toEqual(['2026-11-12-a']);
    scegli(file, contenuto);
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost')?.textContent).toContain(testo('import.nonValido')); });
    expect(localStorage.getItem(CHIAVI_LS.dati)).toBe(prima);
    // dopo il rifiuto IndexedDB è com'era: stesse sedute, nessuna scrittura (meta.rev fermo)
    expect(await inIDB()).toEqual(primaIDB);
    // il riepilogo dello Storico mostra ancora la seduta
    expect(document.querySelectorAll('#sessList details.sess')).toHaveLength(1);
  });
});

describe('INV-016 (b): errori fuori da tutto → un toast e due voci di diagnostica', () => {
  it('error + unhandledrejection entro 10 s: un solo toast generico, due voci «globale»', () => {
    const host = document.getElementById('toasts');
    if (!host) throw new Error('manca #toasts');
    const avvisa = creaToast(host);
    const togli = installaGestoreGlobale({ avvisa: (t) => { avvisa(t, 'warn'); } });
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('prova asincrona'), message: 'prova asincrona', filename: 'https://x/gym/assets/index.js#k=segreta', lineno: 3 }));
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('promessa rifiutata di prova') }));
    togli();
    expect(toastMostrati()).toEqual([GENERICO]);
    const voci = leggiDiagnostica().filter((v) => v.dove === 'globale' && v.livello === 'errore');
    expect(voci.map((v) => v.messaggio)).toEqual(['prova asincrona', 'promessa rifiutata di prova']);
    expect(JSON.stringify(voci)).not.toContain('segreta');
  });
});
