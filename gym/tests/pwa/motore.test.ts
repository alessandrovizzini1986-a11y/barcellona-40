// Motore del timer con orologio e storage finti (bp-2 §8.3, T-TM-10…13; INV-120, INV-230, C-13, C-14).
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { LAMPO_MS, creaMotoreTimer } from '../../src/timer/motore.ts';
import type { EffettoTimer } from '../../src/timer/nucleo.ts';
import type { StatoTimer } from '../../src/types.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

const K = CHIAVI_LS.timer;

function banco(o: { visibile?: boolean; iniziale?: Record<string, string>; esegui?: (e: EffettoTimer) => void; storage?: false } = {}) {
  const orologio = creaOrologioFinto();
  const T0 = orologio.ora();
  const storage = creaStorageFinto(o.iniziale ?? {});
  let visibile = o.visibile ?? true;
  const effetti: { quando: number; e: EffettoTimer }[] = [];
  const registro: string[] = [];
  const avviati: StatoTimer[] = [];
  let cambi = 0;
  let ascolto: (() => void) | null = null;
  let n = 0;
  const motore = creaMotoreTimer({
    ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla,
    storage: o.storage === false ? null : {
      getItem: (k) => storage.getItem(k),
      setItem: (k, v) => { registro.push('scrivi'); storage.setItem(k, v); },
      removeItem: (k) => { registro.push('rimuovi'); storage.removeItem(k); },
    },
    visibile: () => visibile,
    esegui: (e) => { registro.push('effetto:' + e.k); effetti.push({ quando: orologio.ora() - T0, e }); o.esegui?.(e); },
    dopoCambio: () => { cambi++; },
    dopoAvvio: (t) => { avviati.push(t); },
    uid: () => 'id' + ++n,
    ascoltaStorage: (cb) => { ascolto = cb; return () => { ascolto = null; }; },
  });
  return {
    orologio, T0, storage, motore, effetti, registro, avviati,
    cambi: () => cambi,
    nascondi: () => { visibile = false; },
    mostra: () => { visibile = true; },
    daAltraScheda: () => { ascolto?.(); },
    k: (x: EffettoTimer['k']) => effetti.filter((v) => v.e.k === x),
  };
}

