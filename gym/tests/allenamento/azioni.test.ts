// Azioni della vista Allenamento (P08; contratto §3.10, §4.3; C-03, C-13, C-14, C-18, C-42; INV-066, 071, 072, 088,
// 089, 090, 099, 101…110, 126, 127, 131, 139; N-03, N-06, N-13). Servizi finti attorno al dominio vero.
// Le azioni che scrivono restituiscono la promessa di modifica() e chiamano schermo.aggiorna() prima di tornare,
// senza await: tutto ciò che conta è già nel registro quando la chiamata restituisce.
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { azioni, cellaDi, creaAzioniSerie, impostaValore, spuntaSerie } from '../../src/ui/allenamento/azioni.ts';
import { rampeManuali } from '../../src/ui/allenamento/modello.ts';
import { ORA_S1, S, aperta, banco, ms, pos, scheda, seduta, tutteFatte } from './aiuti.ts';

const OGGI = '2026-11-16';

/** L'azione ha finito il gesto in modo sincrono: schermo.tocco e schermo.aggiorna in coda, nient'altro dopo. */
function gestoChiuso(r: readonly string[]): void {
  expect(r.slice(-2)).toEqual(['schermo.tocco', 'schermo.aggiorna']);
}

describe('spunta (INV-088…098, §4.3)', () => {
  it('prima serie: la seduta nasce dentro modifica, inizio = adesso, toast, recupero; promessa del commit', () => {
    const b = banco();
    const p = spuntaSerie(b.s, 'hack-squat', 0);
    expect(p).toBeInstanceOf(Promise);
    expect(p).toBe(b.promesse[0]);
    expect(b.modifiche).toEqual(['serie-fatta']);
    const ses = b.stato.sessioni[0];
    expect(ses).toMatchObject({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T18:00:00'), chiusa: false });
    expect(ses?.esercizi['hack-squat']).toEqual([S(10, 6), S(null, null, false), S(null, null, false), S(null, null, false)]);
    expect(b.toast.map((t) => t.testo)).toEqual(['Sessione iniziata alle 18:00 ⏱️']);
    expect(b.vibra).toEqual(['serie']);
    expect(b.avvii).toEqual([{ sec: 150, label: 'Hack squat', tipo: 'recupero', cavallo: false }]);
    // ordine: modifica → effetti → avviso perso → schermo
    const r = b.registro;
    expect(pos(r, 'modifica:serie-fatta')).toBeLessThan(pos(r, 'motore.avvia'));
    expect(pos(r, 'motore.avvia')).toBeLessThan(pos(r, 'avvisoPerso.chiudi'));
    expect(pos(r, 'avvisoPerso.chiudi')).toBeLessThan(pos(r, 'schermo.tocco'));
    gestoChiuso(r);
  });

  it('valori dal modello: lo scritto vince sul target; il corpo libero salva kg null (INV-078, INV-088)', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
      esercizi: { 'hack-squat': [S(12.5, null, false)], 'chin-up': [] } }));
    void spuntaSerie(b.s, 'hack-squat', 0);
    expect(b.stato.sessioni[0]?.esercizi['hack-squat']?.[0]).toEqual(S(12.5, 6));
    void spuntaSerie(b.s, 'chin-up', 0);
    expect(b.stato.sessioni[0]?.esercizi['chin-up']?.[0]).toEqual(S(null, 5));
  });

  it('serie MAX senza ripetizioni: niente salvataggio, vibrazione annulla, cassetto sulle reps, toast (INV-089)', () => {
    const b = banco();
    const p = spuntaSerie(b.s, 'hack-squat', 3);
    expect(p).toBeInstanceOf(Promise);
    expect(b.modifiche).toEqual([]);
    expect(b.registro.filter((x) => x !== 'contesto').slice(0, 3)).toEqual(['vibra:annulla', 'cassetto.apri:hack-squat:3:reps',
      'toast:Serie MAX: scrivi quante ripetizioni hai fatto']);
    expect(b.toast[0]?.stile).toBe('warn');
  });

  it('superset pos. 1: «⇄ Subito …», nessun timer (INV-096); pos. 2: «Giro 1 fatto · recupero» (INV-097)', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:00:00'),
      esercizi: tutteFatte(b.dominio, scheda(2), 6, 'A', 4) }));
    void spuntaSerie(b.s, 'australian-pull-up', 0);
    expect(b.avvii).toEqual([]);
    expect(b.toast.map((t) => t.testo)).toEqual(['⇄ Subito Push up alla sbarra · giro 1 di 3']);
    void spuntaSerie(b.s, 'push-up-sbarra', 0);
    expect(b.avvii).toEqual([{ sec: 90, label: 'Giro 1 fatto · recupero', tipo: 'recupero', cavallo: false }]);
  });

  it('una serie già fatta non si rifà (nessuna scrittura)', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: { 'hack-squat': [S(10, 6)] } }));
    void spuntaSerie(b.s, 'hack-squat', 0);
    expect(b.modifiche).toEqual([]);
  });
});

