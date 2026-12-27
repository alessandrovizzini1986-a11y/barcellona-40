// Effetti del timer collegati al motore vero, con orologio e storage finti (bp-2 §8.4–8.5, T-TM-14/15, INV-118,
// INV-123, INV-128, N-02, N-11, N-13/C-18, C-13, C-14).
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS } from '../../src/costanti.ts';
import { FRASI } from '../../src/feedback/frasi.ts';
import type { AvvisoPerso, DatiAvvisoPerso } from '../../src/timer/avviso-perso.ts';
import { creaEsecutoreEffetti } from '../../src/timer/effetti.ts';
import { creaMotoreTimer } from '../../src/timer/motore.ts';
import type {
  AllenamentoPerTimer, Aptica, Celebrazioni, EsitoPlank, FirmaAptica, InfoTimerVisibile, MotoreTimer, OpzioniAvvioTimer, Voce,
} from '../../src/types.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

interface Opz {
  esitoPlank?: Partial<EsitoPlank>; prossima?: string | null; frase?: string; iniziale?: Record<string, string>;
  /** App Android: ciò che rispondono giaAvvisato e davanti; assenti = il browser, che non li passa. */
  muto?: boolean; davanti?: boolean;
}

function banco(o: Opz = {}) {
  const orologio = creaOrologioFinto();
  const T0 = orologio.ora();
  const storage = creaStorageFinto(o.iniziale ?? {});
  let visibile = true;
  const parlato: string[] = [];
  const vibrazioni: [FirmaAptica, string][] = [];
  const vista: (InfoTimerVisibile | null)[] = [];
  const avvisi: DatiAvvisoPerso[] = [];
  const plank: unknown[][] = [];
  const log: string[] = [];
  const cambi: boolean[] = [];                 // motore.attivo() a ogni dopoCambio (schermo.aggiorna in P12)
  let cavallate = 0;
  let chiusure = 0;
  let avvisoAperto = false;
  const esito: EsitoPlank = { segnata: true, restano: 1, recSec: 60, nome: 'Plank', ultimo: false, ...o.esitoPlank };
  const allenamento: AllenamentoPerTimer = {
    sedutaInCorso: () => ({ id: 's1', inizio: T0 }),
    prossimaSerie: () => null,
    fraseProssima: () => o.frase ?? 'Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni',
    testoProssima: () => (o.prossima === undefined ? 'Hack squat · S2/4 · 22,5+22,5 × 6' : o.prossima),
    segnaPlank: (...a) => { plank.push(a); log.push('segnaPlank'); return esito; },
    rtInCorsa: () => false, vaiAllaSerie: () => undefined, focusAperto: () => false,
  };
  const voce: Voce = {
    disponibile: () => true, sblocca: () => undefined, parla: (t) => { parlato.push(t); }, zitta: () => undefined,
    livello: () => 'bassa', impostaLivello: () => undefined,
  };
  const aptica: Aptica = { tipo: 'vibrate', vibra: (f, og) => { vibrazioni.push([f, og]); return true; } };
  const celebra: Celebrazioni = { festa: () => undefined, cavallata: () => { cavallate++; }, precaricaCavallo: () => undefined };
  const avvisoPerso: AvvisoPerso = {
    mostra: (d) => { avvisi.push(d); avvisoAperto = true; log.push('avviso'); },
    chiudi: () => { avvisoAperto = false; log.push('chiudiAvviso'); },
    aperto: () => avvisoAperto,
  };
  let motore: MotoreTimer | null = null;
  const m = (): MotoreTimer => motore as MotoreTimer;
  const esegui = creaEsecutoreEffetti({
    vista: () => ({ timer: (i) => { vista.push(i); } }), allenamento: () => allenamento, celebra: () => celebra,
    voce, aptica, avvisoPerso, motore: m, ora: orologio.ora, dopoChiusura: () => { chiusure++; },
    ...(o.muto === undefined ? {} : { giaAvvisato: () => o.muto === true }),
    ...(o.davanti === undefined ? {} : { davanti: () => o.davanti === true }),
  });
  let n = 0;
  motore = creaMotoreTimer({
    ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla, storage, visibile: () => visibile,
    esegui, dopoCambio: () => { cambi.push(m().attivo()); }, uid: () => 'id' + ++n,
    dopoAvvio: () => { log.push('avvio'); avvisoPerso.chiudi(); },       // come lo collega P12 (C-14)
  });
  return {
    orologio, T0, storage, motore: m(), parlato, vibrazioni, vista, avvisi, plank, log, cambi,
    cavallate: () => cavallate, chiusure: () => chiusure, avvisoAperto: () => avvisoAperto,
    avvia: (x: OpzioniAvvioTimer) => { m().avvia(x); },
    via: () => { visibile = false; m().sospendi(); },
    torna: () => { visibile = true; m().riconcilia(); },
  };
}
const PLANK: OpzioniAvvioTimer = { sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'pl', idx: 1 }, sessId: 's1' };

