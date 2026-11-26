// Estrazione dalla 1.0 congelata (bp-4 §3.2, §3.6; C-01, C-12): uguaglianza totale di S1 e S2 per sempre, FIG e
// GUIDA come sovrainsieme, sha256, scanner che rifiuta ciò che JSON non rappresenta. Importa lo script direttamente.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FILE_DATI, NOMI, SHA256_V1, daScrivere, differenze, estrai, formatta, provenienza, sha256, soloJson, testoFile,
  trovaLetterale, valutaLetterale,
} from '../../scripts/estrai-dati-v1.ts';
import { FIG, GUIDA, SCHEDE } from '../../src/catalogo/catalogo.ts';

const GYM = new URL('../../', import.meta.url);
const leggi = (rel: string): string => readFileSync(new URL(rel, GYM), 'utf8');
const sorgente = readFileSync(new URL('tests/oracolo-v1/index.html', GYM));
const e = estrai(sorgente);
const dati = (nome: (typeof NOMI)[number]): unknown => JSON.parse(leggi('src/data/' + FILE_DATI[nome]));
const presentiVeri = (): Record<(typeof NOMI)[number], unknown> =>
  ({ S1: dati('S1'), S2: dati('S2'), FIG: dati('FIG'), GUIDA: dati('GUIDA') });

describe('copia congelata della 1.0', () => {
  it('ha lo sha256 del commit 8bb76de e 3574 righe', () => {
    expect(sha256(sorgente)).toBe(SHA256_V1);
    expect(SHA256_V1).toBe('29728c0677168dee2eff5bceb013869f7d2a340d29805b363d412bf0be9cf85e');
    expect(sorgente.toString('utf8').split('\n').length - 1).toBe(3574);
  });
  it('l\'estrazione si ferma su una sorgente diversa', () => {
    const alterata = Buffer.concat([sorgente, Buffer.from(' ')]);
    expect(() => estrai(alterata)).toThrow(/diversa dalla 1.0/);
  });
});

describe('uguaglianza con i file del repo', () => {
  it('scheda-1.json e scheda-2.json identici (JSON compatto) all\'estrazione: per sempre', () => {
    expect(JSON.stringify(dati('S1'))).toBe(e.S1.json);
    expect(JSON.stringify(dati('S2'))).toBe(e.S2.json);
    expect(JSON.stringify(SCHEDE[0])).toBe(e.S1.json);
    expect(JSON.stringify(SCHEDE[1])).toBe(e.S2.json);
  });
  it('figure.json e guida.json: ogni chiave della 1.0 con lo stesso valore (INV-024, INV-026)', () => {
    for (const [nome, catalogo] of [['FIG', FIG], ['GUIDA', GUIDA]] as const) {
      const v1 = JSON.parse(e[nome].json) as Record<string, unknown>;
      expect(Object.keys(v1)).toHaveLength(16);
      for (const [k, x] of Object.entries(v1)) expect(JSON.stringify((catalogo as Record<string, unknown>)[k]), k).toBe(JSON.stringify(x));
    }
  });
  it('sha256 dei JSON compatti = bp-4 §3.1 = estrazione-v1.json; righe dei letterali', () => {
    const attesi = {
      S1: 'f4478983360c1d52bb6e60c486a01e527b0b517935d1cf28375b2ac21db9cbc4',
      S2: '7bf35328883eb4644c87bf922b4f08e65dbdf824c786ebb409d7c084760fcf4e',
      FIG: '81168d3fba05b4bcc6af535b04ffdd8897472d26ae37ccc2b332a6e0f1b2a281',
      GUIDA: '9846fc1f54db644fcaeef46b909b22370e6544f99b0879ae6dc57b9d1119bed0',
    };
    for (const n of NOMI) expect(sha256(e[n].json), n).toBe(attesi[n]);
    expect(JSON.parse(leggi('tests/oracolo-v1/estrazione-v1.json'))).toEqual(provenienza(e));
    expect(provenienza(e)).toMatchObject({ commit: '8bb76de', sha256: SHA256_V1, letterali: {
      S1: { righe: [1082, 1174] }, S2: { righe: [1186, 1324] }, FIG: { righe: [1331, 1402] }, GUIDA: { righe: [1434, 1467] },
    } });
  });
  it('scheda-1.json, scheda-2.json ed estrazione-v1.json sono esattamente ciò che lo script scriverebbe', () => {
    // figure.json e guida.json no: le chiavi nuove si aggiungono a mano (§7.6 punto 2), col formato che si vuole;
    // le chiavi 1.0 le controlla il test sopra per valore.
    for (const n of ['S1', 'S2'] as const) expect(leggi('src/data/' + FILE_DATI[n]), n).toBe(testoFile(JSON.parse(e[n].json)));
    expect(leggi('tests/oracolo-v1/estrazione-v1.json')).toBe(testoFile(provenienza(e)));
  });
  it('la scrittura (gym:estrai) rimette S1, S2 e i valori 1.0, e tiene le chiavi nuove dopo quelle 1.0 (C-12)', () => {
    const s1 = structuredClone(dati('S1')) as { nome: string };
    s1.nome = 'Scheda 1 bis';
    const v1 = JSON.parse(e.FIG.json) as Record<string, unknown>;
    const f = { 'esercizio-nuovo': [1], ...structuredClone(v1), 'hack-squat': 'cambiato' };
    const v = daScrivere(e, { ...presentiVeri(), S1: s1, FIG: f, GUIDA: undefined });
    expect(JSON.stringify(v.S1)).toBe(e.S1.json);
    expect(JSON.stringify(v.S2)).toBe(e.S2.json);
    expect(v.FIG).toEqual({ ...v1, 'esercizio-nuovo': [1] });
    expect(Object.keys(v.FIG as Record<string, unknown>)).toEqual([...Object.keys(v1), 'esercizio-nuovo']);
    expect(JSON.stringify(v.GUIDA)).toBe(e.GUIDA.json);
    expect(daScrivere(e, presentiVeri())).toEqual(presentiVeri());
  });
});