describe('togliSpunta (INV-099)', () => {
  it('fatta = false con i valori che restano, vibrazione annulla, timer fermo', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: { 'hack-squat': [S(10, 6)] } }));
    const p = azioni.togliSpunta(b.s, 'hack-squat', 0);
    expect(p).toBe(b.promesse[0]);
    expect(b.modifiche).toEqual(['serie-tolta']);
    expect(b.stato.sessioni[0]?.esercizi['hack-squat']?.[0]).toEqual(S(10, 6, false));
    expect(b.registro).toContain('vibra:annulla');
    expect(b.registro).toContain('motore.ferma');
    gestoChiuso(b.registro);
  });
});

describe('AzioniSerie per il cassetto (C-03, bp-3 §7.6–7.7)', () => {
  it('imposta: valore uguale o vuoto senza seduta → nessuna scrittura; altrimenti serie-valore e la seduta nasce', () => {
    const b = banco();
    const az = creaAzioniSerie(() => b.s);
    void az.imposta({ exId: 'hack-squat', i: 0, campo: 'kg' }, null);
    expect(b.modifiche).toEqual([]);
    const p = az.imposta({ exId: 'hack-squat', i: 0, campo: 'kg' }, 12.5);
    expect(p).toBe(b.promesse[0]);
    expect(b.modifiche).toEqual(['serie-valore']);
    expect(b.stato.sessioni[0]?.esercizi['hack-squat']?.[0]).toEqual(S(12.5, null, false));
    expect(b.stato.sessioni[0]?.inizio).toBeNull();
    expect(b.registro).toContain('avvisoPerso.chiudi');
    gestoChiuso(b.registro);
    void az.imposta({ exId: 'hack-squat', i: 0, campo: 'kg' }, 12.5);
    expect(b.modifiche).toEqual(['serie-valore']);
  });

  it('imposta sul campo «RT fatte» (i = −1): modifica(\'rt\')', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    void impostaValore(b.s, { exId: 'push-up-ginocchia', i: -1, campo: 'reps' }, 35);
    expect(b.modifiche).toEqual(['rt']);
    expect(b.stato.sessioni[0]?.rt?.['push-up-ginocchia']).toEqual({ reps: 35, sec: 0, start: null });
  });

  it('niente kg per il plank, niente indici fuori scheda', () => {
    const b = banco({ ora: ORA_S1 });
    void impostaValore(b.s, { exId: 'plank', i: 0, campo: 'kg' }, 5);
    void impostaValore(b.s, { exId: 'plank', i: 9, campo: 'reps' }, 5);
    void impostaValore(b.s, { exId: 'non-esiste', i: 0, campo: 'reps' }, 5);
    expect(b.modifiche).toEqual([]);
  });

  it('spunta del cassetto = spunta della riga', () => {
    const b = banco();
    void creaAzioniSerie(() => b.s).spunta('hack-squat', 0);
    expect(b.modifiche).toEqual(['serie-fatta']);
  });

  it('cella: valori mostrati, MAX, ultima volta, partner, «fine allenamento» sull\'ultima serie del giorno', () => {
    const b = banco({ sessioni: [seduta({ data: '2026-11-09', giorno: 'A', scheda: 2, settimana: 5, esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 9)] } })] });
    const c = cellaDi(b.s, { exId: 'hack-squat', i: 3, campo: 'reps' });
    // la settimana scorsa la serie a max ha fatto 9 ripetizioni: la progressione alza il carico a 12,5
    expect(c).toMatchObject({ i: 3, campo: 'reps', kg: { valore: 12.5, origine: 'target' }, reps: { valore: null, origine: 'vuoto' },
      fatta: false, max: true, ultimaReps: 9, chiudeIlGiorno: false, partner: null });
    expect(cellaDi(b.s, { exId: 'curl-ez', i: 0, campo: 'kg' })?.partner?.id).toBe('french-press-ez');
    const es = tutteFatte(b.dominio, scheda(2), 6, 'A');
    es['french-press-ez'] = [S(10, 8), S(10, 8), S(null, null, false)];
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: es }));
    expect(cellaDi(b.s, { exId: 'french-press-ez', i: 2, campo: 'kg' })?.chiudeIlGiorno).toBe(true);
    expect(cellaDi(b.s, { exId: 'hack-squat', i: 9, campo: 'kg' })).toBeNull();
    expect(b.modifiche).toEqual([]);
  });
});