describe('recupero vivo, cavallo, rampa', () => {
  it('recupero: vibrazione recupero (sistema) e «Vai! » + frase della prossima; Focus Bar con lampo per 600 ms', () => {
    const b = banco();
    b.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero' });
    b.orologio.avanza(90_000);
    expect(b.vibrazioni).toEqual([['recupero', 'sistema']]);
    expect(b.parlato).toEqual([FRASI.dieci, 'Vai! Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni']);
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: true, cavallo: false, tipo: 'recupero', totMs: 90_000, label: 'Hack squat' });
    b.orologio.avanza(599);
    expect(b.vista.at(-1)?.lampo).toBe(true);
    b.orologio.avanza(1);
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: false });
    expect(b.cavallate()).toBe(0);
  });
  it('bp-2 §8.5: sbloccato a 91,5 s di un recupero di 90 s → scadenza viva con il lampo intero di 600 ms', () => {
    const b = banco();
    b.avvia({ sec: 90, label: 'R', tipo: 'recupero' });
    b.via();
    b.orologio.avanza(91_500);
    b.torna();
    expect(b.vibrazioni).toEqual([['recupero', 'sistema']]);
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: true });
    b.orologio.avanza(599);
    expect(b.vista.at(-1)?.lampo).toBe(true);
    b.orologio.avanza(1);
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: false });
  });
  it('nessun lampo per un timer già festeggiato altrove (seconda scheda, ricarica): solo la scadenza viva lo accende', () => {
    const b = banco();
    b.storage.setItem(CHIAVI_LS.timer, JSON.stringify({ fine: b.T0 - 200, tot: 90, label: 'R', tipo: 'recupero', beep: 1, esito: 'festeggiato' }));
    b.motore.riconcilia();
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: false });
    expect(b.vibrazioni).toEqual([]);
  });
  it('avviso dei 10 s parlato, senza vibrazione', () => {
    const b = banco();
    b.avvia({ sec: 60, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(50_000);
    expect(b.parlato).toEqual([FRASI.dieci]);
    expect(b.vibrazioni).toEqual([]);
  });
  it('INV-118: recupero con cavallo → cavallata + «Esercizio finito. Ora: …»; senza prossima «Allenamento finito, grande!»', () => {
    const b = banco();
    b.avvia({ sec: 60, label: 'R', tipo: 'recupero', cavallo: true });
    b.orologio.avanza(60_000);
    expect(b.cavallate()).toBe(1);
    expect(b.parlato.at(-1)).toBe(FRASI.esercizioFinito + 'Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni');
    expect(b.vista.find((v) => v?.scaduto)?.cavallo).toBe(true);
    const c = banco({ frase: '' });
    c.avvia({ sec: 60, label: 'R', tipo: 'recupero', cavallo: true });
    c.orologio.avanza(60_000);
    expect(c.parlato.at(-1)).toBe(FRASI.fine);
  });
  it('N-13 / C-18: timer della rampa → voce con la frase dell\'annuncio, nessuna cavallata, mai «VAI CAVALLO»', () => {
    const b = banco();
    b.avvia({ sec: 60, label: 'Rampa · Hack squat', tipo: 'rampa', cavallo: true,
      annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' } });
    b.orologio.avanza(60_000);
    expect(b.parlato.at(-1)).toBe('Vai! Passo di rampa: 40 per 5');
    expect(b.vibrazioni).toEqual([['recupero', 'sistema']]);
    expect(b.cavallate()).toBe(0);
    expect(b.vista.every((v) => v === null || !v.cavallo)).toBe(true);
  });
  it('rampa persa → «Timer {label} finito alle hh:mm» con il testo dell\'annuncio come prossima', () => {
    const b = banco();
    b.avvia({ sec: 60, label: 'Rampa · Hack squat', tipo: 'rampa', annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'x' } });
    b.via();
    b.orologio.avanza(120_000);
    b.torna();
    expect(b.avvisi).toEqual([{ tipo: 'rampa', fineAlle: b.T0 + 60_000, label: 'Rampa · Hack squat', prossima: 'Rampa · passo 2/3 · 40 kg × 5' }]);
    expect(b.parlato).toEqual([]);
  });
  it('chiudi → Focus Bar nascosta e dopoChiusura (il banner d\'aggiornamento può comparire)', () => {
    const b = banco();
    b.avvia({ sec: 5, label: 'R', tipo: 'recupero' });
    b.orologio.avanza(20_000);
    expect(b.vista.at(-1)).toBeNull();
    expect(b.chiusure()).toBe(1);
  });
});

describe('N-02: al rientro dopo lo scadere niente segnali in ritardo', () => {
  it('nascosta a 30 s, rientro a 5 min: nessuna voce, vibrazione o cavallo; banner «Recupero finito alle hh:mm»', () => {
    const b = banco();
    b.avvia({ sec: 90, label: 'Hack squat', tipo: 'recupero', cavallo: true });
    b.orologio.avanza(30_000);
    b.via();
    b.orologio.avanza(270_000);
    b.torna();
    expect(b.parlato).toEqual([]);
    expect(b.vibrazioni).toEqual([]);
    expect(b.cavallate()).toBe(0);
    expect(b.avvisi).toEqual([{ tipo: 'recupero', fineAlle: b.T0 + 90_000, label: 'Hack squat', prossima: 'Hack squat · S2/4 · 22,5+22,5 × 6' }]);
    expect(b.vista.at(-1)).toBeNull();
    expect(b.storage.getItem(CHIAVI_LS.timer)).toBeNull();
  });
  it('un nuovo timer chiude l\'avviso (dopoAvvio)', () => {
    const b = banco();
    b.avvia({ sec: 10, label: 'R', tipo: 'recupero' });
    b.via();
    b.orologio.avanza(60_000);
    b.torna();
    expect(b.avvisoAperto()).toBe(true);
    b.avvia({ sec: 60, label: 'R', tipo: 'recupero' });
    expect(b.avvisoAperto()).toBe(false);
  });
});

describe('T-TM-14 plank vivo (INV-128)', () => {
  it('vibrazione esercizio, «Stop. Serie fatta.», segnaPlank(viva) con sessId, recupero ancorato senza cavallo', () => {
    const b = banco();
    b.avvia(PLANK);
    b.orologio.avanza(45_000);
    expect(b.vibrazioni).toEqual([['esercizio', 'sistema']]);
    expect(b.parlato).toEqual([FRASI.dieciPlank, FRASI.stopPlank]);
    expect(b.plank).toEqual([['pl', 1, 45, b.T0 + 45_000, true, 's1']]);
    expect(b.motore.stato()).toMatchObject({ tipo: 'recupero', label: 'Plank', inizio: b.T0 + 45_000, fine: b.T0 + 105_000, sessId: 's1' });
    expect(b.motore.stato()?.cavallo).toBeUndefined();
    expect(b.cavallate()).toBe(0);
    expect(b.avvisi).toEqual([]);
  });
  it('bp-2 §6.3: plank vivo con recupero → nessun «chiudi» in mezzo (Focus Bar mai a null, niente dopoChiusura, motore sempre attivo)', () => {
    const b = banco();
    b.avvia(PLANK);
    b.orologio.avanza(45_000);
    expect(b.vista).not.toContain(null);
    expect(b.chiusure()).toBe(0);
    expect(b.cambi).not.toContain(false);         // il wake lock della modalità 'timer' non si rilascia fra i due
    expect(b.vista.at(-2)).toMatchObject({ tipo: 'plank', scaduto: true });
    expect(b.vista.at(-1)).toMatchObject({ tipo: 'recupero', restanteMs: 60_000, scaduto: false });
  });
  it('ultimo plank → cavallata, nessun recupero', () => {
    const b = banco({ esitoPlank: { restano: 0, ultimo: true } });
    b.avvia(PLANK);
    b.orologio.avanza(45_000);
    expect(b.cavallate()).toBe(1);
    expect(b.motore.attivo()).toBe(false);
    expect(b.vista.at(-1)).toBeNull();            // senza recupero il plank si chiude: qui il «chiudi» serve
    expect(b.chiusure()).toBe(1);
  });
  it('C-13: segnata:false → banner «Plank finito alle hh:mm» senza «serie segnata», nessun recupero', () => {
    const b = banco({ esitoPlank: { segnata: false } });
    b.avvia(PLANK);
    b.orologio.avanza(45_000);
    expect(b.motore.attivo()).toBe(false);
    expect(b.avvisi).toHaveLength(1);
    expect(b.avvisi[0]).toEqual({ tipo: 'plank', fineAlle: b.T0 + 45_000, label: 'Plank', prossima: 'Hack squat · S2/4 · 22,5+22,5 × 6' });
    expect(b.avvisi[0]?.plankSerie).toBeUndefined();
  });
  it('plank senza sessId → segnaPlank riceve null', () => {
    const b = banco();
    b.avvia({ sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'pl', idx: 0 } });
    b.orologio.avanza(45_000);
    expect(b.plank[0]?.[5]).toBeNull();
  });
});

