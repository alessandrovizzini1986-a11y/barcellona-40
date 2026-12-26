// Ponte verso l'app Android (contratto del ponte, versione 1): rilevamento, info() e capacità, invia() tipizzato,
// eventi, consegna dei file. Col doppio finto di tests/fabbrica: presente, assente, rotto, capacità mancante.
// Da qui non esce mai un'eccezione: null vuol dire «funzione non disponibile».
import { beforeEach, describe, expect, it } from 'vitest';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { EVENTO_NATIVO, attendiInfo, base64, consegnaFile, creaPonte, type EventoNativo } from '../../src/nativo/ponte.ts';
import { installaPonteFinto } from '../fabbrica/ponte-finto.ts';

beforeEach(() => { azzeraDiagnostica(); });

describe('ponte assente (il browser di sempre)', () => {
  it('niente window.IronHorseNativo: non presente, nessuna capacità, invia dà null, ascolta non lancia', () => {
    const p = creaPonte({});
    expect(p.presente).toBe(false);
    expect(p.info()).toBeNull();
    expect(p.ha('voce')).toBe(false);
    expect(p.invia({ tipo: 'pronto' })).toBeNull();
    expect(p.invia({ tipo: 'voce-stato' })).toBeNull();
    p.ascolta(() => undefined)();
    expect(leggiDiagnostica()).toEqual([]);                    // nel browser il ponte non lascia tracce
  });
  it('senza argomento guarda globalThis, dove nei test non c\'è', () => {
    expect(creaPonte().presente).toBe(false);
  });
  it('un oggetto che non è il ponte (senza invia) non conta', () => {
    expect(creaPonte({ IronHorseNativo: { info: () => '{}' } }).presente).toBe(false);
    expect(creaPonte({ IronHorseNativo: 'ciao' }).presente).toBe(false);
  });
});

describe('ponte presente', () => {
  it('info() letta una volta sola, con le capacità; ha() risponde da lì', () => {
    const win = {};
    const f = installaPonteFinto({ capacita: ['voce', 'timer'] }, win);
    let letture = 0;
    const testo = f.info();
    f.info = () => { letture++; return testo; };
    const p = creaPonte(win);
    expect(p.presente).toBe(true);
    expect(p.info()).toEqual({ v: 1, app: { codice: 1, nome: '1.0-finto' }, android: 34, webview: '126.0.0.0', capacita: ['voce', 'timer'] });
    expect(p.ha('voce')).toBe(true);
    expect(p.ha('timer')).toBe(true);
    expect(p.ha('schermo')).toBe(false);                       // capacità mancante
    expect(p.ha('file')).toBe(false);
    expect(letture).toBe(1);
  });
  it('invia() manda il messaggio in JSON e restituisce la risposta con ok:true', () => {
    const win = {};
    const f = installaPonteFinto({}, win);
    const p = creaPonte(win);
    expect(p.invia({ tipo: 'pronto' })).toEqual({ ok: true });
    expect(p.invia({ tipo: 'schermo', acceso: true })).toEqual({ ok: true });
    expect(p.invia({ tipo: 'voce-stato' })?.pronta).toBe(true);
    expect(p.invia({ tipo: 'timer-esito', id: 'x' })).toEqual({ ok: true, avvisato: false, alle: 0 });
    expect(p.invia({ tipo: 'file-salva', nome: 'a.json', mime: 'application/json', base64: 'e30=' })?.dove).toBe('Download');
    expect(p.invia({ tipo: 'permessi' })).toEqual({ ok: true, notifiche: true, svegliaEsatta: true });
    expect(f.messaggi).toEqual([
      { tipo: 'pronto' }, { tipo: 'schermo', acceso: true }, { tipo: 'voce-stato' }, { tipo: 'timer-esito', id: 'x' },
      { tipo: 'file-salva', nome: 'a.json', mime: 'application/json', base64: 'e30=' }, { tipo: 'permessi' },
    ]);
  });
  it('i metodi si chiamano sull\'oggetto iniettato (staccati, Android li rifiuta)', () => {
    const chi: unknown[] = [];
    const nativo = {
      info(this: unknown) { chi.push(this); return '{"v":1,"capacita":[]}'; },
      invia(this: unknown) { chi.push(this); return '{"ok":true}'; },
    };
    const p = creaPonte({ IronHorseNativo: nativo });
    p.info();
    p.invia({ tipo: 'pronto' });
    expect(chi).toEqual([nativo, nativo]);
  });
  it('ok:false (anche col codice d\'errore) → null; in diagnostica il tipo e il codice, mai i dati', () => {
    const win = {};
    installaPonteFinto({ risposte: { voce: { ok: false, errore: 'voce-non-pronta' } } }, win);
    const p = creaPonte(win);
    expect(p.invia({ tipo: 'voce', testo: 'Vai! Hack squat', volume: 0.35, velocita: 1.05 })).toBeNull();
    const voci = leggiDiagnostica();
    expect(voci.map((v) => v.messaggio)).toEqual(['voce: voce-non-pronta']);
    expect(JSON.stringify(voci)).not.toContain('Hack squat');
  });
  it('info() senza capacità, o con campi sbagliati: si legge quel che c\'è, senza lanciare', () => {
    expect(creaPonte({ IronHorseNativo: { info: () => '{"v":1}', invia: () => '{"ok":true}' } }).info()).toBeNull();
    const p = creaPonte({ IronHorseNativo: { info: () => '{"v":"uno","app":7,"capacita":["voce",3,null]}', invia: () => '{"ok":true}' } });
    expect(p.info()).toEqual({ v: 0, app: { codice: 0, nome: '' }, android: 0, webview: '', capacita: ['voce'] });
    expect(p.ha('voce')).toBe(true);
  });
});