describe('inizio, chiusura, annullo (INV-071, 072, 101…103; C-42)', () => {
  it('«Inizia»: inizio = adesso, GPS silenzioso con consenso, vibrazione serie, «Si parte · 18:00 ⏱️»', () => {
    const b = banco({ pref: { geo: true } });
    const p = azioni.inizia(b.s, false);
    expect(p).toBe(b.promesse[0]);
    expect(b.modifiche).toEqual(['inizio']);
    expect(b.stato.sessioni[0]?.inizio).toBe(ms('2026-11-16T18:00:00'));
    expect(b.registro).toContain('luogo.rileva:false');
    expect(b.vibra).toEqual(['serie']);
    expect(b.toast).toEqual([{ testo: 'Si parte · 18:00 ⏱️', stile: 'good' }]);
    gestoChiuso(b.registro);
  });

  it('«Inizia in modalità trainer»: inizio solo se vuoto, niente toast né GPS', () => {
    const b = banco({ pref: { geo: true } });
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: {}, inizio: ms('2026-11-16T17:30:00'), note: 'x' }));
    void azioni.inizia(b.s, true);
    expect(b.stato.sessioni[0]?.inizio).toBe(ms('2026-11-16T17:30:00'));
    expect(b.toast).toEqual([]);
    expect(b.registro).not.toContain('luogo.rileva:false');
  });

  it('chiusura: niente seduta o niente serie → toast warn e nessuna scrittura', () => {
    const b = banco();
    void azioni.chiudiSeduta(b.s);
    expect(b.toast).toEqual([{ testo: 'Nessuna sessione aperta', stile: 'warn' }]);
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: {}, note: 'solo note' }));
    void azioni.chiudiSeduta(b.s);
    expect(b.toast[1]).toEqual({ testo: 'Nessuna serie spuntata: niente da salvare', stile: 'warn' });
    expect(b.modifiche).toEqual([]);
  });

  it('chiusura: il Contesto si rilegge DOPO modifica(\'chiusura\') (C-42); timer fermo, obiettivo, toast finale', () => {
    const b = banco();
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:15:00'),
      esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] } }));
    const p = azioni.chiudiSeduta(b.s);
    expect(p).toBe(b.promesse[0]);
    expect(b.stato.sessioni[0]).toMatchObject({ chiusa: true, fine: ms('2026-11-16T18:00:00') });
    const r = b.registro;
    const iModifica = pos(r, 'modifica:chiusura');
    expect(r.indexOf('contesto', iModifica)).toBeGreaterThan(iModifica);
    expect(r.indexOf('motore.ferma', iModifica)).toBeGreaterThan(iModifica);
    expect(pos(r, 'cassetto.chiudi')).toBeLessThan(iModifica);
    // tutte a target: un solo obiettivo, il primo dell'elenco (INV-101)
    expect(b.feste.map((f) => f.testo)).toEqual(['SEDUTA PERFETTA · 100% DEI TARGET']);
    expect(b.toast.at(-1)).toEqual({ testo: 'Sessione salvata · 4 serie · 45 min · 🎯 100%', stile: 'good' });
    gestoChiuso(r);
  });

  it('annullo: conferma solo con serie segnate; «no» non cambia nulla; «sì» toglie la seduta e ferma il timer', () => {
    const conSerie = () => aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: { 'hack-squat': [S(10, 6), S(10, 6)] } });
    const no = banco({ conferma: false });
    no.stato.sessioni.push(conSerie());
    void azioni.annullaSeduta(no.s);
    expect(no.registro).toContain('conferma:Butto via la sessione in corso (2 serie segnate)? Non finisce nello storico.');
    expect(no.modifiche).toEqual([]);
    const si = banco();
    si.stato.sessioni.push(conSerie());
    const p = azioni.annullaSeduta(si.s);
    expect(p).toBe(si.promesse[0]);
    expect(si.stato.sessioni).toEqual([]);
    expect(si.registro).toContain('motore.ferma');
    expect(si.toast.at(-1)).toEqual({ testo: 'Sessione annullata: niente è stato salvato', stile: 'good' });
    const vuota = banco();
    void azioni.annullaSeduta(vuota.s);
    expect(vuota.toast).toEqual([{ testo: 'Nessuna sessione da annullare', stile: 'warn' }]);
  });
});

