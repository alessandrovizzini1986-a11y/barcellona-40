// Gli adattatori che nell'app Android prendono il posto delle API del browser: voce (speechSynthesis), schermo (wake
// lock) e aptica (navigator.vibrate). Col ponte finto: presente, rotto, risposta ok:false, capacità mancante.
// Senza ponte valgono gli adattatori di sempre, coi loro test (tests/pwa/feedback.test.ts, schermo.test.ts).
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS, COSTANTI, HAP } from '../../src/costanti.ts';
import { creaAptica } from '../../src/feedback/aptica.ts';
import { creaVoceNativa } from '../../src/feedback/voce.ts';
import { creaPonte } from '../../src/nativo/ponte.ts';
import { creaControlloSchermoNativo } from '../../src/schermo/controllo-nativo.ts';
import type { FirmaAptica, StatoSchermo } from '../../src/types.ts';
import { installaPonteFinto, type OpzioniPonteFinto } from '../fabbrica/ponte-finto.ts';
import { creaStorageFinto } from '../fabbrica/storage-finto.ts';

function banco(o: OpzioniPonteFinto = {}) {
  const win = {};
  const finto = installaPonteFinto(o, win);
  const doc = { visibilityState: 'visible' };
  return { finto, ponte: creaPonte(win), doc: doc as unknown as Document, nascondi: () => { doc.visibilityState = 'hidden'; } };
}
const KO = { ok: false, errore: 'interno' };