describe('ponte rotto: vale come funzione non disponibile', () => {
  it('info() e invia() che lanciano: presente, ma nessuna capacità e null a ogni messaggio', () => {
    const win = {};
    installaPonteFinto({ rotto: 'lancia' }, win);
    const p = creaPonte(win);
    expect(p.presente).toBe(true);
    expect(p.info()).toBeNull();
    expect(p.ha('voce')).toBe(false);
    expect(p.invia({ tipo: 'pronto' })).toBeNull();
    expect(leggiDiagnostica().every((v) => v.dove === 'nativo')).toBe(true);
  });
  it('risposte che non sono JSON, o non sono un oggetto', () => {
    const win = {};
    installaPonteFinto({ rotto: 'testo' }, win);
    const p = creaPonte(win);
    expect(p.info()).toBeNull();
    expect(p.invia({ tipo: 'pronto' })).toBeNull();
    for (const risposta of ['null', '[1]', '"ok"', '{"ok":"true"}', '{}'] as const) {
      expect(creaPonte({ IronHorseNativo: { info: () => risposta, invia: () => risposta } }).invia({ tipo: 'pronto' }), risposta).toBeNull();
    }
    expect(creaPonte({ IronHorseNativo: { info: () => 7, invia: () => undefined } }).invia({ tipo: 'pronto' })).toBeNull();
  });
});

