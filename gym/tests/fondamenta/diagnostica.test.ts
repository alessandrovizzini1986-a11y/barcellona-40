// Diagnostica (contratto §3.3, bp-5 §8.1, §9.7).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  annota, azzeraDiagnostica, collegaDeposito, collegaSegreti, impostaVersione, leggiDiagnostica, ripulisci, tenta,
  tentaAsync, testoDiagnostica,
} from '../../src/errori/diagnostica.ts';
import type { VoceDiagnostica } from '../../src/types.ts';

const T0 = new Date('2026-11-20T18:00:00').getTime();

function depositoFinto(iniziali: unknown[] = []): { carica: () => Promise<VoceDiagnostica[]>; salva: (v: VoceDiagnostica[]) => Promise<void>; salvate: VoceDiagnostica[][] } {
  const salvate: VoceDiagnostica[][] = [];
  return {
    salvate,
    carica: () => Promise.resolve(iniziali as VoceDiagnostica[]),
    salva: (v) => { salvate.push(structuredClone(v)); return Promise.resolve(); },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  collegaDeposito(null);
  collegaSegreti(() => []);
  azzeraDiagnostica();
  impostaVersione('prova-1');
});
afterEach(() => {
  collegaDeposito(null);
  vi.useRealTimers();
});

describe('annota', () => {
  it('forma della voce: Error, stringa, oggetto qualsiasi', () => {
    const e = new TypeError('x non è una funzione');
    const v = annota('errore', 'vista:storico', e, { riga: 3, ok: true });
    expect(v).toMatchObject({ il: T0, livello: 'errore', dove: 'vista:storico', nome: 'TypeError', messaggio: 'x non è una funzione',
      conteggio: 1, versione: 'prova-1', extra: { riga: 3, ok: true } });
    expect(v.pila).toContain('TypeError');
    expect(annota('info', 'a', 'testo libero')).toMatchObject({ nome: 'string', messaggio: 'testo libero' });
    expect(annota('info', 'b', 42)).toMatchObject({ nome: 'number', messaggio: '42' });
    expect(annota('info', 'c', { segreto: 'non lo stampo' })).toMatchObject({ nome: 'object', messaggio: '[object Object]' });
    expect(annota('info', 'd', new DOMException('negato', 'NotAllowedError'))).toMatchObject({ nome: 'NotAllowedError', messaggio: 'negato' });
  });

  it('anello di 50 voci: le più vecchie escono', () => {
    for (let i = 0; i < 60; i++) annota('info', 'giro', 'voce ' + String(i));
    const v = leggiDiagnostica();
    expect(v).toHaveLength(50);
    expect(v[0]!.messaggio).toBe('voce 10');
    expect(v[49]!.messaggio).toBe('voce 59');
  });

  it('accorpa (dove, nome, messaggio) entro 60 s; dopo, voce nuova', () => {
    const a = annota('avviso', 'timer', new Error('JSON rotto'));
    vi.setSystemTime(T0 + 30_000);
    const b = annota('avviso', 'timer', new Error('JSON rotto'));
    expect(b).toBe(a);
    expect(a.conteggio).toBe(2);
    vi.setSystemTime(T0 + 60_000);
    annota('avviso', 'timer', new Error('JSON rotto'));
    expect(a.conteggio).toBe(3);
    vi.setSystemTime(T0 + 60_001);
    const c = annota('avviso', 'timer', new Error('JSON rotto'));
    expect(c).not.toBe(a);
    annota('avviso', 'altrove', new Error('JSON rotto'));
    annota('avviso', 'timer', new TypeError('JSON rotto'));
    expect(leggiDiagnostica()).toHaveLength(4);
  });

  it('accorpando non si perde la gravità più alta', () => {
    const a = annota('debug', 'x', new Error('m'));
    annota('errore', 'x', new Error('m'));
    expect(a.livello).toBe('errore');
  });

  it('messaggio ≤ 300 caratteri, pila ≤ 1500 e solo per errore', () => {
    const e = new Error('m'.repeat(1000));
    e.stack = 's'.repeat(5000);
    const v = annota('errore', 'x', e);
    expect(v.messaggio.length).toBe(300);
    expect(v.pila!.length).toBe(1500);
    expect(annota('avviso', 'y', e).pila).toBeUndefined();
  });

  it('le voci tengono la versione impostata', () => {
    impostaVersione('2.0.0-abc');
    expect(annota('info', 'v', 'x').versione).toBe('2.0.0-abc');
  });
});