describe('T-TM-10 ciclo allineato al secondo', () => {
  it('mostra a ogni secondo intero, scadenza esattamente a fine, lampo spento a 600 ms, chiusura a +10 s', () => {
    const b = banco();
    b.motore.avvia({ sec: 5, label: 'Recupero', tipo: 'recupero' });
    b.orologio.avanza(20_000);
    const mostra = b.k('mostra').map((v) => v.quando);
    expect(mostra).toEqual([0, 1000, 2000, 3000, 4000, 5000, 5000 + LAMPO_MS]);
    expect(b.k('scadenza-viva').map((v) => v.quando)).toEqual([5000]);
    expect(b.k('chiudi').map((v) => v.quando)).toEqual([15_001]);
    expect(b.storage.getItem(K)).toBeNull();
    expect(b.orologio.pendenti()).toBe(0);
  });
  it('dopo un −15 il ciclo si riallinea ai secondi del tempo restante', () => {
    const b = banco();
    b.motore.avvia({ sec: 30, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(1300);
    b.effetti.length = 0;
    b.motore.aggiungi(-15);                       // restano 13,7 s
    b.orologio.avanza(1000);
    expect(b.k('mostra').map((v) => v.quando)).toEqual([1300, 2000]);
  });
  it('avviso dei 10 s esattamente a 10 s dalla fine', () => {
    const b = banco();
    b.motore.avvia({ sec: 30, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(30_000);
    expect(b.k('avviso-dieci').map((v) => v.quando)).toEqual([20_000]);
  });
});

describe('T-TM-11 nascosta e rientro (INV-230, INV-134)', () => {
  it('sospendi() lascia zero timeout; da nascosta un ciclo non ne pianifica', () => {
    const b = banco();
    b.motore.avvia({ sec: 90, label: 'R', tipo: 'recupero' });
    expect(b.orologio.pendenti()).toBe(1);
    b.nascondi();
    b.motore.sospendi();
    expect(b.orologio.pendenti()).toBe(0);
    b.motore.riconcilia();
    expect(b.orologio.pendenti()).toBe(0);
  });
  it('rientro dopo 5 min → scadenza persa, nessuna viva, chiave rimossa', () => {
    const b = banco();
    b.motore.avvia({ sec: 90, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(30_000);
    b.nascondi();
    b.motore.sospendi();
    b.orologio.avanza(300_000);
    b.mostra();
    b.motore.riconcilia();
    expect(b.k('scadenza-viva')).toEqual([]);
    expect(b.k('scadenza-persa')).toHaveLength(1);
    expect(b.k('chiudi')).toHaveLength(1);
    expect(b.storage.getItem(K)).toBeNull();
    expect(b.motore.attivo()).toBe(false);
  });
  it('rientro con 1,5 s di ritardo → scadenza viva', () => {
    const b = banco();
    b.motore.avvia({ sec: 90, label: 'R', tipo: 'recupero' });
    b.nascondi();
    b.motore.sospendi();
    b.orologio.avanza(91_500);
    b.mostra();
    b.motore.riconcilia();
    expect(b.k('scadenza-viva')).toHaveLength(1);
  });
  it('ricarica a metà recupero: un motore nuovo riprende dal punto giusto (INV-120)', () => {
    const b = banco();
    b.motore.avvia({ sec: 90, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(40_000);
    const raw = b.storage.getItem(K) ?? '';
    const c = banco({ iniziale: { [K]: raw } });
    c.orologio.imposta(b.orologio.ora());
    c.motore.riconcilia();
    expect(c.k('mostra')[0]?.e).toMatchObject({ restanteMs: 50_000 });
  });
});

describe('T-TM-12 storage prima degli effetti', () => {
  it('a ogni passo la scrittura precede l\'effetto', () => {
    const b = banco();
    b.motore.avvia({ sec: 2, label: 'R', tipo: 'recupero' });
    expect(b.registro.slice(0, 2)).toEqual(['scrivi', 'effetto:mostra']);
    b.registro.length = 0;
    b.orologio.avanza(2000);
    // a 1 s nessun cambio (nessuna scrittura); a 2 s beep scritto prima di mostra e scadenza
    expect(b.registro).toEqual(['effetto:mostra', 'scrivi', 'effetto:mostra', 'effetto:scadenza-viva']);
    const salvato = JSON.parse(b.storage.getItem(K) ?? '{}') as StatoTimer;
    expect(salvato).toMatchObject({ beep: 1, esito: 'festeggiato' });
  });
  it('scadenza persa: la chiave è rimossa prima del banner', () => {
    const b = banco();
    b.motore.avvia({ sec: 10, label: 'R', tipo: 'recupero' });
    b.nascondi();
    b.motore.sospendi();
    b.orologio.avanza(60_000);
    b.mostra();
    b.registro.length = 0;
    b.motore.riconcilia();
    expect(b.registro).toEqual(['rimuovi', 'effetto:scadenza-persa', 'effetto:chiudi']);
  });
});

describe('T-TM-13 due schede', () => {
  it('evento storage con beep:1 già scritto dall\'altra scheda → nessuna scadenza ripetuta', () => {
    const b = banco();
    const fine = b.T0 + 1000;
    b.storage.setItem(K, JSON.stringify({ fine, tot: 60, label: 'R', beep: 1, esito: 'festeggiato', tipo: 'recupero', inizio: fine - 60_000 }));
    b.orologio.imposta(fine + 500);
    b.daAltraScheda();
    expect(b.k('scadenza-viva')).toEqual([]);
    expect(b.k('mostra')).toHaveLength(1);
  });
  it('un timer comparso o sparito per mano dell\'altra scheda avvisa dopoCambio', () => {
    const b = banco();
    b.storage.setItem(K, JSON.stringify({ fine: b.T0 + 60_000, tot: 60, label: 'R' }));
    b.daAltraScheda();
    expect(b.cambi()).toBe(1);
    b.storage.removeItem(K);
    b.daAltraScheda();
    expect(b.cambi()).toBe(2);
    expect(b.k('chiudi')).toHaveLength(1);
  });
  it('rileggere una chiave già canonica non la riscrive', () => {
    const b = banco();
    b.motore.avvia({ sec: 60, label: 'R', tipo: 'recupero' });
    b.registro.length = 0;
    b.daAltraScheda();
    b.daAltraScheda();
    expect(b.registro.filter((r) => r === 'scrivi')).toEqual([]);
  });
});

describe('avvia, ferma, aggiungi', () => {
  it('C-14: dopoAvvio a ogni avvia, con lo stato scritto', () => {
    const b = banco();
    b.motore.avvia({ sec: 60, label: 'A', tipo: 'recupero' });
    b.motore.avvia({ sec: 45, label: 'P', tipo: 'plank', plank: { exId: 'pl', idx: 0 }, sessId: 's1' });
    expect(b.avviati.map((t) => [t.label, t.tipo, t.sessId])).toEqual([['A', 'recupero', undefined], ['P', 'plank', 's1']]);
    expect(b.cambi()).toBe(2);
  });
  it('ferma: chiave rimossa, chiudi, dopoCambio, zero timeout', () => {
    const b = banco();
    b.motore.avvia({ sec: 60, label: 'A', tipo: 'recupero' });
    b.motore.ferma();
    expect(b.storage.getItem(K)).toBeNull();
    expect(b.k('chiudi')).toHaveLength(1);
    expect(b.cambi()).toBe(2);
    expect(b.orologio.pendenti()).toBe(0);
    expect(b.motore.stato()).toBeNull();
  });
  it('aggiungi(+15) e (−15) cambiano la fine salvata; senza timer non fa nulla', () => {
    const b = banco();
    b.motore.aggiungi(15);
    expect(b.storage.getItem(K)).toBeNull();
    b.motore.avvia({ sec: 60, label: 'A', tipo: 'recupero' });
    b.motore.aggiungi(15);
    expect(b.motore.stato()?.fine).toBe(b.T0 + 75_000);
    b.motore.aggiungi(-15);
    b.motore.aggiungi(-15);
    expect(b.motore.stato()?.fine).toBe(b.T0 + 45_000);
    expect(b.orologio.pendenti()).toBe(1);
  });
  it('un effetto che avvia un nuovo timer (plank → recupero) lascia un solo timeout e nessuna chiusura', () => {
    let motoreRef: ReturnType<typeof banco>['motore'] | null = null;
    const b = banco({
      esegui: (e) => {
        if (e.k === 'scadenza-viva' && e.t.tipo === 'plank') {
          motoreRef?.ferma();
          motoreRef?.avvia({ sec: 60, label: 'Recupero', tipo: 'recupero', inizio: e.t.fine });
        }
      },
    });
    motoreRef = b.motore;
    b.motore.avvia({ sec: 3, label: 'Plank', tipo: 'plank', plank: { exId: 'pl', idx: 0 } });
    b.orologio.avanza(3000);
    expect(b.orologio.pendenti()).toBe(1);
    expect(b.motore.stato()).toMatchObject({ tipo: 'recupero', inizio: b.T0 + 3000, fine: b.T0 + 63_000 });
  });
  it('senza storage (vista trainer, test) il timer vive in memoria', () => {
    const b = banco({ storage: false });
    b.motore.avvia({ sec: 60, label: 'A', tipo: 'recupero' });
    expect(b.motore.attivo()).toBe(true);
    expect(b.storage.getItem(K)).toBeNull();
  });
  it('un effetto che lancia si annota e non ferma il conto (INV-120/123, come il setInterval della 1.0)', () => {
    azzeraDiagnostica();
    let n = 0;
    const b = banco({ esegui: (e) => { if (e.k === 'mostra' && ++n === 3) throw new Error('Focus Bar rotta una volta'); } });
    b.motore.avvia({ sec: 10, label: 'R', tipo: 'recupero' });
    expect(() => { b.orologio.avanza(5000); }).not.toThrow();
    expect(b.orologio.pendenti()).toBe(1);
    b.orologio.avanza(20_000);
    expect(b.k('scadenza-viva').map((v) => v.quando)).toEqual([10_000]);
    expect(b.k('chiudi')).toHaveLength(1);
    expect(leggiDiagnostica()).toMatchObject([{ livello: 'errore', dove: 'timer', messaggio: 'Focus Bar rotta una volta' }]);
    azzeraDiagnostica();
  });
  it('un dopoCambio che lancia dentro il ciclo (timer comparso da un\'altra scheda) non lascia il conto senza giro', () => {
    const orologio = creaOrologioFinto();
    const storage = creaStorageFinto({ [K]: JSON.stringify({ fine: orologio.ora() + 30_000, tot: 30, label: 'R', tipo: 'recupero' }) });
    const motore = creaMotoreTimer({
      ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla, storage, visibile: () => true,
      esegui: () => undefined, dopoCambio: () => { throw new Error('schermo'); }, uid: () => 'id',
    });
    expect(() => { motore.riconcilia(); }).toThrow('schermo');
    expect(orologio.pendenti()).toBe(1);
  });
  it('un «chiudi» che lancia in ferma() e un dopoAvvio che lancia in avvia() non saltano dopoCambio (wake lock)', () => {
    azzeraDiagnostica();
    const orologio = creaOrologioFinto();
    const storage = creaStorageFinto({});
    const cambi: boolean[] = [];
    const motore: ReturnType<typeof creaMotoreTimer> = creaMotoreTimer({
      ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla, storage, visibile: () => true,
      esegui: (e) => { if (e.k === 'chiudi') throw new Error('Focus Bar rotta'); },
      dopoCambio: () => { cambi.push(motore.attivo()); },
      dopoAvvio: () => { throw new Error('cavallo non precaricato'); }, uid: () => 'id',
    });
    expect(() => { motore.avvia({ sec: 60, label: 'R', tipo: 'recupero' }); }).not.toThrow();
    expect(cambi).toEqual([true]);
    expect(() => { motore.ferma(); }).not.toThrow();
    expect(cambi).toEqual([true, false]);
    expect(storage.getItem(K)).toBeNull();
    expect(orologio.pendenti()).toBe(0);
    expect(leggiDiagnostica().map((v) => v.messaggio)).toEqual(['cavallo non precaricato', 'Focus Bar rotta']);
    azzeraDiagnostica();
  });
});

describe('C-13 / N-11: timer di giorni fa', () => {
  it('timer di 3 giorni fa → nessun effetto, chiave rimossa', () => {
    const vecchio = JSON.stringify({ fine: new Date('2026-11-17T18:00:00').getTime(), tot: 45, label: 'Plank', modo: 'plank', exId: 'pl', idx: 0, sessId: 's' });
    const b = banco({ iniziale: { [K]: vecchio } });
    b.motore.riconcilia();
    expect(b.effetti).toEqual([]);
    expect(b.storage.getItem(K)).toBeNull();
    expect(b.motore.attivo()).toBe(false);
  });
  it('JSON rotto → chiave rimossa, nessun effetto', () => {
    const b = banco({ iniziale: { [K]: '{rotto' } });
    b.motore.riconcilia();
    expect(b.effetti).toEqual([]);
    expect(b.storage.getItem(K)).toBeNull();
  });
});