describe('azioni senza scrittura', () => {
  it('cambio giorno: nessuna scrittura, fisarmonica e rampe manuali azzerate, cassetto chiuso (INV-066, INV-074)', () => {
    const b = banco();
    b.s.ui.aperti.add('x');
    b.s.ui.attivoPrima = 'hack-squat';
    rampeManuali(b.s.ui).set('hack-squat', false);
    azioni.cambiaGiorno(b.s, 'B');
    expect(b.modifiche).toEqual([]);
    expect(b.s.ui.giorno).toBe('B');
    expect(b.s.ui.aperti.size).toBe(0);
    expect(rampeManuali(b.s.ui).size).toBe(0);
    expect(b.s.ui.attivoPrima).toBeNull();
    expect(b.registro).toEqual(['vibra:tap', 'cassetto.chiudi', 'invalida:ui']);
  });

  it('livello della voce: scrive solo gym_voce, mai la seduta (N-03); conferma parlata (INV-139)', () => {
    const b = banco();
    azioni.livelloVoce(b.s, 'media');
    expect(b.modifiche).toEqual([]);
    expect(b.registro).toContain('voce.livello:media:null');
    expect(b.parlato).toEqual([{ testo: 'Voce media', livello: 'media' }]);
    azioni.livelloVoce(b.s, 'off');
    expect(b.parlato).toHaveLength(1);
  });

  it('prova della voce: «Vai! » + la frase della prossima serie', () => {
    const b = banco();
    azioni.provaVoce(b.s);
    expect(b.parlato).toEqual([{ testo: 'Vai! Hack squat, serie 1, 10 per lato, 6 ripetizioni', livello: 'bassa' }]);
  });

  it('modalità dello schermo: gym_schermo_v1 via impostaModalita', () => {
    const b = banco();
    azioni.modalitaSchermo(b.s, 'timer');
    expect(b.modifiche).toEqual([]);
    expect(b.registro).toContain('schermo.modalita:timer');
  });

  it('timer di riscaldamento e stretching: nessuna seduta creata (INV-105, INV-106)', () => {
    const b = banco();
    void azioni.warmGo(b.s, 0);
    void azioni.stretchGo(b.s);
    expect(b.modifiche).toEqual([]);
    expect(b.avvii).toEqual([{ sec: 480, label: 'Aerobico', tipo: 'riscaldamento' }, { sec: 600, label: 'Stretching', tipo: 'stretching' }]);
    expect(b.toast.map((t) => t.testo)).toEqual(['Timer riscaldamento avviato', 'Timer stretching avviato']);
  });

  it('dalla Scheda 3 il timer del riscaldamento annuncia ciò che viene dopo davvero: il passo dopo; poi avvicinamento o serie li dice la scadenza', async () => {
    const b = banco({ cat: catalogo, ora: '2026-12-28T18:00:00', giorno: 'A' });
    void azioni.warmGo(b.s, 0);                                     // resta la mobilità
    expect(b.avvii[0]).toEqual({ sec: 480, label: 'Aerobico', tipo: 'riscaldamento',
      annuncio: { testo: 'Riscaldamento · Mobilità · 7′', frase: 'Mobilità, 7 minuti' } });
    await azioni.warm(b.s, 0);
    void azioni.warmGo(b.s, 1);                                     // dopo l\'ultimo passo: niente di fissato all\'avvio
    expect(b.avvii[1]).toEqual({ sec: 420, label: 'Mobilità', tipo: 'riscaldamento' });
    // …alla scadenza la voce legge il prossimo passo di allora: la rampa consigliata della leg press
    expect(b.s.allenamento.fraseProssima()).toBe('Vertical leg press. Passo di rampa: 75 per 6');
    expect(b.s.allenamento.testoProssima()).toBe('rampa 75 × 6 · Vertical leg press');
    rampeManuali(b.s.ui).set('vertical-leg-press', false);          // rampa chiusa a mano: la prima serie, come sempre
    expect(b.s.allenamento.fraseProssima()).toMatch(/^Vertical leg press, serie 1,/);
    await spuntaSerie(b.s, 'vertical-leg-press', 0);                // a seduta cominciata il riscaldamento non si ripropone
    await azioni.warm(b.s, 0);
    void azioni.warmGo(b.s, 1);
    expect(b.avvii.at(-1)).toEqual({ sec: 420, label: 'Mobilità', tipo: 'riscaldamento' });
  });

  it('il timer di un passo non annuncia mai un passo precedente: mobilità avviata con l\'aerobico non spuntato', () => {
    const b = banco({ cat: catalogo, ora: '2026-12-28T18:00:00', giorno: 'A' });
    void azioni.warmGo(b.s, 1);                                     // dall\'elenco: ▶ 7′ sulla mobilità, aerobico non spuntato
    expect(b.avvii[0]).toEqual({ sec: 420, label: 'Mobilità', tipo: 'riscaldamento' });
  });

  it('un esercizio saltato mentre il timer del riscaldamento corre: alla scadenza si annuncia quello che viene dopo davvero', async () => {
    const b = banco({ cat: catalogo, ora: '2026-12-28T18:00:00', giorno: 'A' });
    await azioni.warm(b.s, 0);
    void azioni.warmGo(b.s, 1);
    expect(b.s.allenamento.fraseProssima()).toMatch(/^Vertical leg press\. Passo di rampa/);
    await azioni.salta(b.s, 'vertical-leg-press');                  // leg press occupata: ⏭ dall\'elenco, a timer in corso
    expect(b.timer.t?.annuncio).toBeUndefined();
    expect(b.s.allenamento.fraseProssima()).not.toContain('leg press');
    expect(b.s.allenamento.fraseProssima()).toMatch(/^Chin up/);
  });
});