describe('regola di --controlla (C-12)', () => {
  it('sul repo: nessuna differenza', () => {
    expect(differenze(e, presentiVeri())).toEqual([]);
  });
  it('S1 o S2 cambiate o mancanti → problema', () => {
    const p = presentiVeri() as Record<string, unknown>;
    const s2 = structuredClone(p.S2) as { nome: string };
    s2.nome = 'Scheda 2 bis';
    expect(differenze(e, { ...presentiVeri(), S2: s2 })).toEqual(['scheda-2.json manca o differisce dalla 1.0']);
    expect(differenze(e, { ...presentiVeri(), S1: undefined })).toEqual(['scheda-1.json manca o differisce dalla 1.0']);
  });
  it('FIG e GUIDA: chiavi nuove ammesse, chiave della 1.0 mancante o cambiata → problema', () => {
    const f = structuredClone(dati('FIG')) as Record<string, unknown>;
    const g = structuredClone(dati('GUIDA')) as Record<string, { come: string[] }>;
    f['esercizio-scheda-3'] = f['hack-squat'];
    g['esercizio-scheda-3'] = { come: ['a'] };
    expect(differenze(e, { ...presentiVeri(), FIG: f, GUIDA: g })).toEqual([]);
    delete f['chin-up'];
    g['curl-ez']!.come = ['altro'];
    expect(differenze(e, { ...presentiVeri(), FIG: f, GUIDA: g })).toEqual([
      'figure.json: manca la chiave della 1.0 «chin-up»',
      'guida.json: la chiave della 1.0 «curl-ez» è cambiata',
    ]);
    expect(differenze(e, { ...presentiVeri(), GUIDA: [] })).toEqual(['guida.json manca o non è un oggetto']);
  });
});