describe('info() all\'avvio: il guscio può rispondere «origine» finché non ha riconosciuto la pagina', () => {
  const ORIGINE = '{"ok":false,"errore":"origine"}';
  /** Il guscio vero: «origine» per le prime `n` letture, poi l'info. */
  function tardivo(n: number) {
    const win = {};
    const f = installaPonteFinto({}, win);
    const buona = f.info();
    let letture = 0;
    f.info = () => (++letture <= n ? ORIGINE : buona);
    return { win, letture: () => letture };
  }

  it('un null non resta in memoria: alla lettura dopo l\'info arriva, e da lì non si rilegge più', () => {
    const t = tardivo(2);
    const p = creaPonte(t.win);
    expect(p.info()).toBeNull();
    expect(p.ha('voce')).toBe(false);
    expect(p.ha('voce')).toBe(true);
    expect(p.info()?.app.nome).toBe('1.0-finto');
    expect(p.ha('file')).toBe(true);
    expect(t.letture()).toBe(3);
  });
  it('tetto ai tentativi: un ponte davvero rotto si interroga 20 volte, poi basta (e la diagnostica non cresce più)', () => {
    const win = {};
    const f = installaPonteFinto({}, win);
    let letture = 0;
    f.info = () => { letture++; throw new Error('ponte rotto (test)'); };
    const p = creaPonte(win);
    for (let i = 0; i < 50; i++) expect(p.info()).toBeNull();
    expect(letture).toBe(20);
    expect(leggiDiagnostica().length).toBeLessThanOrEqual(20);
  });
  it('nel browser, senza ponte, info() non costa nulla e attendiInfo non aspetta', async () => {
    const pause: number[] = [];
    await attendiInfo(creaPonte({}), (ms) => { pause.push(ms); return Promise.resolve(); });
    expect(pause).toEqual([]);
    expect(leggiDiagnostica()).toEqual([]);
  });
  it('attendiInfo: riprova ogni 50 ms finché l\'info non arriva', async () => {
    const t = tardivo(3);
    const pause: number[] = [];
    await attendiInfo(creaPonte(t.win), (ms) => { pause.push(ms); return Promise.resolve(); });
    expect(pause).toEqual([50, 50, 50]);
    expect(creaPonte(t.win).ha('timer')).toBe(true);           // chi nasce dopo (creaServizi) la trova subito
  });
  it('attendiInfo: info già buona → nessuna attesa; mai buona → al massimo 1 s, poi si prosegue', async () => {
    const win = {};
    installaPonteFinto({}, win);
    const pause: number[] = [];
    const pausa = (ms: number): Promise<void> => { pause.push(ms); return Promise.resolve(); };
    await attendiInfo(creaPonte(win), pausa);
    expect(pause).toEqual([]);
    const mai = tardivo(Infinity);
    await attendiInfo(creaPonte(mai.win), pausa);
    expect(pause.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(mai.letture()).toBe(20);
  });
});

describe('eventi nativo → JS', () => {
  const manda = (win: EventTarget, detail: unknown): void => { win.dispatchEvent(new CustomEvent(EVENTO_NATIVO, { detail })); };

  it('permessi e azione arrivano tipizzati; il resto si scarta; chi smette di ascoltare non riceve più', () => {
    const win = new EventTarget();
    const visti: EventoNativo[] = [];
    const smetti = creaPonte(win).ascolta((e) => { visti.push(e); });
    manda(win, { tipo: 'permessi', notifiche: true, svegliaEsatta: false });
    manda(win, { tipo: 'azione', azione: 'storico' });
    manda(win, { tipo: 'azione', azione: 'cancella-tutto' });
    manda(win, { tipo: 'altro' });
    manda(win, null);
    manda(win, 'azione');
    expect(visti).toEqual([{ tipo: 'permessi', notifiche: true, svegliaEsatta: false }, { tipo: 'azione', azione: 'storico' }]);
    smetti();
    manda(win, { tipo: 'azione', azione: 'oggi' });
    expect(visti).toHaveLength(2);
  });
  it('un ascoltatore che lancia si annota e non esce', () => {
    const win = new EventTarget();
    creaPonte(win).ascolta(() => { throw new Error('ascoltatore rotto'); });
    expect(() => { manda(win, { tipo: 'azione', azione: 'oggi' }); }).not.toThrow();
    expect(leggiDiagnostica().map((v) => v.messaggio)).toEqual(['ascoltatore rotto']);
  });
});

describe('file dal ponte', () => {
  const BYTE = new TextEncoder().encode('{"a":"più"}');

  it('base64 regge anche i file grandi (a pezzi) e i byte non ASCII', () => {
    expect(base64(BYTE)).toBe(Buffer.from(BYTE).toString('base64'));
    const grande = Uint8Array.from({ length: 200_001 }, (_, i) => (i * 31) % 256);
    expect(base64(grande)).toBe(Buffer.from(grande).toString('base64'));
    expect(base64(new Uint8Array())).toBe('');
  });
  it('prima nei Download, poi il foglio di condivisione: «salvato»', () => {
    const win = {};
    const f = installaPonteFinto({}, win);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBe('salvato');
    expect(f.messaggi).toEqual([
      { tipo: 'file-salva', nome: 'a.json', mime: 'application/json', base64: base64(BYTE) },
      { tipo: 'file-condividi', nome: 'a.json', mime: 'application/json', base64: base64(BYTE), titolo: 'a.json' },
    ]);
  });
  it('resta «salvato» anche se poi il foglio non si apre: il file c\'è', () => {
    const win = {};
    installaPonteFinto({ risposte: { 'file-condividi': { ok: false, errore: 'interno' } } }, win);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBe('salvato');
  });
  it('se il salvataggio fallisce resta il foglio di condivisione: «proposto», che non promette nulla', () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-salva': { ok: false, errore: 'scrittura' } } }, win);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBe('proposto');
    expect(f.messaggi.map((m) => m.tipo)).toEqual(['file-salva', 'file-condividi']);
  });
  it('prima di Android 10 file-salva apre lui il foglio e lo dice: «proposto», senza un secondo foglio', () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-salva': { ok: true, dove: 'condivisione' } } }, win);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBe('proposto');
    expect(f.messaggi.map((m) => m.tipo)).toEqual(['file-salva']);
  });
  it('un «ok» che non dice dove: non lo si dà per salvato; resta il foglio di condivisione', () => {
    const win = {};
    const f = installaPonteFinto({ risposte: { 'file-salva': { ok: true } } }, win);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBe('proposto');
    expect(f.messaggi.map((m) => m.tipo)).toEqual(['file-salva', 'file-condividi']);
  });
  it('tutte e due le vie fallite, capacità «file» mancante, ponte assente o rotto → null (non consegnato: decide chi chiama)', () => {
    const ko = { ok: false, errore: 'interno' };
    const win = {}, senza = {}, rotto = {};
    installaPonteFinto({ risposte: { 'file-condividi': ko, 'file-salva': ko } }, win);
    const f = installaPonteFinto({ capacita: ['voce'] }, senza);
    installaPonteFinto({ rotto: 'lancia' }, rotto);
    expect(consegnaFile(creaPonte(win), 'a.json', 'application/json', BYTE)).toBeNull();
    expect(consegnaFile(creaPonte(senza), 'a.json', 'application/json', BYTE)).toBeNull();
    expect(f.messaggi).toEqual([]);
    expect(consegnaFile(creaPonte(rotto), 'a.json', 'application/json', BYTE)).toBeNull();
    expect(consegnaFile(creaPonte({}), 'a.json', 'application/json', BYTE)).toBeNull();
  });
});
