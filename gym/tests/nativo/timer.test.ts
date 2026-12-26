// Il doppio nativo del timer (app Android, capacità «timer»): motore ed effetti veri, orologio e storage finti, ponte
// finto. Il guscio riceve «timer» o «timer-ferma» a ogni cambio di stato (avvio, ±15, fermo, scadenza, riconciliazione,
// cambio della prossima serie o del livello della voce) e mai due volte lo stesso messaggio. Dopo una scadenza passata
// a pagina nascosta, se il guscio ha già avvisato: niente segnali in ritardo e niente avviso perso, tutto il resto come
// sempre (il plank segna la serie, il recupero parte ancorato).
import { describe, expect, it } from 'vitest';
import { T_FINE, creaTimerNativo } from '../../src/app/timer-nativo.ts';
import { CHIAVI_LS, COSTANTI } from '../../src/costanti.ts';
import { FRASI } from '../../src/feedback/frasi.ts';
import { creaPonte } from '../../src/nativo/ponte.ts';
import type { AvvisoPerso, DatiAvvisoPerso } from '../../src/timer/avviso-perso.ts';
import { creaEsecutoreEffetti, fraseScadenza } from '../../src/timer/effetti.ts';
import { creaMotoreTimer } from '../../src/timer/motore.ts';
import type {
  AllenamentoPerTimer, Aptica, Celebrazioni, EsitoPlank, FirmaAptica, InfoTimerVisibile, LivelloVoce, MotoreTimer,
  OpzioniAvvioTimer, StatoTimer, Voce,
} from '../../src/types.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { installaPonteFinto, type OpzioniPonteFinto } from '../fabbrica/ponte-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

const PROSSIMA = 'Hack squat · S2/4 · 22,5+22,5 × 6';
const FRASE = 'Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni';

function banco(o: { ponte?: OpzioniPonteFinto; esitoPlank?: Partial<EsitoPlank>; iniziale?: Record<string, string>; senzaNativo?: boolean } = {}) {
  const orologio = creaOrologioFinto();
  const T0 = orologio.ora();
  const storage = creaStorageFinto(o.iniziale ?? {});
  const win = {};
  const finto = installaPonteFinto(o.ponte ?? {}, win);
  const ponte = creaPonte(win);
  const stato = { visibile: true, livello: 'bassa' as LivelloVoce, prossima: PROSSIMA as string | null, frase: FRASE, vocePronta: true };
  const parlato: string[] = [];
  const vibrazioni: FirmaAptica[] = [];
  const vista: (InfoTimerVisibile | null)[] = [];
  const avvisi: DatiAvvisoPerso[] = [];
  const plank: unknown[][] = [];
  let cavallate = 0;
  const esito: EsitoPlank = { segnata: true, restano: 1, recSec: 60, nome: 'Plank', ultimo: false, ...o.esitoPlank };
  const allenamento: AllenamentoPerTimer = {
    sedutaInCorso: () => ({ id: 's1', inizio: T0 }), prossimaSerie: () => null,
    fraseProssima: () => stato.frase, testoProssima: () => stato.prossima,
    segnaPlank: (...a) => { plank.push(a); return esito; },
    rtInCorsa: () => false, vaiAllaSerie: () => undefined, focusAperto: () => false,
  };
  const voce: Voce = {
    disponibile: () => stato.vocePronta, sblocca: () => undefined, parla: (t) => { parlato.push(t); }, zitta: () => undefined,
    livello: () => stato.livello, impostaLivello: () => undefined,
  };
  const aptica: Aptica = { tipo: 'vibrate', vibra: (f) => { vibrazioni.push(f); return true; } };
  const celebra: Celebrazioni = { festa: () => undefined, cavallata: () => { cavallate++; }, precaricaCavallo: () => undefined };
  const avvisoPerso: AvvisoPerso = { mostra: (d) => { avvisi.push(d); }, chiudi: () => undefined, aperto: () => false };
  const nativo = o.senzaNativo ? null : creaTimerNativo({ ponte, allenamento: () => allenamento, voce, ora: orologio.ora });
  let motore: MotoreTimer | null = null;
  const m = (): MotoreTimer => motore as MotoreTimer;
  const esegui = creaEsecutoreEffetti({
    vista: () => ({ timer: (i) => { vista.push(i); } }), allenamento: () => allenamento, celebra: () => celebra,
    voce, aptica, avvisoPerso, motore: m, ora: orologio.ora, ...(nativo ? { giaAvvisato: nativo.avvisato } : {}),
  });
  let n = 0;
  motore = creaMotoreTimer({
    ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla, storage, visibile: () => stato.visibile,
    esegui, dopoCambio: () => undefined, uid: () => 'id' + ++n, ...(nativo ? { dopoStato: nativo.osserva } : {}),
  });
  return {
    orologio, T0, storage, finto, motore: m(), stato, parlato, vibrazioni, vista, avvisi, plank, cavallate: () => cavallate,
    avvia: (x: OpzioniAvvioTimer) => { m().avvia(x); },
    via: () => { stato.visibile = false; m().sospendi(); },
    torna: () => { stato.visibile = true; m().riconcilia(); },
    tipi: () => finto.messaggi.map((x) => x['tipo']),
    /** Da qui in poi il guscio risponde «già avvisato» a timer-esito. */
    avvisatoDalGuscio: () => { finto.risposte['timer-esito'] = { ok: true, avvisato: true, alle: orologio.ora() }; },
  };
}
const REC: OpzioniAvvioTimer = { sec: 90, label: 'Hack squat', tipo: 'recupero' };
const PLANK: OpzioniAvvioTimer = { sec: 45, label: 'Plank', tipo: 'plank', plank: { exId: 'pl', idx: 1 }, sessId: 's1' };