describe('voce nativa', () => {
  function voce(o: OpzioniPonteFinto = {}, iniziale: Record<string, string> = {}, sessione: string | null = 's1') {
    const b = banco(o);
    const storage = creaStorageFinto(iniziale);
    return { ...b, storage, voce: creaVoceNativa({ ponte: b.ponte, doc: b.doc, storage, sessioneCorrente: () => sessione }) };
  }
  const scelta = (lvl: string, sess: string | null): Record<string, string> => ({ [CHIAVI_LS.voce]: JSON.stringify({ lvl, sess }) });
  const parlate = (b: ReturnType<typeof voce>): unknown[] => b.finto.messaggi.filter((m) => m.tipo === 'voce');

  it('parla col messaggio «voce»: testo, volume del livello e velocità di COSTANTI.voce', () => {
    const b = voce();
    b.voce.parla('Vai! Hack squat, serie 2');
    expect(b.finto.messaggi).toEqual([{ tipo: 'voce', testo: 'Vai! Hack squat, serie 2', volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate }]);
    const media = voce({}, scelta('media', 's1'));
    media.voce.parla('Dieci secondi');
    expect(parlate(media)).toEqual([{ tipo: 'voce', testo: 'Dieci secondi', volume: COSTANTI.voce.media, velocita: COSTANTI.voce.rate }]);
  });
  it('livello off: silenzio, salvo il livello forzato (la prova del pannello)', () => {
    const b = voce({}, scelta('off', 's1'));
    expect(b.voce.livello()).toBe('off');
    b.voce.parla('Vai!');
    expect(parlate(b)).toEqual([]);
    b.voce.parla('Vai!', 'bassa');
    expect(parlate(b)).toEqual([{ tipo: 'voce', testo: 'Vai!', volume: COSTANTI.voce.bassa, velocita: COSTANTI.voce.rate }]);
  });
  it('niente frasi da nascosta: a pagina nascosta la frase la dice il guscio, col timer', () => {
    const b = voce();
    b.nascondi();
    b.voce.parla('Vai!');
    b.voce.parla('Vai!', 'media');
    expect(b.finto.messaggi).toEqual([]);
  });
  it('INV-135 come la voce del browser: il livello vale per la sua seduta; una scelta senza seduta si lega alla prima', () => {
    expect(voce({}, scelta('media', 'altra')).voce.livello()).toBe('bassa');
    const b = voce({}, scelta('media', null));
    expect(b.voce.livello()).toBe('media');
    expect(b.storage.dati()[CHIAVI_LS.voce]).toBe(JSON.stringify({ lvl: 'media', sess: null }));    // livello() non scrive
    b.voce.sblocca();
    expect(b.storage.dati()[CHIAVI_LS.voce]).toBe(JSON.stringify({ lvl: 'media', sess: 's1' }));
    const c = voce({}, scelta('media', null));
    c.voce.parla('Vai!');                                       // anche parla() lega
    expect(c.storage.dati()[CHIAVI_LS.voce]).toBe(JSON.stringify({ lvl: 'media', sess: 's1' }));
    c.voce.impostaLivello('off', null);
    expect(c.storage.dati()[CHIAVI_LS.voce]).toBe(JSON.stringify({ lvl: 'off', sess: null }));
  });
  it('zitta() manda «voce-zitta»', () => {
    const b = voce();
    b.voce.zitta();
    expect(b.finto.messaggi).toEqual([{ tipo: 'voce-zitta' }]);
  });
  it('disponibile(): lo chiede finché il motore del telefono non è pronto, poi non lo chiede più', () => {
    const b = voce({ risposte: { 'voce-stato': { ok: true, pronta: false, italiano: false } } });
    expect(b.voce.disponibile()).toBe(false);
    expect(b.voce.disponibile()).toBe(false);
    b.finto.risposte['voce-stato'] = { ok: true, pronta: true, italiano: true };
    expect(b.voce.disponibile()).toBe(true);
    expect(b.voce.disponibile()).toBe(true);
    expect(b.finto.messaggi).toEqual([{ tipo: 'voce-stato' }, { tipo: 'voce-stato' }, { tipo: 'voce-stato' }]);
  });
  it('motore senza voce italiana (voce-stato): la voce c\'è e parla, senzaItaliano() lo dice; non pronta, non lo dice ancora', () => {
    const b = voce({ risposte: { 'voce-stato': { ok: true, pronta: true, italiano: false } } });
    expect(b.voce.senzaItaliano?.()).toBe(true);
    expect(b.voce.disponibile()).toBe(true);
    b.voce.parla('Vai!');
    expect(parlate(b)).toHaveLength(1);
    expect(voce().voce.senzaItaliano?.()).toBe(false);
    const fredda = voce({ risposte: { 'voce-stato': { ok: true, pronta: false, italiano: false } } });
    expect(fredda.voce.senzaItaliano?.()).toBe(false);
    fredda.finto.risposte['voce-stato'] = { ok: true, pronta: true, italiano: false };
    expect(fredda.voce.senzaItaliano?.()).toBe(true);
  });
  it('ponte rotto o voce non pronta: nessuna eccezione, nessuna frase, non disponibile', () => {
    const rotto = voce({ rotto: 'lancia' });
    expect(rotto.voce.disponibile()).toBe(false);
    expect(() => { rotto.voce.sblocca(); rotto.voce.parla('Vai!'); rotto.voce.zitta(); }).not.toThrow();
    const nonPronta = voce({ risposte: { 'voce-stato': KO, voce: { ok: false, errore: 'voce-non-pronta' } } });
    expect(nonPronta.voce.disponibile()).toBe(false);
    expect(() => { nonPronta.voce.parla('Vai!'); }).not.toThrow();
  });
  it('localStorage che lancia: livello «bassa» e si parla lo stesso', () => {
    const b = banco();
    const rotto = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const v = creaVoceNativa({ ponte: b.ponte, doc: b.doc, storage: rotto, sessioneCorrente: () => null });
    expect(v.livello()).toBe('bassa');
    v.impostaLivello('media', null);
    v.parla('Vai!');
    expect(b.finto.messaggi).toHaveLength(1);
  });
});

