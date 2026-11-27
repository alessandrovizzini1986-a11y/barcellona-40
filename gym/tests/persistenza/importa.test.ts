// Pipeline di import unica (bp-1 §13, §18 P1–P16). INV-001, 002, 203, 248, N-07.
import { describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { statoVuoto } from '../../src/persistenza/avvio.ts';
import { costruisciArchivioPubblico, costruisciBackup } from '../../src/persistenza/esporta.ts';
import { applicaPiano, descriviPiano, modoAmmesso, pianificaImport, preparaImport, type DipImport } from '../../src/persistenza/importa.ts';
import type { EsitoPrepara, Preparato, Sessione, Sorgente, Stato } from '../../src/types.ts';
import { S, istante, seduta, stato, statoV3 } from '../fabbrica/sintetico.ts';
import { ADESSO, ambiente, apri, statoV3Tipico, storicoV2Tipico } from './fabbrica.ts';

const PASS = 'ProvaIronHorse2026xyzQ';
/** decifra finto: la «busta» porta il testo in chiaro in `dati` e la passphrase giusta in `prova`. */
const decifraFinto: DipImport['decifra'] = (busta, pass) => {
  const b = busta as { dati: string; prova: string };
  if (pass === '') return Promise.reject(Object.assign(new Error('Scrivi la passphrase.'), { codice: 'passphrase-vuota' }));
  if (pass !== b.prova) return Promise.reject(Object.assign(new Error('Passphrase sbagliata o file danneggiato.'), { codice: 'passphrase-errata' }));
  return Promise.resolve(b.dati);
};
const busta = (dentro: unknown, contenuto: 'backup' | 'archivio' = 'backup'): string => JSON.stringify({
  formato: 'ironhorse-cifrato', v: 1, contenuto, kdf: { nome: 'PBKDF2', hash: 'SHA-256', iterazioni: 100000, sale: 'x' }, iv: 'y',
  dati: typeof dentro === 'string' ? dentro : JSON.stringify(dentro), prova: PASS,
});
const dip = (o: Partial<DipImport> = {}): DipImport => ({ cat: catalogo, adesso: ADESSO, decifra: decifraFinto, ...o });
const file = (x: unknown, nome = 'backup.json'): Sorgente => ({ tipo: 'file', nome, testo: typeof x === 'string' ? x : JSON.stringify(x) });
async function pronto(src: Sorgente, d: DipImport = dip()): Promise<Preparato> {
  const e = await preparaImport(src, d);
  if (e.esito !== 'pronto') throw new Error('atteso pronto, trovato ' + e.esito + (e.esito === 'rifiutato' ? ': ' + e.righe.join(' ') : ''));
  return e.preparato;
}
const rifiuto = (e: EsitoPrepara): { codice: string; titolo: string; righe: string[] } => {
  if (e.esito !== 'rifiutato') throw new Error('atteso rifiuto, trovato ' + e.esito);
  return e;
};
const chiusa = (id: string, data = '2026-10-20', fatte = 1): Sessione =>
  seduta({ id, data, settimana: 2, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': Array.from({ length: 4 }, (_, i) => S(12.5, 6, i < fatte)) } });
const inCorso = (id: string, fatte: number): Sessione => ({
  ...seduta({ id, data: '2026-11-25', settimana: 6, giorno: 'B', scheda: 2, inizio: istante('2026-11-25', '09:30'), chiusa: false,
    esercizi: { 'dip-assistiti': Array.from({ length: 6 }, (_, i) => S(-30, 8, i < fatte)) } }),
  fine: null,
});

describe('preparaImport', () => {
  it('P1 backup v3 tipico in unisci su stato vuoto → 21 sedute (20 chiuse + bozza), conferma non necessaria', async () => {
    const p = await pronto(file(statoV3Tipico(), 'palestra-backup-2026-11-20.json'));
    expect(p).toMatchObject({ tipo: 'stato-v3', contenuto: 'backup', aggiornato: null });
    expect(p.stato.sessioni).toHaveLength(21);
    expect(p.registro.some((r) => r.startsWith('Tolte 16 sedute vuote'))).toBe(true);
    const piano = pianificaImport(statoVuoto(), p.stato, modoAmmesso(p.tipo, p.sorgente.tipo, 'unisci'), ADESSO);
    expect(piano).toMatchObject({ aggiunte: expect.any(Array) as unknown, chiusePrima: 0, chiuseDopo: 20, calo: false, haModifiche: true });
    expect(piano.aggiunte).toHaveLength(21);
    const d = descriviPiano(piano);
    expect(d).toMatchObject({ serveConferma: false, pericoloso: false });
    expect(d.righe[0]).toBe('Dal file: 21 sedute nuove, 0 aggiornate, 0 già presenti.');
    const date = p.stato.sessioni.map((s) => s.data);
    expect(date).toEqual([...date].sort());                                // ordinato
  });
  it('P2 storico v2 → unisci forzato anche se chiesto sostituisci, con spiegazione (INV-248)', async () => {
    const p = await pronto(file(storicoV2Tipico(), 'storico.json'));
    expect(p).toMatchObject({ tipo: 'archivio-v2', contenuto: 'archivio', aggiornato: '2026-11-20T17:00:00.000Z' });
    expect(modoAmmesso(p.tipo, 'file', 'sostituisci')).toBe('unisci');
    expect(p.avvisi).toContain('È un archivio pubblicato (solo sedute chiuse): lo unisco ai dati del telefono, non li sostituisce.');
    expect(p.stato.sessioni).toHaveLength(20);
    // bp-1 §13.2 punto 9: i campi sconosciuti in radice (qui aggiornato) non entrano in un'unione e sono nel registro
    expect(p.registro).toContain('Campi in radice del file che un\'unione non porta: aggiornato.');
    const piano = pianificaImport(statoVuoto(), p.stato, 'unisci', ADESSO);
    expect('aggiornato' in applicaPiano(statoVuoto(), p.stato, piano)).toBe(false);
    expect((await pronto(file(statoV3Tipico()))).registro.some((r) => r.startsWith('Campi in radice'))).toBe(false);
  });
  it('modoAmmesso: archivi, salvagente, sito, legacy e mirror sempre unisci; file e snapshot come chiesto', () => {
    expect(modoAmmesso('archivio-v4', 'sito', 'sostituisci')).toBe('unisci');
    expect(modoAmmesso('stato-v3', 'legacy', 'sostituisci')).toBe('unisci');
    expect(modoAmmesso('stato-v3', 'mirror', 'sostituisci')).toBe('unisci');
    expect(modoAmmesso('stato-v4', 'sito', 'sostituisci')).toBe('unisci');
    expect(modoAmmesso('salvagente', 'file', 'sostituisci')).toBe('unisci');
    expect(modoAmmesso('backup-v4', 'file', 'sostituisci')).toBe('sostituisci');
    expect(modoAmmesso('stato-v4', 'snapshot', 'sostituisci')).toBe('sostituisci');
  });
  it('P3 busta senza passphrase → serve-passphrase; giusta → pronto; sbagliata → serve-passphrase con errata', async () => {
    const e = await preparaImport(file(busta(statoV3Tipico())), dip());
    if (e.esito !== 'serve-passphrase') throw new Error(e.esito);
    expect(e.errata).toBe(false);
    expect(e.busta.formato).toBe('ironhorse-cifrato');
    const giusta = await e.ritenta(PASS);
    expect(giusta.esito === 'pronto' && giusta.preparato.stato.sessioni.length).toBe(21);
    const sbagliata = await e.ritenta('sbagliata');
    expect(sbagliata.esito === 'serve-passphrase' && sbagliata.errata).toBe(true);
    const diretta = await preparaImport(file(busta(statoV3Tipico())), dip({ passphrase: PASS }));
    expect(diretta.esito).toBe('pronto');
    const vuota = await preparaImport(file(busta(statoV3Tipico())), dip({ passphrase: '' }));
    expect(vuota.esito === 'serve-passphrase' && !vuota.errata).toBe(true);
  });
  it('P3 errori della decifratura → rifiuti con codice', async () => {
    const con = (codice: string): DipImport['decifra'] => () => Promise.reject(Object.assign(new Error('m ' + codice), { codice }));
    for (const [c, atteso] of [['busta-non-valida', 'busta-non-valida'], ['versione-futura', 'futuro'], ['parametri-fuori-limite', 'parametri'],
      ['crypto-assente', 'crypto-assente'], ['testo-non-utf8', 'busta-non-valida']] as const) {
      const r = rifiuto(await preparaImport(file(busta({})), dip({ passphrase: 'x', decifra: con(c) })));
      expect(r.codice).toBe(atteso);
      expect(r.righe).toEqual(['m ' + c]);
    }
  });
  it('P4 busta dentro busta → rifiuto', async () => {
    const r = rifiuto(await preparaImport(file(busta(busta({ v: 3, sessioni: [] }))), dip({ passphrase: PASS })));
    expect(r.codice).toBe('busta-annidata');
  });
  it('contenuto della busta diverso dal formato trovato → avviso', async () => {
    const p = await pronto(file(busta(storicoV2Tipico(), 'backup')), dip({ passphrase: PASS }));
    expect(p.avvisi.some((a) => a.startsWith('Il file cifrato dichiarava «backup»'))).toBe(true);
    const ok = await pronto(file(busta(costruisciArchivioPubblico(stato([chiusa('a')]), ADESSO), 'archivio')), dip({ passphrase: PASS }));
    expect(ok).toMatchObject({ tipo: 'archivio-v4', contenuto: 'archivio' });
    expect(ok.avvisi.some((a) => a.startsWith('Il file cifrato dichiarava'))).toBe(false);
    expect(ok.aggiornato).toBe(new Date(ADESSO).toISOString());
  });
  it('P5 v:5 → rifiuto «versione più nuova»', async () => {
    const r = rifiuto(await preparaImport(file({ v: 5, sessioni: [] }), dip()));
    expect(r).toMatchObject({ codice: 'futuro', titolo: 'Versione più nuova' });
    expect(r.righe[0]).toContain('versione più nuova di IronHorse');
  });
  it('P6 JSON rotto → messaggio con l\'errore del parser; non oggetto, sconosciuto, troppo grande', async () => {
    const r = rifiuto(await preparaImport(file('{ "v": 3, '), dip()));
    expect(r.codice).toBe('json');
    expect(r.righe[0]).toMatch(/^Il file non è un JSON valido: .+\.$/);
    expect(rifiuto(await preparaImport(file('[1]'), dip())).codice).toBe('non-oggetto');
    expect(rifiuto(await preparaImport(file({ ciao: 1 }), dip())).codice).toBe('sconosciuto');
    expect(rifiuto(await preparaImport(file('x'.repeat(10 * 1024 * 1024 + 1)), dip())).codice).toBe('troppo-grande');
  });
  it('P14 sorgente «sito» con un testo non JSON → rifiuto json (la lettura via rete è di P06)', async () => {
    expect(rifiuto(await preparaImport({ tipo: 'sito', url: 'https://x/storico.enc.json', testo: '<html>' }, dip())).codice).toBe('json');
  });
  it('fatali della validazione → rifiuto con le prime righe di formattaProblemi', async () => {
    const r = rifiuto(await preparaImport(file({ v: 4, sessioni: 'no' }), dip()));
    expect(r).toMatchObject({ codice: 'fatale', titolo: 'Dati non leggibili' });
    expect(r.righe).toEqual(['• sessioni: Manca l\'elenco delle sedute ("sessioni").']);
  });
  it('P16 quarantena dell\'entrante: riportata, conservata nel piano e senza doppioni al secondo import', async () => {
    const g = statoV3Tipico() as unknown as { sessioni: unknown[] };
    g.sessioni.push({ id: 'rotta', data: 'ieri', giorno: 'A', chiusa: true, esercizi: {} });
    const p = await pronto(file(g));
    expect(p.avvisi).toContain('1 seduta non leggibile messa da parte.');
    expect(p.stato.quarantena).toHaveLength(1);
    expect(p.stato.quarantena[0]).toMatchObject({ tipo: 'sessione', sorgente: 'file backup.json' });
    const piano = pianificaImport(statoVuoto(), p.stato, 'unisci', ADESSO);
    const dopo = applicaPiano(statoVuoto(), p.stato, piano);
    expect(dopo.quarantena).toHaveLength(1);
    expect(applicaPiano(dopo, p.stato, pianificaImport(dopo, p.stato, 'unisci', ADESSO)).quarantena).toHaveLength(1);
  });
  it('snapshot: sorgente già oggetto, contenuto «stato»', async () => {
    const p = await pronto({ tipo: 'snapshot', slot: 2, stato: stato([chiusa('a')]) });
    expect(p).toMatchObject({ tipo: 'stato-v4', contenuto: 'stato' });
    expect(p.stato.sessioni).toHaveLength(1);
  });
  it('salvagente (bp-5 §7.3): sceglie lo stato con più sedute chiuse fra IDB, snapshot e chiavi localStorage', async () => {
    const salv = {
      formato: 'ironhorse-salvagente', v: 1, creatoIl: '2026-11-25T10:00:00.000Z', app: 'prova', motivo: 'boot',
      localStorage: { gym_v1: JSON.stringify(statoV3([chiusa('a')])), gym_v1_bak: JSON.stringify(statoV3Tipico()), gym_timer_v1: '{}' },
      idb: { stato: stato([chiusa('a'), chiusa('b')]), meta: {}, snapshot: [{ slot: 0, stato: stato([chiusa('z')]) }] },
    };
    const p = await pronto(file(salv, 'ironhorse-salvagente-2026-11-25.json'));
    expect(p.tipo).toBe('salvagente');
    expect(p.stato.sessioni.filter((s) => s.chiusa)).toHaveLength(20);
    expect(p.registro).toContain('Salvagente: uso gym_v1_bak (20 sedute chiuse).');
    expect(modoAmmesso(p.tipo, 'file', 'sostituisci')).toBe('unisci');
    const vuoto = rifiuto(await preparaImport(file({ formato: 'ironhorse-salvagente', v: 1, localStorage: {}, idb: { errore: 'timeout' } }), dip()));
    expect(vuoto.codice).toBe('fatale');
  });
  it('backup v4 e archivio v4 riconosciuti, migrati e validati dalla stessa pipeline (N-07)', async () => {
    const s = (await pronto(file(statoV3Tipico()))).stato;
    const b = await pronto(file(costruisciBackup(s, 'prova', ADESSO, 2)));
    expect(b.tipo).toBe('backup-v4');
    expect(b.stato).toEqual(s);
  });
  it('INV-002: id arbitrari accettati e confrontati solo per uguaglianza', async () => {
    const p = await pronto(file(statoV3([{ ...chiusa('x'), id: 'Seduta 🐴 n.1' }, { ...chiusa('y'), id: '42' }])));
    expect(p.stato.sessioni.map((s) => s.id).sort()).toEqual(['42', 'Seduta 🐴 n.1']);
  });
  it('C-06: le sedute aperte che entrano hanno l\'ancora completata (inizio ?? mezzogiorno), data e settimana intatte', async () => {
    const aperta = { ...seduta({ id: 'ap', data: '2026-10-10', settimana: 1, giorno: 'B', scheda: 2, inizio: null, chiusa: false, esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6)] } }), fine: null };
    const p = await pronto(file(statoV3([aperta])));
    expect(p.stato.sessioni[0]).toMatchObject({ data: '2026-10-10', settimana: 1, ancora: new Date('2026-10-10T12:00').getTime() });
  });
});