describe('riscaldamento, note, PT, RIR (INV-104…110)', () => {
  it('tick del riscaldamento: niente inizio; tutte fatte → card ridotta; riapertura', () => {
    const b = banco();
    void azioni.warm(b.s, 0);
    void azioni.warm(b.s, 1);
    const ses = b.stato.sessioni[0];
    expect(ses?.warm).toEqual({ w0: true, w1: true });
    expect(ses?.warmOpen).toBe(false);
    expect(ses?.inizio).toBeNull();
    expect(b.vibra).toEqual(['serie', 'serie']);
    void azioni.warmApri(b.s);
    expect(ses?.warmOpen).toBe(true);
    expect(b.vibra).toEqual(['serie', 'serie']);              // la riapertura non vibra (1.0 r.2580)
    void azioni.stretch(b.s);
    expect(ses?.warm?.stretch).toBe(true);
    expect(b.modifiche).toEqual(['warm', 'warm', 'warm', 'warm']);
  });

  it('note: testo vuoto senza seduta → nulla; altrimenti nota-seduta', () => {
    const b = banco();
    void azioni.nota(b.s, '');
    expect(b.modifiche).toEqual([]);
    void azioni.nota(b.s, 'Panca occupata');
    expect(b.modifiche).toEqual(['nota-seduta']);
    expect(b.stato.sessioni[0]?.note).toBe('Panca occupata');
  });

  it('PT della seduta con il toast; PT dell\'esercizio senza; RIR con ri-tocco che toglie', () => {
    const b = banco();
    void azioni.pt(b.s);
    expect(b.toast.at(-1)).toEqual({ testo: '🧑‍🏫 Sessione segnata: seguito dal trainer', stile: 'good' });
    void azioni.pt(b.s);
    expect(b.toast.at(-1)).toEqual({ testo: 'Sessione senza trainer', stile: 'good' });
    void azioni.ptEx(b.s, 'hack-squat');
    expect(b.stato.sessioni[0]?.ptEx).toEqual({ 'hack-squat': true });
    void azioni.ptEx(b.s, 'hack-squat');
    expect(b.stato.sessioni[0]?.ptEx).toEqual({});
    void azioni.rir(b.s, 'hack-squat', 2);
    expect(b.stato.sessioni[0]?.rir).toEqual({ 'hack-squat': 2 });
    void azioni.rir(b.s, 'hack-squat', 2);
    expect(b.stato.sessioni[0]?.rir).toEqual({});
    expect(b.toast).toHaveLength(2);
  });
});