describe('T-TM-15 plank perso', () => {
  it('rientro a 50 s con rec 60: serie segnata in silenzio, recupero già in corso, avviso dopo l\'avvio', () => {
    const b = banco();
    b.avvia(PLANK);
    b.orologio.avanza(10_000);
    b.via();
    b.orologio.avanza(40_000);
    b.torna();
    expect(b.parlato).toEqual([]);
    expect(b.vibrazioni).toEqual([]);
    expect(b.cavallate()).toBe(0);
    expect(b.plank).toEqual([['pl', 1, 45, b.T0 + 45_000, false, 's1']]);
    expect(b.motore.stato()).toMatchObject({ tipo: 'recupero', inizio: b.T0 + 45_000, fine: b.T0 + 105_000 });
    expect(b.vista.at(-1)).toMatchObject({ restanteMs: 55_000, tipo: 'recupero' });
    expect(b.avvisi).toEqual([{ tipo: 'plank', fineAlle: b.T0 + 45_000, label: 'Plank', plankSerie: 2, prossima: 'Hack squat · S2/4 · 22,5+22,5 × 6' }]);
    expect(b.log.slice(-4)).toEqual(['segnaPlank', 'avvio', 'chiudiAvviso', 'avviso']);
    expect(b.avvisoAperto()).toBe(true);
  });
  it('rientro a 3 min con rec 60: nessun timer, banner con doppio orario', () => {
    const b = banco();
    b.avvia(PLANK);
    b.via();
    b.orologio.avanza(180_000);
    b.torna();
    expect(b.motore.attivo()).toBe(false);
    expect(b.avvisi).toEqual([{ tipo: 'plank', fineAlle: b.T0 + 45_000, label: 'Plank', plankSerie: 2, fineRecuperoAlle: b.T0 + 105_000,
      prossima: 'Hack squat · S2/4 · 22,5+22,5 × 6' }]);
    expect(b.vista.at(-1)).toBeNull();
  });
  it('perso con segnata:false → banner senza serie e senza recupero', () => {
    const b = banco({ esitoPlank: { segnata: false } });
    b.avvia(PLANK);
    b.via();
    b.orologio.avanza(50_000);
    b.torna();
    expect(b.motore.attivo()).toBe(false);
    expect(b.avvisi[0]).toEqual({ tipo: 'plank', fineAlle: b.T0 + 45_000, label: 'Plank', prossima: 'Hack squat · S2/4 · 22,5+22,5 × 6' });
  });
  it('C-13: plank di 3 giorni fa al boot → nessuna scrittura, nessun banner, chiave rimossa', () => {
    const fine = new Date('2026-11-17T18:00:00').getTime();
    const b = banco({ iniziale: { [CHIAVI_LS.timer]: JSON.stringify({ fine, tot: 45, label: 'Plank', modo: 'plank', exId: 'pl', idx: 0, sessId: 's' }) } });
    b.motore.riconcilia();
    expect(b.plank).toEqual([]);
    expect(b.avvisi).toEqual([]);
    expect(b.parlato).toEqual([]);
    expect(b.vista).toEqual([]);
    expect(b.storage.getItem(CHIAVI_LS.timer)).toBeNull();
  });
});