describe('schermo nativo', () => {
  it('attivo e libero col messaggio «schermo», senza gesti; chi ascolta viene avvisato a ogni cambio', () => {
    const b = banco();
    const c = creaControlloSchermoNativo(b.ponte);
    const visti: StatoSchermo[] = [];
    const smetti = c.suCambio((s) => { visti.push(s); });
    expect(c.stato()).toBe('libero');
    c.imposta(true);
    expect(c.stato()).toBe('attivo');
    c.imposta(false);
    expect(c.stato()).toBe('libero');
    expect(b.finto.messaggi).toEqual([{ tipo: 'schermo', acceso: true }, { tipo: 'schermo', acceso: false }]);
    expect(visti).toEqual(['attivo', 'libero']);
    smetti();
    c.imposta(true);
    expect(visti).toHaveLength(2);
  });
  it('il gestore chiama imposta() a ogni tocco: il messaggio parte solo quando la richiesta cambia', () => {
    const b = banco();
    const c = creaControlloSchermoNativo(b.ponte);
    c.imposta(false);
    c.imposta(true);
    c.imposta(true);
    c.imposta(true);
    expect(b.finto.messaggi).toEqual([{ tipo: 'schermo', acceso: true }]);
  });
  it('il guscio dice di no: resta libero, nessuno viene avvisato, e alla chiamata dopo si ritenta', () => {
    const b = banco({ risposte: { schermo: KO } });
    const c = creaControlloSchermoNativo(b.ponte);
    const visti: StatoSchermo[] = [];
    c.suCambio((s) => { visti.push(s); });
    c.imposta(true);
    expect(c.stato()).toBe('libero');
    expect(visti).toEqual([]);
    b.finto.risposte['schermo'] = { ok: true };
    c.imposta(true);
    expect(c.stato()).toBe('attivo');
    expect(b.finto.messaggi).toHaveLength(2);
  });
  it('ponte rotto: mai un\'eccezione, sempre libero; distruggi() spegne', () => {
    const rotto = creaControlloSchermoNativo(banco({ rotto: 'lancia' }).ponte);
    expect(() => { rotto.imposta(true); rotto.distruggi(); }).not.toThrow();
    expect(rotto.stato()).toBe('libero');
    const b = banco();
    const c = creaControlloSchermoNativo(b.ponte);
    c.imposta(true);
    c.distruggi();
    expect(c.stato()).toBe('libero');
    expect(b.finto.messaggi.at(-1)).toEqual({ tipo: 'schermo', acceso: false });
  });
});

describe('aptica nativa', () => {
  function nav(esito = true) {
    const chiamate: number[][] = [];
    return { chiamate, nav: { vibrate: (p: number[]) => { chiamate.push(p); return esito; } } as unknown as Navigator };
  }

  it('con la capacità «aptica»: il messaggio «vibra» con gli stessi schemi di HAP, e navigator.vibrate non si tocca', () => {
    const b = banco(), n = nav();
    const a = creaAptica({ nav: n.nav, doc: b.doc, ponte: b.ponte });
    expect(a.tipo).toBe('vibrate');
    for (const f of Object.keys(HAP) as FirmaAptica[]) expect(a.vibra(f, f === 'recupero' ? 'sistema' : 'tocco')).toBe(true);
    expect(b.finto.messaggi).toEqual(Object.values(HAP).map((schema) => ({ tipo: 'vibra', schema })));
    expect(n.chiamate).toEqual([]);
  });
  it('vibra anche dove navigator.vibrate non c\'è', () => {
    const b = banco();
    const a = creaAptica({ nav: {} as Navigator, doc: b.doc, ponte: b.ponte });
    expect(a.tipo).toBe('vibrate');
    expect(a.vibra('serie', 'tocco')).toBe(true);
    expect(b.finto.messaggi).toEqual([{ tipo: 'vibra', schema: [22] }]);
  });
  it('risposta ok:false → ripiega su navigator.vibrate; senza nemmeno quello, false', () => {
    const b = banco({ risposte: { vibra: KO } }), n = nav();
    expect(creaAptica({ nav: n.nav, doc: b.doc, ponte: b.ponte }).vibra('recupero', 'sistema')).toBe(true);
    expect(n.chiamate).toEqual([[220, 110, 220]]);
    expect(creaAptica({ nav: {} as Navigator, doc: b.doc, ponte: b.ponte }).vibra('recupero', 'sistema')).toBe(false);
  });
  it('capacità mancante o ponte rotto: l\'aptica del browser, come senza ponte', () => {
    for (const o of [{ capacita: ['voce'] }, { rotto: 'lancia' as const }]) {
      const b = banco(o), n = nav();
      const a = creaAptica({ nav: n.nav, doc: b.doc, ponte: b.ponte });
      expect(a.vibra('tap', 'tocco')).toBe(true);
      expect(n.chiamate).toEqual([[8]]);
      expect(b.finto.messaggi).toEqual([]);
      expect(creaAptica({ nav: {} as Navigator, doc: b.doc, ponte: b.ponte }).tipo).toBe('nessuna');
    }
  });
  it('da nascosta nessuna vibrazione, nemmeno nativa (alla fine del timer ci pensa il guscio)', () => {
    const b = banco();
    b.nascondi();
    expect(creaAptica({ nav: nav().nav, doc: b.doc, ponte: b.ponte }).vibra('recupero', 'sistema')).toBe(false);
    expect(b.finto.messaggi).toEqual([]);
  });
});