describe('plank (INV-126/127, C-13)', () => {
  it('avvio: la seduta si assicura e il timer riceve sempre il suo id; secondo tocco = annullo', () => {
    const b = banco({ ora: ORA_S1 });
    const p = azioni.plank(b.s, 'plank');
    expect(p).toBeInstanceOf(Promise);
    const id = b.stato.sessioni[0]?.id;
    expect(id).toBeTruthy();
    expect(b.avvii).toEqual([{ sec: 35, label: 'Plank', tipo: 'plank', plank: { exId: 'plank', idx: 0 }, sessId: id }]);
    expect(b.toast).toEqual([{ testo: 'Vai! 35" di tenuta', stile: 'good' }]);
    expect(b.vibra).toEqual(['serie']);
    expect(b.stato.sessioni[0]?.inizio).toBeNull();
    gestoChiuso(b.registro);
    expect(b.registro).not.toContain('invalida:ui');          // il ridisegno arriva dall'evento di modifica
    const da = b.registro.length;
    void azioni.plank(b.s, 'plank');
    const r = b.registro.slice(da);
    expect(r).toContain('motore.ferma');
    expect(b.toast.at(-1)).toEqual({ testo: 'Plank annullato', stile: undefined });
    expect(b.modifiche).toEqual(['inizio']);
    // nessuna modifica: il bottone torna «▶ Avvia…» solo se l'azione chiede il ridisegno (1.0 r.2404)
    expect(pos(r, 'motore.ferma')).toBeLessThan(pos(r, 'invalida:ui'));
    gestoChiuso(r);
  });

  it('seduta già aperta: nessuna scrittura, stesso id, ridisegno chiesto (il bottone diventa «■ Ferma»)', () => {
    const b = banco({ ora: ORA_S1 });
    b.stato.sessioni.push(aperta({ data: '2026-09-07', giorno: 'A', scheda: 1, settimana: 2, id: 'S1-oggi',
      esercizi: { plank: [S(0, 35), S(null, null, false), S(null, null, false)] } }));
    void azioni.plank(b.s, 'plank');
    expect(b.modifiche).toEqual([]);
    expect(b.avvii[0]).toMatchObject({ sessId: 'S1-oggi', plank: { exId: 'plank', idx: 1 } });
    const r = b.registro;
    expect(pos(r, 'motore.avvia')).toBeLessThan(pos(r, 'invalida:ui'));
    gestoChiuso(r);
  });
});

describe('push up a tempo (INV-131, N-06)', () => {
  it('Parti → inizio e start; Pausa → secondi accumulati; Chiudi → reps al target, festa sotto gli 8′', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    void azioni.rtParti(b.s, 'push-up-ginocchia');
    const ses = b.stato.sessioni[0];
    expect(ses?.rt?.['push-up-ginocchia']).toEqual({ reps: null, sec: 0, start: ms(ORA_S1) });
    expect(ses?.inizio).toBe(ms(ORA_S1));
    b.ora.adesso += 100_000;
    void azioni.rtPausa(b.s, 'push-up-ginocchia');
    expect(ses?.rt?.['push-up-ginocchia']).toEqual({ reps: null, sec: 100, start: null });
    void azioni.rtParti(b.s, 'push-up-ginocchia');
    b.ora.adesso += 200_000;
    void azioni.rtChiudi(b.s, 'push-up-ginocchia');
    expect(ses?.rt?.['push-up-ginocchia']).toEqual({ reps: 30, sec: 300, start: null });
    expect(b.feste).toEqual([{ icona: '⚡', testo: 'SOTTO GLI 8 MINUTI', firma: 'pr', n: 40 }]);
    expect(b.toast.at(-1)).toEqual({ testo: '30 RT in 5\' 0"', stile: 'good' });
    expect(b.vibra).toEqual(['serie', 'tap', 'serie']);
    expect(b.modifiche).toEqual(['rt', 'rt', 'rt', 'rt']);
    // N-06: solo la politica dello schermo, mai un lock forzato
    expect(b.registro.filter((x) => x.startsWith('schermo.'))).toEqual(Array(8).fill(0).map((_, k) => (k % 2 ? 'schermo.aggiorna' : 'schermo.tocco')));
  });

  it('oltre gli 8′: vibrazione esercizio, nessuna festa', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    void azioni.rtParti(b.s, 'push-up-ginocchia');
    b.ora.adesso += 500_000;
    void azioni.rtChiudi(b.s, 'push-up-ginocchia');
    expect(b.feste).toEqual([]);
    expect(b.vibra.at(-1)).toBe('esercizio');
  });
});