describe('app Android rimasta davanti, pagina in ritardo oltre i 3 s: il guscio ha taciuto, i segnali arrivano adesso', () => {
  const FRASE = 'Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni';
  const PROSSIMA = 'Hack squat · S2/4 · 22,5+22,5 × 6';
  const REC: OpzioniAvvioTimer = { sec: 90, label: 'Hack squat', tipo: 'recupero' };
  const CAVALLO: OpzioniAvvioTimer = { ...REC, cavallo: true };
  const RAMPA: OpzioniAvvioTimer = { sec: 60, label: 'Rampa · Hack squat', tipo: 'rampa', cavallo: true,
    annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' } };
  const TIMER = [REC, CAVALLO, RAMPA, PLANK];
  /** Pagina sempre visibile ma ferma (una finestra di conferma aperta): quando riparte, il timer è finito da 10 s. */
  const inRitardo = (o: Opz, x: OpzioniAvvioTimer) => {
    const b = banco(o);
    b.avvia(x);
    b.orologio.imposta(b.T0 + x.sec * 1000 + 10_000);
    b.orologio.avanza(0);                         // il timeout del motore rimasto in coda gira adesso
    return b;
  };
  const segnali = (b: ReturnType<typeof banco>) => ({ vibrazioni: b.vibrazioni, parlato: b.parlato, cavallate: b.cavallate() });
  const NESSUNO = { vibrazioni: [], parlato: [], cavallate: 0 };

  it('recupero: vibrazione recupero e «Vai! » + la prossima; il banner dice a che ora è finito', () => {
    const b = inRitardo({ davanti: true, muto: false }, REC);
    expect(segnali(b)).toEqual({ vibrazioni: [['recupero', 'sistema']], parlato: ['Vai! ' + FRASE], cavallate: 0 });
    expect(b.avvisi).toEqual([{ tipo: 'recupero', fineAlle: b.T0 + 90_000, label: 'Hack squat', prossima: PROSSIMA }]);
    expect(b.vista.at(-1)).toBeNull();            // lo stato l'ha già chiuso il nucleo: niente «VAI!» né lampo sulla barra
    expect(b.motore.stato()).toBeNull();
  });
  it('senza giaAvvisato (nessuno ha chiesto al guscio) vale «non avvisato»: i segnali partono', () => {
    expect(segnali(inRitardo({ davanti: true }, REC))).toEqual({ vibrazioni: [['recupero', 'sistema']], parlato: ['Vai! ' + FRASE], cavallate: 0 });
  });
  it('recupero con cavallo: la cavallata (galoppo incluso) al posto della vibrazione, e «Esercizio finito. Ora: …»', () => {
    const b = inRitardo({ davanti: true, muto: false }, CAVALLO);
    expect(segnali(b)).toEqual({ vibrazioni: [], parlato: [FRASI.esercizioFinito + FRASE], cavallate: 1 });
    expect(b.avvisi).toHaveLength(1);
  });
  it('rampa: vibrazione recupero e la frase dell\'annuncio, mai il cavallo', () => {
    const b = inRitardo({ davanti: true, muto: false }, RAMPA);
    expect(segnali(b)).toEqual({ vibrazioni: [['recupero', 'sistema']], parlato: ['Vai! Passo di rampa: 40 per 5'], cavallate: 0 });
    expect(b.avvisi).toEqual([{ tipo: 'rampa', fineAlle: b.T0 + 60_000, label: 'Rampa · Hack squat', prossima: 'Rampa · passo 2/3 · 40 kg × 5' }]);
  });
  it('plank: vibrazione esercizio e «Stop. Serie fatta.»; poi come ogni plank perso (serie segnata, recupero ancorato, avviso)', () => {
    const b = inRitardo({ davanti: true, muto: false }, PLANK);
    expect(segnali(b)).toEqual({ vibrazioni: [['esercizio', 'sistema']], parlato: [FRASI.stopPlank], cavallate: 0 });
    expect(b.plank).toEqual([['pl', 1, 45, b.T0 + 45_000, false, 's1']]);
    expect(b.motore.stato()).toMatchObject({ tipo: 'recupero', inizio: b.T0 + 45_000, fine: b.T0 + 105_000 });
    expect(b.avvisi).toEqual([{ tipo: 'plank', fineAlle: b.T0 + 45_000, label: 'Plank', plankSerie: 2, prossima: PROSSIMA }]);
    expect(b.log.slice(-4)).toEqual(['segnaPlank', 'avvio', 'chiudiAvviso', 'avviso']);
  });
  it('davanti assente (browser, PWA) o false (rientro dopo un\'assenza): solo il banner, come sempre (N-02)', () => {
    for (const x of TIMER) {
      for (const o of [{}, { muto: false }, { davanti: false }, { davanti: false, muto: false }]) {
        const b = inRitardo(o, x);
        expect(segnali(b), x.tipo).toEqual(NESSUNO);
        expect(b.avvisi, x.tipo).toHaveLength(1);
      }
    }
  });
  it('il guscio ha già avvisato: né segnali né banner, qualunque cosa dica davanti; il plank segna la serie lo stesso', () => {
    for (const x of TIMER) {
      for (const o of [{ muto: true }, { muto: true, davanti: false }, { muto: true, davanti: true }]) {
        const b = inRitardo(o, x);
        expect(segnali(b), x.tipo).toEqual(NESSUNO);
        expect(b.avvisi, x.tipo).toEqual([]);
        expect(b.plank, x.tipo).toHaveLength(x.tipo === 'plank' ? 1 : 0);
      }
    }
  });
  it('scadenza viva (entro i 3 s): davanti non cambia nulla, i segnali partono una volta sola', () => {
    const b = banco({ davanti: true, muto: false });
    b.avvia(REC);
    b.orologio.avanza(90_000);
    expect(segnali(b)).toEqual({ vibrazioni: [['recupero', 'sistema']], parlato: [FRASI.dieci, 'Vai! ' + FRASE], cavallate: 0 });
    expect(b.avvisi).toEqual([]);
  });
});