describe('ripulisci', () => {
  it('oscura la chiave del trainer nel frammento e nella query', () => {
    expect(ripulisci('https://x.github.io/barcellona-40/gym/trainer.html#k=Ab3dEf6hIj9lMn2pQr5tUv&v=report'))
      .toBe('https://x.github.io/barcellona-40/gym/trainer.html#k=[nascosta]&v=report');
    expect(ripulisci('index.html?trainer#k=Ab3dEf6hIj9lMn2pQr5tUv')).toBe('index.html?trainer#k=[nascosta]');
    expect(ripulisci('a?k=Ab3dEf6hIj9l&x=1 e b&k=12345678')).toBe('a?k=[nascosta]&x=1 e b&k=[nascosta]');
    expect(ripulisci('k=corta e ?k=1234567')).toBe('k=corta e ?k=1234567');
  });
  it('sostituisce ogni occorrenza dei segreti noti', () => {
    collegaSegreti(() => ['passphrase-del-backup', '']);
    expect(ripulisci('errore con passphrase-del-backup e ancora passphrase-del-backup')).toBe('errore con [segreto] e ancora [segreto]');
  });
  it('annota ripulisce messaggio, pila ed extra', () => {
    collegaSegreti(() => ['SegretoLungo123']);
    const e = new Error('apro trainer.html#k=Ab3dEf6hIj9lMn2pQr5tUv con SegretoLungo123');
    e.stack = 'Error: SegretoLungo123\n at x (index.html?k=Ab3dEf6hIj9lMn2pQr5tUv)';
    const v = annota('errore', 'crypto', e, { url: '#k=Ab3dEf6hIj9lMn2pQr5tUv' });
    expect(v.messaggio).toBe('apro trainer.html#k=[nascosta] con [segreto]');
    expect(v.pila).toBe('Error: [segreto]\n at x (index.html?k=[nascosta])');
    expect(v.extra).toEqual({ url: '#k=[nascosta]' });
  });
});