describe('rampa (bp-4 §7.5, C-18, N-13)', () => {
  it('passo 1 di 2: timer «rampa» di 60 s con l\'annuncio del passo dopo, niente cavallo né inizio', () => {
    const b = banco();
    const p = azioni.rampaSpunta(b.s, 'hack-squat', 0);
    expect(p).toBe(b.promesse[0]);
    expect(b.modifiche).toEqual(['rampa']);
    const ses = b.stato.sessioni[0];
    expect(ses?.rampa).toEqual({ 'hack-squat': [{ kg: 5, rip: 6, fatta: true }, { kg: 7.5, rip: 4, fatta: false }] });
    expect(ses?.inizio).toBeNull();
    expect(ses?.esercizi['hack-squat']?.every((x) => !x.fatta)).toBe(true);
    expect(b.avvii).toEqual([{
      sec: 60, label: 'Rampa · Hack squat', tipo: 'rampa', cavallo: false,
      annuncio: { testo: 'Rampa · passo 2/2 · 7,5 kg × 4', frase: 'Passo di rampa: 7 e mezzo per 4' },
    }]);
    expect(b.vibra).toEqual(['tap']);
    expect(b.feste).toEqual([]);
    expect(b.toast).toEqual([]);
    gestoChiuso(b.registro);
  });

  it('ultimo passo: recupero dell\'esercizio «Rampa finita · si parte», senza annuncio; togliere il passo non avvia nulla', () => {
    const b = banco();
    void azioni.rampaSpunta(b.s, 'hack-squat', 0);
    void azioni.rampaSpunta(b.s, 'hack-squat', 1);
    expect(b.avvii[1]).toEqual({ sec: 150, label: 'Rampa finita · si parte', tipo: 'rampa', cavallo: false });
    void azioni.rampaSpunta(b.s, 'hack-squat', 1);
    expect(b.avvii).toHaveLength(2);
    expect(b.stato.sessioni[0]?.rampa?.['hack-squat']?.[1]).toEqual({ kg: 7.5, rip: 4, fatta: false });
  });

  it('passo inesistente o esercizio senza rampa: niente', () => {
    const b = banco();
    void azioni.rampaSpunta(b.s, 'hack-squat', 7);
    void azioni.rampaSpunta(b.s, 'chin-up', 0);
    expect(b.modifiche).toEqual([]);
  });
});

describe('le azioni che scrivono restituiscono una Promise e chiudono il gesto senza await (C-03)', () => {
  it('ogni azione', () => {
    const casi: [string, (b: ReturnType<typeof banco>) => Promise<void>][] = [
      ['inizia', (b) => azioni.inizia(b.s, false)], ['rir', (b) => azioni.rir(b.s, 'hack-squat', 1)],
      ['pt', (b) => azioni.pt(b.s)], ['ptEx', (b) => azioni.ptEx(b.s, 'hack-squat')], ['warm', (b) => azioni.warm(b.s, 0)],
      ['warmApri', (b) => azioni.warmApri(b.s)], ['stretch', (b) => azioni.stretch(b.s)], ['nota', (b) => azioni.nota(b.s, 'x')],
      ['rampa', (b) => azioni.rampaSpunta(b.s, 'hack-squat', 0)], ['spunta', (b) => spuntaSerie(b.s, 'hack-squat', 0)],
      ['imposta', (b) => impostaValore(b.s, { exId: 'hack-squat', i: 0, campo: 'reps' }, 7)],
    ];
    for (const [nome, f] of casi) {
      const b = banco();
      const p = f(b);
      expect(p, nome).toBeInstanceOf(Promise);
      expect(p, nome).toBe(b.promesse[0]);
      gestoChiuso(b.registro);
    }
  });
});