describe('scanner dei letterali', () => {
  const html = (corpo: string): string => '<script>\nconst X=1;\n' + corpo + '\n</script>';
  it('trova il letterale e le righe; gestisce stringhe, escape e commenti', () => {
    const t = html("const S={a:'x}\\'y', b:\"[(\", // commento }\n c:/* ] */[1,2]};");
    const l = trovaLetterale(t, 'S');
    expect(l).toEqual({ src: "{a:'x}\\'y', b:\"[(\", // commento }\n c:/* ] */[1,2]}", riga: 3, rigaFine: 4 });
    expect(valutaLetterale(l.src)).toEqual({ a: "x}'y", b: '[(', c: [1, 2] });
  });
  it('rifiuta: marca doppia o assente, template literal, stringa non chiusa, commento non chiuso, senza ;', () => {
    expect(() => trovaLetterale(html('const S={};\nconst S={};'), 'S')).toThrow(/non unica/);
    expect(() => trovaLetterale(html('const T={};'), 'S')).toThrow(/assente/);
    expect(() => trovaLetterale(html('const S={a:`x`};'), 'S')).toThrow(/Template literal/);
    expect(() => trovaLetterale(html("const S={a:'x\n'};"), 'S')).toThrow(/Stringa non chiusa/);
    expect(() => trovaLetterale(html('const S={a:1 /* x };'), 'S')).toThrow(/Commento non chiuso/);
    expect(() => trovaLetterale(html('const S={a:1}\nfoo();'), 'S')).toThrow(/Atteso ;/);
    expect(() => trovaLetterale(html('const S={a:1'), 'S')).toThrow(/non chiuso/);
    expect(() => trovaLetterale(html('const S=f();'), 'S')).toThrow(/Non è un letterale/);
  });
  it('soloJson rifiuta undefined, -0, NaN, Infinity, buchi, funzioni, RegExp, Date (anche da node:vm)', () => {
    for (const src of ['{a:undefined}', '{a:-0}', '[1,,2]', '[NaN]', '{a:1/0}', '{f(){}}', '{r:/x/}', '{d:new Date(0)}', '[undefined]']) {
      expect(() => { soloJson(valutaLetterale(src), 'X'); }, src).toThrow();
    }
    expect(() => { soloJson(valutaLetterale("{a:[1,'x',null,true,{b:-1.5}]}"), 'X'); }).not.toThrow();
  });
  it('valutaLetterale non vede i globali di Node', () => {
    expect(() => valutaLetterale('{a:process.version}')).toThrow();
    expect(() => valutaLetterale('{a:require}')).toThrow();
  });
});

describe('formatta', () => {
  it('oggetti indentati di 2, righe di primitivi o di array di primitivi su una riga', () => {
    expect(formatta({ a: 1, w: [[[60, 12], [70, 10]]], s: ['x, 1', 'y'], v: [], o: {} })).toBe(
      '{\n  "a": 1,\n  "w": [\n    [[60, 12], [70, 10]]\n  ],\n  "s": ["x, 1", "y"],\n  "v": [],\n  "o": {}\n}');
  });
  it('andata e ritorno fedele anche con virgole e numeri dentro le stringhe', () => {
    const v = { come: ['1,5 kg', 'a,-b', '"x",n'], r: [[null, 'max'], [0, 1, 2]] };
    expect(JSON.parse(testoFile(v))).toEqual(v);
  });
});

describe('script da riga di comando', () => {
  const nodo = (argomenti: string[]): { status: number | null; testo: string } => {
    const r = spawnSync(process.execPath, argomenti, { cwd: fileURLToPath(GYM), encoding: 'utf8' });
    return { status: r.status, testo: r.stdout + r.stderr };
  };
  it('gym:valida (estrai-dati-v1.ts --controlla) sul repo esce con 0 e non scrive', () => {
    const prima = leggi('src/data/scheda-2.json');
    const r = nodo(['scripts/estrai-dati-v1.ts', '--controlla']);
    expect(r.status, r.testo).toBe(0);
    expect(r.testo).toContain('coerenti con la 1.0');
    expect(leggi('src/data/scheda-2.json')).toBe(prima);
  });
  it('richiedi-node.mjs: sotto Node 22.18 messaggio verbatim ed uscita 1 (C-41)', () => {
    const finto = (v: string): string[] => [
      '--import', 'data:text/javascript,Object.defineProperty(process,"versions",{value:{...process.versions,node:"' + v + '"}})',
      'scripts/richiedi-node.mjs',
    ];
    const vecchio = nodo(finto('20.11.1'));
    expect(vecchio.status).toBe(1);
    expect(vecchio.testo).toBe('IronHorse: serve Node 22.18 o più recente (hai v20.11.1). Il sito da solo si costruisce con «npm run build:sito».\n');
    expect(nodo(finto('22.17.9')).status).toBe(1);
    expect(nodo(finto('22.18.0'))).toEqual({ status: 0, testo: '' });
    expect(nodo(finto('24.1.0')).status).toBe(0);
  });
});