describe('messaggio «timer»', () => {
  it('all\'avvio: scadenza, durata, titolo e testo della Focus Bar, fine in italiano, frase della scadenza viva', () => {
    const b = banco();
    b.avvia(REC);
    expect(b.finto.messaggi).toEqual([{
      tipo: 'timer', id: 'id1@' + String(b.T0 + 90_000), fine: b.T0 + 90_000, tot: 90,
      titolo: 'Recupero · Hack squat', testo: 'Prossima: ' + PROSSIMA,
      fineTitolo: 'Recupero finito', fineTesto: 'Prossima: ' + PROSSIMA,
      frase: 'Vai! ' + FRASE, volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate,
    }]);
  });
  it('i secondi che passano non rimandano nulla', () => {
    const b = banco();
    b.avvia(REC);
    b.orologio.avanza(60_000);
    expect(b.tipi()).toEqual(['timer']);
  });
  it('plank: «tieni la posizione», «Plank finito», lo stop a voce; la notifica dice di riaprire l\'app (il recupero lo avvia la pagina)', () => {
    const b = banco();
    b.avvia(PLANK);
    expect(b.finto.messaggi[0]).toMatchObject({
      tot: 45, titolo: '⏱️ Plank', testo: 'tieni la posizione', fineTitolo: T_FINE.plank,
      fineTesto: 'Stop. Serie fatta. Riapri IronHorse per continuare.', frase: FRASI.stopPlank,
    });
  });
  it('motore di sintesi che sul telefono non c\'è (o non è ancora pronto): niente frase al guscio; appena c\'è, il messaggio riparte con la frase', () => {
    const b = banco();
    b.stato.vocePronta = false;
    b.avvia(REC);
    expect(b.finto.messaggi[0]).toMatchObject({ tipo: 'timer', fineTitolo: 'Recupero finito' });
    for (const k of ['frase', 'volume', 'velocita']) expect(b.finto.messaggi[0]).not.toHaveProperty(k);
    b.stato.vocePronta = true;
    b.orologio.avanza(1000);
    expect(b.tipi()).toEqual(['timer', 'timer']);
    expect(b.finto.messaggi[1]).toMatchObject({ frase: 'Vai! ' + FRASE, volume: COSTANTI.voce.bassa });
  });
  it('riscaldamento e stretching: «{label}: tempo finito»; senza prossima serie i testi restano vuoti', () => {
    const b = banco();
    b.avvia({ sec: 480, label: 'Cyclette', tipo: 'riscaldamento' });
    expect(b.finto.messaggi[0]).toMatchObject({ titolo: 'Cyclette', testo: 'Prossima: ' + PROSSIMA, fineTitolo: 'Cyclette: tempo finito', frase: 'Vai! ' + FRASE });
    b.stato.prossima = null;
    b.stato.frase = '';
    b.avvia({ sec: 600, label: 'Stretching', tipo: 'stretching' });
    expect(b.finto.messaggi[1]).toMatchObject({ titolo: 'Stretching', testo: '', fineTitolo: 'Stretching: tempo finito', fineTesto: '', frase: 'Vai! ' });
  });
  it('cavallo (fine esercizio): «Esercizio finito. Ora: …», oppure «Allenamento finito, grande!»', () => {
    const b = banco();
    b.avvia({ ...REC, cavallo: true });
    expect(b.finto.messaggi[0]).toMatchObject({ fineTitolo: T_FINE.recupero, frase: FRASI.esercizioFinito + FRASE });
    b.stato.frase = '';
    b.stato.prossima = null;
    b.orologio.avanza(1000);
    expect(b.finto.messaggi[1]).toMatchObject({ testo: '', frase: FRASI.fine });
  });
  it('rampa (C-18): testo e frase dell\'annuncio del timer, non della prossima serie', () => {
    const b = banco();
    b.avvia({ sec: 60, label: 'Rampa · Hack squat', tipo: 'rampa', annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' } });
    expect(b.finto.messaggi[0]).toMatchObject({
      titolo: 'Rampa · Hack squat', testo: 'Prossima: Rampa · passo 2/3 · 40 kg × 5', fineTitolo: T_FINE.recupero,
      fineTesto: 'Prossima: Rampa · passo 2/3 · 40 kg × 5', frase: 'Vai! Passo di rampa: 40 per 5',
    });
  });
  it('voce off: niente frase, volume e velocità; cambiare livello a recupero in corso rimanda il timer entro un secondo', () => {
    const b = banco();
    b.stato.livello = 'off';
    b.avvia(REC);
    expect(b.finto.messaggi[0]).not.toHaveProperty('frase');
    expect(b.finto.messaggi[0]).not.toHaveProperty('volume');
    expect(b.finto.messaggi[0]).not.toHaveProperty('velocita');
    b.stato.livello = 'media';
    b.orologio.avanza(1000);
    expect(b.tipi()).toEqual(['timer', 'timer']);
    expect(b.finto.messaggi[1]).toMatchObject({ id: 'id1@' + String(b.T0 + 90_000), frase: 'Vai! ' + FRASE, volume: COSTANTI.voce.media });
  });
  it('cambio di annuncio: la prossima serie cambia a recupero in corso → il guscio riceve testo e frase nuovi', () => {
    const b = banco();
    b.avvia(REC);
    b.stato.prossima = 'Chin up · S1/4 · elastico × 4';
    b.stato.frase = 'Chin up, serie 1, 4 ripetizioni';
    b.orologio.avanza(1000);
    expect(b.tipi()).toEqual(['timer', 'timer']);
    expect(b.finto.messaggi[1]).toMatchObject({
      fine: b.T0 + 90_000, testo: 'Prossima: Chin up · S1/4 · elastico × 4', fineTesto: 'Prossima: Chin up · S1/4 · elastico × 4',
      frase: 'Vai! Chin up, serie 1, 4 ripetizioni',
    });
  });
});

describe('±15, fermo, scadenza viva', () => {
  it('+15 e −15: un timer nuovo per il guscio, con la scadenza e la durata giuste', () => {
    const b = banco();
    b.avvia(REC);
    b.orologio.avanza(10_000);
    b.motore.aggiungi(15);
    b.motore.aggiungi(-15);
    b.motore.aggiungi(-15);
    expect(b.finto.messaggi.map((m) => [m['tipo'], m['id'], m['fine'], m['tot']])).toEqual([
      ['timer', 'id1@' + String(b.T0 + 90_000), b.T0 + 90_000, 90],
      ['timer', 'id1@' + String(b.T0 + 105_000), b.T0 + 105_000, 105],
      ['timer', 'id1@' + String(b.T0 + 90_000), b.T0 + 90_000, 90],
      ['timer', 'id1@' + String(b.T0 + 75_000), b.T0 + 75_000, 75],
    ]);
  });
  it('ferma() → «timer-ferma», una volta', () => {
    const b = banco();
    b.avvia(REC);
    b.motore.ferma();
    b.motore.ferma();
    expect(b.tipi()).toEqual(['timer', 'timer-ferma']);
  });
  it('scadenza viva a pagina visibile: i segnali li fa la pagina, il guscio riceve «timer-ferma» e la barra chiude da sola', () => {
    const b = banco();
    b.avvia(REC);
    b.orologio.avanza(90_000);
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer-ferma']);
    expect(b.finto.messaggi[1]).toEqual({ tipo: 'timer-esito', id: 'id1@' + String(b.T0 + 90_000) });
    expect(b.vibrazioni).toEqual(['recupero']);
    expect(b.parlato).toEqual([FRASI.dieci, 'Vai! ' + FRASE]);
    b.orologio.avanza(11_000);
    expect(b.vista.at(-1)).toBeNull();
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer-ferma']);
  });
  it('+15 a timer scaduto: riparte un conto di 15 s, che per il guscio è un timer nuovo', () => {
    const b = banco();
    b.avvia(REC);
    b.orologio.avanza(92_000);
    b.motore.aggiungi(15);
    expect(b.finto.messaggi.at(-1)).toMatchObject({ tipo: 'timer', id: 'id1@' + String(b.T0 + 107_000), fine: b.T0 + 107_000, tot: 15 });
  });
  it('plank vivo: la serie si segna e il recupero che parte arriva al guscio', () => {
    const b = banco();
    b.avvia(PLANK);
    b.orologio.avanza(45_000);
    expect(b.plank).toHaveLength(1);
    expect(b.parlato.at(-1)).toBe(FRASI.stopPlank);
    expect(b.finto.messaggi.at(-1)).toMatchObject({ tipo: 'timer', fine: b.T0 + 105_000, tot: 60, titolo: 'Recupero · Plank' });
  });
});

describe('riconciliazione dopo una scadenza a pagina nascosta', () => {
  it('il guscio ha già avvisato, rientro tardi: niente avviso perso, niente voce né vibrazione; prima timer-esito, poi timer-ferma', () => {
    const b = banco();
    b.avvia(REC);
    b.via();
    b.orologio.avanza(120_000);
    b.avvisatoDalGuscio();
    b.torna();
    expect(b.avvisi).toEqual([]);
    expect(b.parlato).toEqual([]);
    expect(b.vibrazioni).toEqual([]);
    expect(b.vista.at(-1)).toBeNull();
    expect(b.motore.stato()).toBeNull();
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer-ferma']);
    expect(b.finto.messaggi[1]).toEqual({ tipo: 'timer-esito', id: 'id1@' + String(b.T0 + 90_000) });
  });
  it('il guscio ha già avvisato, rientro entro 3 s: «VAI!» col lampo sulla barra, ma senza suoni in ritardo', () => {
    const b = banco();
    b.avvia({ ...REC, cavallo: true });
    b.via();
    b.orologio.avanza(91_500);
    b.avvisatoDalGuscio();
    b.torna();
    expect(b.parlato).toEqual([]);
    expect(b.vibrazioni).toEqual([]);
    expect(b.vista.at(-1)).toMatchObject({ scaduto: true, lampo: true, cavallo: true });   // «VAI / CAVALLO» sulla barra
    expect(b.cavallate()).toBe(0);                               // il galoppo è un suono: l'ha già fatto il guscio
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer-ferma']);
  });
  it('il guscio non ha avvisato (app rimasta in primo piano, permesso negato): avviso perso come nel browser', () => {
    const b = banco();
    b.avvia(REC);
    b.via();
    b.orologio.avanza(120_000);
    b.torna();
    expect(b.avvisi).toEqual([{ tipo: 'recupero', fineAlle: b.T0 + 90_000, label: 'Hack squat', prossima: PROSSIMA }]);
    expect(b.parlato).toEqual([]);
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer-ferma']);
  });
  it('timer-esito che fallisce o risponde a metà: vale «non avvisato»', () => {
    for (const risposta of [{ ok: false, errore: 'interno' }, { ok: true }, { ok: true, avvisato: 'sì' }]) {
      const b = banco({ ponte: { risposte: { 'timer-esito': risposta } } });
      b.avvia(REC);
      b.via();
      b.orologio.avanza(120_000);
      b.torna();
      expect(b.avvisi).toHaveLength(1);
    }
  });
  it('plank già avvisato dal guscio: la serie si segna in silenzio e il recupero parte ancorato alla fine del plank, senza avviso', () => {
    const b = banco();
    b.avvia(PLANK);
    b.via();
    b.orologio.avanza(65_000);                                    // plank finito da 20 s, recupero di 60 s ancora in corso
    b.avvisatoDalGuscio();
    b.torna();
    expect(b.plank).toEqual([['pl', 1, 45, b.T0 + 45_000, false, 's1']]);
    expect(b.avvisi).toEqual([]);
    expect(b.parlato).toEqual([]);
    expect(b.vibrazioni).toEqual([]);
    expect(b.motore.stato()).toMatchObject({ tipo: 'recupero', inizio: b.T0 + 45_000, fine: b.T0 + 105_000, sessId: 's1' });
    expect(b.tipi()).toEqual(['timer', 'timer-esito', 'timer']);
    expect(b.finto.messaggi.at(-1)).toMatchObject({ fine: b.T0 + 105_000, tot: 60, titolo: 'Recupero · Plank' });
  });
  it('plank già avvisato, anche il recupero è passato o la serie non si può segnare: nessun avviso, nessun timer', () => {
    const b = banco();
    b.avvia(PLANK);
    b.via();
    b.orologio.avanza(300_000);
    b.avvisatoDalGuscio();
    b.torna();
    expect(b.plank).toHaveLength(1);
    expect(b.avvisi).toEqual([]);
    expect(b.motore.stato()).toBeNull();
    const c = banco({ esitoPlank: { segnata: false } });
    c.avvia(PLANK);
    c.via();
    c.orologio.avanza(300_000);
    c.avvisatoDalGuscio();
    c.torna();
    expect(c.avvisi).toEqual([]);
    const d = banco({ esitoPlank: { segnata: false } });          // senza il guscio l'avviso resta (C-13)
    d.avvia(PLANK);
    d.via();
    d.orologio.avanza(300_000);
    d.torna();
    expect(d.avvisi).toHaveLength(1);
  });
  it('scaduto a pagina ancora nascosta: un giro del motore non manda nulla (se ne occupa il guscio)', () => {
    const b = banco();
    b.avvia(REC);
    b.via();
    b.orologio.avanza(120_000);
    b.motore.riconcilia();                                        // per esempio l'evento storage di un'altra scheda
    expect(b.tipi()).toEqual(['timer']);
  });
  it('rientro a timer ancora in corso: lo stesso timer non si rimanda', () => {
    const b = banco();
    b.avvia(REC);
    b.via();
    b.orologio.avanza(30_000);
    b.torna();
    expect(b.tipi()).toEqual(['timer']);
  });
});

describe('avvio dell\'app', () => {
  it('nessun timer salvato: un «timer-ferma» solo, che toglie un eventuale conto rimasto nel guscio', () => {
    const b = banco();
    b.motore.riconcilia();
    b.motore.riconcilia();
    expect(b.tipi()).toEqual(['timer-ferma']);
  });
  it('timer salvato e ancora in corso (pagina ricaricata): il guscio lo riceve di nuovo, con lo stesso id', () => {
    const salvato: StatoTimer = { fine: creaOrologioFinto().ora() + 40_000, tot: 90, label: 'Hack squat', v: 2, id: 'abc', tipo: 'recupero' };
    const b = banco({ iniziale: { [CHIAVI_LS.timer]: JSON.stringify(salvato) } });
    b.motore.riconcilia();
    expect(b.finto.messaggi).toHaveLength(1);
    expect(b.finto.messaggi[0]).toMatchObject({ tipo: 'timer', id: 'abc@' + String(salvato.fine), fine: salvato.fine, tot: 90 });
  });
  it('timer della 1.0, senza id: l\'identità è la scadenza', () => {
    const fine = creaOrologioFinto().ora() + 40_000;
    const b = banco({ iniziale: { [CHIAVI_LS.timer]: JSON.stringify({ fine, tot: 60, label: 'Recupero' }) } });
    b.motore.riconcilia();
    expect(b.finto.messaggi[0]).toMatchObject({ id: '@' + String(fine), titolo: 'Recupero' });
  });
});

describe('ponte rotto o senza la capacità', () => {
  it('ponte che lancia: il motore conta, segnala e chiude come sempre', () => {
    const b = banco({ ponte: { rotto: 'lancia' } });
    b.avvia(REC);
    b.orologio.avanza(90_000);
    expect(b.parlato).toEqual([FRASI.dieci, 'Vai! ' + FRASE]);
    expect(b.vibrazioni).toEqual(['recupero']);
    b.via();
    b.avvia(REC);
    b.orologio.avanza(120_000);
    b.torna();
    expect(b.avvisi).toHaveLength(1);
  });
  it('senza osservatore (il browser): nessun messaggio, stessi effetti', () => {
    const b = banco({ senzaNativo: true });
    b.avvia(REC);
    b.motore.aggiungi(15);
    b.orologio.avanza(105_000);
    b.motore.ferma();
    expect(b.finto.messaggi).toEqual([]);
    expect(b.parlato).toEqual([FRASI.dieci, 'Vai! ' + FRASE]);
  });
});

describe('motore.dopoStato e fraseScadenza', () => {
  it('dopoStato: lo stato rimasto a ogni giro, null dopo ferma(); un osservatore che lancia non ferma il conto', () => {
    const orologio = creaOrologioFinto();
    const visti: (number | null)[] = [];
    let lancia = false;
    const effetti: string[] = [];
    const motore = creaMotoreTimer({
      ora: orologio.ora, pianifica: orologio.pianifica, annulla: orologio.annulla, storage: null, visibile: () => true,
      esegui: (e) => { effetti.push(e.k); }, dopoCambio: () => undefined, uid: () => 'x',
      dopoStato: (t) => { visti.push(t ? t.fine : null); if (lancia) throw new Error('osservatore rotto'); },
    });
    const T0 = orologio.ora();
    motore.avvia({ sec: 30, label: 'R', tipo: 'recupero' });
    expect(visti).toEqual([T0 + 30_000]);
    expect(effetti).toEqual(['mostra']);                          // gli effetti del giro vengono prima dell'osservatore
    orologio.avanza(2000);
    expect(visti).toEqual([T0 + 30_000, T0 + 30_000, T0 + 30_000]);
    lancia = true;
    orologio.avanza(1000);
    lancia = false;
    orologio.avanza(1000);
    expect(visti).toHaveLength(5);
    motore.aggiungi(15);
    expect(visti.at(-1)).toBe(T0 + 45_000);
    motore.ferma();
    expect(visti.at(-1)).toBeNull();
  });
  it('fraseScadenza: plank, cavallo, rampa (mai cavallo), recupero; col plank la prossima non si legge', () => {
    const t = (x: Partial<StatoTimer>): StatoTimer => ({ fine: 0, tot: 60, label: 'R', ...x });
    expect(fraseScadenza(t({ tipo: 'plank' }), () => { throw new Error('non serve'); })).toBe(FRASI.stopPlank);
    expect(fraseScadenza(t({ modo: 'plank', exId: 'pl', idx: 0 }), () => 'x')).toBe(FRASI.stopPlank);
    expect(fraseScadenza(t({ tipo: 'recupero' }), () => FRASE)).toBe('Vai! ' + FRASE);
    expect(fraseScadenza(t({ tipo: 'recupero', cavallo: true }), () => FRASE)).toBe(FRASI.esercizioFinito + FRASE);
    expect(fraseScadenza(t({ tipo: 'recupero', cavallo: true }), () => '')).toBe(FRASI.fine);
    expect(fraseScadenza(t({ tipo: 'rampa', cavallo: true }), () => 'Passo di rampa: 40 per 5')).toBe('Vai! Passo di rampa: 40 per 5');
  });
});