describe('persistenza', () => {
  it('rinvio di 2 s; solo le voci >= info; al massimo 50', async () => {
    const d = depositoFinto();
    collegaDeposito(d);
    await vi.advanceTimersByTimeAsync(0);
    annota('debug', 'x', 'solo in memoria');
    annota('errore', 'y', new Error('da salvare'));
    await vi.advanceTimersByTimeAsync(1999);
    expect(d.salvate).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(d.salvate).toHaveLength(1);
    expect(d.salvate[0]!.map((v) => v.messaggio)).toEqual(['da salvare']);
    for (let i = 0; i < 70; i++) annota('info', 'z', 'n' + String(i));
    await vi.advanceTimersByTimeAsync(2000);
    expect(d.salvate).toHaveLength(2);
    expect(d.salvate[1]).toHaveLength(50);
  });
  it('solo debug: nessuna scrittura', async () => {
    const d = depositoFinto();
    collegaDeposito(d);
    annota('debug', 'x', 'a');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(d.salvate).toHaveLength(0);
  });
  it('collegaDeposito(null): nessuna scrittura, anche con un salvataggio in attesa', async () => {
    const d = depositoFinto();
    collegaDeposito(d);
    annota('errore', 'x', new Error('a'));
    collegaDeposito(null);
    annota('errore', 'y', new Error('b'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(d.salvate).toHaveLength(0);
  });
  it('le voci già salvate rientrano in testa all\'anello; quelle malformate si scartano', async () => {
    const vecchia: VoceDiagnostica = { il: T0 - 864e5, livello: 'errore', dove: 'ieri', nome: 'Error', messaggio: 'vecchio', conteggio: 1, versione: 'v0' };
    annota('info', 'oggi', 'nuovo');
    collegaDeposito(depositoFinto([vecchia, { il: 'x' }, null]));
    await vi.advanceTimersByTimeAsync(0);
    expect(leggiDiagnostica().map((v) => v.dove)).toEqual(['ieri', 'oggi']);
  });
  it('si scartano anche il non rappresentabile da Date e conteggio non intero o < 1: «Copia dettagli» non lancia', async () => {
    const voce = (il: number, conteggio: number): VoceDiagnostica =>
      ({ il, livello: 'errore', dove: 'ieri', nome: 'Error', messaggio: 'x', conteggio, versione: 'v0' });
    collegaDeposito(depositoFinto([voce(NaN, 1), voce(Infinity, 1), voce(-Infinity, 1), voce(9e15, 1), voce(T0, 0),
      voce(T0, 1.5), voce(T0, NaN), voce(T0 - 1000, 2)]));
    await vi.advanceTimersByTimeAsync(0);
    expect(leggiDiagnostica().map((v) => [v.il, v.conteggio])).toEqual([[T0 - 1000, 2]]);
    expect(() => testoDiagnostica({ ua: 'prova', standalone: false, modalita: 'idb' })).not.toThrow();
  });
  it('un deposito che fallisce non lancia e lascia una voce debug', async () => {
    collegaDeposito({ carica: () => Promise.reject(new Error('IDB chiuso')), salva: () => Promise.reject(new Error('quota')) });
    annota('errore', 'x', new Error('a'));
    await vi.advanceTimersByTimeAsync(2000);
    const dove = leggiDiagnostica().map((v) => [v.dove, v.livello, v.messaggio]);
    expect(dove).toContainEqual(['diagnostica', 'debug', 'IDB chiuso']);
    expect(dove).toContainEqual(['diagnostica', 'debug', 'quota']);
  });
});

describe('voci precoci della sentinella', () => {
  it('impostaVersione raccoglie globalThis.__ihErroriPrecoci una volta, senza DOM', () => {
    const g = globalThis as { __ihErroriPrecoci?: unknown[] };
    g.__ihErroriPrecoci = [{ message: 'Unexpected token', stack: 'riga 1' }, 'testo', { messaggio: 'promessa rifiutata' }];
    impostaVersione('2.0.0');
    impostaVersione('2.0.0');
    const v = leggiDiagnostica();
    expect(v.map((x) => [x.dove, x.livello, x.messaggio, x.versione])).toEqual([
      ['sentinella', 'errore', 'Unexpected token', '2.0.0'],
      ['sentinella', 'errore', 'testo', '2.0.0'],
      ['sentinella', 'errore', 'promessa rifiutata', '2.0.0'],
    ]);
    delete g.__ihErroriPrecoci;
  });
});

describe('tenta e tentaAsync', () => {
  it('tenta restituisce il valore o undefined e annota (debug per predefinito)', () => {
    expect(tenta('ok', () => 3)).toBe(3);
    expect(tenta('aptica', () => { throw new Error('vibrate'); })).toBeUndefined();
    expect(tenta('voce', () => { throw new Error('tts'); }, 'info')).toBeUndefined();
    expect(leggiDiagnostica().map((v) => [v.dove, v.livello])).toEqual([['aptica', 'debug'], ['voce', 'info']]);
  });
  it('tentaAsync non rifiuta mai', async () => {
    await expect(tentaAsync('ok', Promise.resolve('x'))).resolves.toBe('x');
    await expect(tentaAsync('ko', Promise.reject(new Error('no')), 'avviso')).resolves.toBeUndefined();
    expect(leggiDiagnostica()[0]).toMatchObject({ dove: 'ko', livello: 'avviso', messaggio: 'no' });
  });
});

describe('testoDiagnostica («Copia dettagli»)', () => {
  it('ambiente e voci, già ripuliti', () => {
    collegaSegreti(() => ['SegretoLungo123']);
    annota('errore', 'azione:pubblica', new Error('fallita'), { tentativi: 2 });
    annota('errore', 'azione:pubblica', new Error('fallita'));
    const t = testoDiagnostica({ ua: 'Mozilla/5.0 trainer.html#k=Ab3dEf6hIj9lMn2pQr5tUv SegretoLungo123', standalone: true, modalita: 'idb' });
    expect(t).toContain('IronHorse prova-1');
    expect(t).toContain('Installata: sì');
    expect(t).toContain('Modalità dati: idb');
    expect(t).toContain('azione:pubblica · Error: fallita (×2)');
    expect(t).toContain('tentativi=2');
    expect(t).not.toContain('Ab3dEf6hIj9lMn2pQr5tUv');
    expect(t).not.toContain('SegretoLungo123');
  });
});