describe('pianificaImport e applicaPiano', () => {
  it('P7 seduta in corso con 5 serie + file con la stessa id e 0 serie → tenuta la locale', () => {
    const loc = stato([chiusa('c1'), inCorso('oggi', 5)]);
    const ent = stato([chiusa('c1'), { ...inCorso('oggi', 0), chiusa: true }]);
    for (const modo of ['unisci', 'sostituisci'] as const) {
      const p = pianificaImport(loc, ent, modo, ADESSO);
      expect(p.tutelata).toBe('oggi');
      expect(p.tenuteLocali).toContain('oggi');
      expect(p.avvisi).toContain('La seduta in corso (Giorno B, 5 serie) resta com\'è.');
      expect(applicaPiano(loc, ent, p).sessioni.find((s) => s.id === 'oggi')).toEqual(inCorso('oggi', 5));
    }
  });
  it('P8 sostituisci con la seduta in corso assente nel file → ricopiata nel nuovo stato', () => {
    const loc = stato([chiusa('c1'), inCorso('oggi', 2)]);
    const ent = stato([chiusa('c9', '2026-10-01')]);
    const p = pianificaImport(loc, ent, 'sostituisci', ADESSO);
    expect(p.rimosse).toEqual(['c1']);
    expect(p).toMatchObject({ calo: false, chiusePrima: 1, chiuseDopo: 1 });
    const dopo = applicaPiano(loc, ent, p);
    expect(dopo.sessioni.map((s) => s.id)).toEqual(['c9', 'oggi']);
    const d = descriviPiano(p);
    expect(d).toMatchObject({ serveConferma: true, pericoloso: true, titolo: 'Sostituisco i dati del telefono' });
    expect(d.righe).toContain('1 seduta del telefono non è nel file: verrà tolta.');
  });
  it('P9 conflitto chiusa/aperta → vince la chiusa; chiusa/chiusa → più serie fatte; pari → (fine ?? inizio), poi la locale', () => {
    const aperta = { ...chiusa('x', '2026-10-20', 4), chiusa: false };
    const chiusaX = chiusa('x', '2026-10-20', 1);
    expect(pianificaImport(stato([aperta]), stato([chiusaX]), 'unisci', ADESSO).sostituite).toEqual(['x']);
    expect(pianificaImport(stato([chiusaX]), stato([aperta]), 'unisci', ADESSO).tenuteLocali).toEqual(['x']);
    const tre = chiusa('x', '2026-10-20', 3);
    expect(pianificaImport(stato([chiusaX]), stato([tre]), 'unisci', ADESSO).sostituite).toEqual(['x']);
    expect(pianificaImport(stato([tre]), stato([chiusaX]), 'unisci', ADESSO).tenuteLocali).toEqual(['x']);
    const tardi = { ...chiusaX, fine: chiusaX.fine! + 60_000, note: 'diversa' };
    expect(pianificaImport(stato([chiusaX]), stato([tardi]), 'unisci', ADESSO).sostituite).toEqual(['x']);
    const pari = { ...chiusaX, note: 'diversa' };
    const p = pianificaImport(stato([chiusaX]), stato([pari]), 'unisci', ADESSO);
    expect(p.tenuteLocali).toEqual(['x']);
    expect(p.haModifiche).toBe(false);
    expect(descriviPiano(p)).toMatchObject({ titolo: 'Niente di nuovo', serveConferma: false, pericoloso: false });
    expect(descriviPiano(p).righe).toContain('1 seduta diversa dal file: tengo quella del telefono.');
    // con qualcosa da aggiungere la conferma serve
    const conNuova = pianificaImport(stato([chiusaX]), stato([pari, chiusa('y', '2026-10-25')]), 'unisci', ADESSO);
    expect(descriviPiano(conNuova)).toMatchObject({ serveConferma: true, pericoloso: false });
  });
  it('P10 luoghi: locale con coordinate + entrante senza → tenute; locale senza + entrante con → completato; nuovi aggiunti', () => {
    const loc: Stato = { ...stato([]), luoghi: [{ id: 'l1', nome: 'Locale', lat: 45, lng: 9 }, { id: 'l2', nome: 'Due' }] };
    const ent: Stato = { ...stato([]), luoghi: [{ id: 'l1', nome: 'Altro nome' }, { id: 'l2', nome: 'Due', lat: 44, lng: 8 }, { id: 'l3', nome: 'Tre' }] };
    expect(applicaPiano(loc, ent, pianificaImport(loc, ent, 'unisci', ADESSO)).luoghi).toEqual([
      { id: 'l1', nome: 'Locale', lat: 45, lng: 9 }, { id: 'l2', nome: 'Due', lat: 44, lng: 8 }, { id: 'l3', nome: 'Tre' },
    ]);
  });
  it('pref del telefono; resoconti: vince il testo locale non vuoto; note: unione, vince il locale; campi sconosciuti solo in sostituisci', () => {
    const loc = { ...stato([]), pref: { geo: true }, resoconti: { '1': 'locale', '2': '' }, note: { a: 1 } } as Stato;
    const ent = { ...stato([]), pref: { geo: false }, resoconti: { '1': 'file', '2': 'dal file', '3': 'nuovo' }, note: { a: 2, b: 3 }, aggiornato: 'x' } as Stato;
    const u = applicaPiano(loc, ent, pianificaImport(loc, ent, 'unisci', ADESSO));
    expect(u).toMatchObject({ pref: { geo: true }, resoconti: { '1': 'locale', '2': 'dal file', '3': 'nuovo' }, note: { a: 1, b: 3 } });
    expect('aggiornato' in u).toBe(false);
    const s = applicaPiano(loc, ent, pianificaImport(loc, ent, 'sostituisci', ADESSO));
    expect((s as unknown as Record<string, unknown>).aggiornato).toBe('x');
    expect(s.pref).toEqual({ geo: true });
  });
  it('P11 calo → pericoloso, poi snapshot pre-import e post-import con consenso', async () => {
    const a = ambiente({ iniziale: { gym_v1: JSON.stringify(statoV3([chiusa('a'), chiusa('b', '2026-10-21'), chiusa('c', '2026-10-22')])) } });
    const { archivio } = await apri(a);
    const ent = stato([chiusa('a')]);
    const p = pianificaImport(archivio.stato, ent, 'sostituisci', ADESSO);
    expect(p).toMatchObject({ calo: true, chiusePrima: 3, chiuseDopo: 1 });
    const d = descriviPiano(p);
    expect(d.pericoloso).toBe(true);
    expect(d.righe).toContain('Attenzione: dopo l\'import avresti 1 sedute chiuse invece di 3. Prima faccio una copia di sicurezza.');
    await archivio.sostituisci(applicaPiano(archivio.stato, ent, p), 'import', { consentiCalo: p.calo });
    expect(archivio.meta.anelli.filter((x) => x !== null).map((x) => x.motivo).sort()).toEqual(['post-import', 'pre-import']);
  });
  it('P12 dopo il commit: evento struttura:true; un dominio finto svuota la cache e il target ricalcolato cambia (audit 3)', async () => {
    const a = ambiente();
    const { archivio } = await apri(a);
    let cache: number | null = null, svuotata = 0;
    const target = (): number => {
      cache ??= archivio.stato.sessioni.filter((s) => s.chiusa).length ? 22.5 : 10;
      return cache;
    };
    archivio.ascolta((e) => { if (e.tipo === 'cambiato' && e.struttura) { cache = null; svuotata++; } });
    expect(target()).toBe(10);
    const p = await pronto(file(statoV3Tipico()));
    await archivio.sostituisci(applicaPiano(archivio.stato, p.stato, pianificaImport(archivio.stato, p.stato, 'unisci', ADESSO)), 'import');
    expect(svuotata).toBe(1);
    expect(target()).toBe(22.5);
  });
  it('P13 archivio dal sito: noAutoRipristino torna false (aggiornaMeta del chiamante, dopo il commit)', async () => {
    const a = ambiente({ iniziale: { gym_noauto: '1' } });
    const { archivio } = await apri(a);
    expect(archivio.meta.noAutoRipristino).toBe(true);
    const p = await pronto({ tipo: 'sito', url: 'https://x/storico.enc.json', testo: JSON.stringify(storicoV2Tipico()) });
    await archivio.sostituisci(applicaPiano(archivio.stato, p.stato, pianificaImport(archivio.stato, p.stato, 'unisci', ADESSO)), 'import');
    if (p.sorgente.tipo === 'sito' && archivio.meta.noAutoRipristino) await archivio.aggiornaMeta({ noAutoRipristino: false });
    expect(archivio.meta.noAutoRipristino).toBe(false);
    expect(a.storage.getItem('gym_noauto')).toBe('1');                    // la chiave della 1.0 non si cancella mai
  });
  it('P15 import ripetuto due volte → la seconda non cambia nulla (haModifiche:false)', async () => {
    const p = await pronto(file(statoV3Tipico()));
    const uno = applicaPiano(statoVuoto(), p.stato, pianificaImport(statoVuoto(), p.stato, 'unisci', ADESSO));
    const due = pianificaImport(uno, p.stato, 'unisci', ADESSO);
    expect(due.haModifiche).toBe(false);
    expect(due.invariate).toHaveLength(21);
    expect(descriviPiano(due)).toMatchObject({ titolo: 'Niente di nuovo', serveConferma: false });
  });
  it('INV-204 «Ripristina dal sito» sullo stesso telefono: le sedute con campi privati (ancora, chiusaIl, rampa…) sono già presenti', async () => {
    const locali = [1, 2, 3].map((i): Sessione => ({
      ...chiusa('c' + String(i), '2026-11-0' + String(i), 2), ancora: istante('2026-11-0' + String(i), '10:00'),
      chiusaIl: istante('2026-11-0' + String(i), '11:00'), warmOpen: true, rampa: { 'hack-squat': [{ kg: 5, rip: 8, fatta: true }] },
    }));
    const st = stato(locali);
    const sito = (sessioni: Sessione[]): Sorgente => ({ tipo: 'sito', url: 'https://x/storico.enc.json', testo: JSON.stringify(costruisciArchivioPubblico(stato(sessioni), ADESSO)) });
    const p = await pronto(sito(locali));
    const piano = pianificaImport(st, p.stato, 'unisci', ADESSO);
    expect(piano).toMatchObject({ invariate: ['c1', 'c2', 'c3'], tenuteLocali: [], sostituite: [], haModifiche: false });
    expect(descriviPiano(piano)).toEqual({
      titolo: 'Niente di nuovo', righe: ['I dati del telefono contengono già tutto quello che c\'è nel file.'], serveConferma: false, pericoloso: false,
    });
    // una seduta nuova sul sito: «3 già presenti», niente conferma, e le locali restano con i loro campi privati
    const p2 = await pronto(sito([...locali, chiusa('c4', '2026-11-04', 2)]));
    const piano2 = pianificaImport(st, p2.stato, 'unisci', ADESSO);
    expect(descriviPiano(piano2)).toMatchObject({ righe: ['Dal file: 1 seduta nuova, 0 aggiornate, 3 già presenti.'], serveConferma: false });
    expect(applicaPiano(st, p2.stato, piano2).sessioni.slice(0, 3)).toEqual(locali);
    // un campo pubblico diverso non è «già presente»: decide scegliVersione
    const cambiata = { ...structuredClone(locali[0]!), note: 'nota di prova' };
    const p3 = await pronto(sito([cambiata, locali[1]!, locali[2]!]));
    expect(pianificaImport(st, p3.stato, 'unisci', ADESSO).invariate).toEqual(['c2', 'c3']);
  });
  it('applicaPiano è pura e le sedute entrate si accodano prima del riordino stabile (C-31)', () => {
    const loc = stato([{ ...chiusa('a', '2026-10-20'), inizio: null }]);
    const ent = stato([{ ...chiusa('b', '2026-10-20'), inizio: null }]);
    const cl = structuredClone(loc), ce = structuredClone(ent);
    const dopo = applicaPiano(loc, ent, pianificaImport(loc, ent, 'unisci', ADESSO));
    expect(dopo.sessioni.map((s) => s.id)).toEqual(['a', 'b']);
    expect(loc).toEqual(cl);
    expect(ent).toEqual(ce);
  });
  it('la decifratura riceve la busta così com\'è e la passphrase', async () => {
    const spia = vi.fn(decifraFinto);
    await preparaImport(file(busta({ v: 3, sessioni: [] })), dip({ passphrase: PASS, decifra: spia }));
    expect(spia).toHaveBeenCalledWith(expect.objectContaining({ formato: 'ironhorse-cifrato', contenuto: 'backup' }), PASS);
  });
});
