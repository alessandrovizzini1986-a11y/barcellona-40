// Aggiornamento automatico dello storico (22/12): invio al repository dei dati, quando inviare, cosa non fare mai.
import { describe, expect, it } from 'vitest';
import type { Segreti, Stato } from '../../../src/types.ts';
import { creaDepositoSegreti } from '../../../src/crypto/segreti.ts';
import { URL_ONLINE, creaSincronia, improntaDi, inviaOnline, valutaPermesso } from '../../../src/condivisione/online.ts';
import { caricaVistaTrainer } from '../../../src/condivisione/trainer.ts';
import { ripulisci, collegaSegreti } from '../../../src/errori/diagnostica.ts';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { S, seduta, stato } from '../../fabbrica/sintetico.ts';
import { CHIAVE, archivioV4, busta, json } from './aiuti.ts';

const PERMESSO = 'github_pat_' + 'Ab1'.repeat(12);
const chiusa = (data: string) => seduta({ id: data, data, giorno: 'A', settimana: 1, scheda: 3, esercizi: { 'vertical-leg-press': [S(100, 8)] } });
type Richiesta = { url: string; metodo: string; auth: string | null; corpo: { content?: string; sha?: string } | null };

/** GitHub finto: un file solo, con lo sha che cambia a ogni scrittura. */
function github(o: { put?: number[]; get?: number } = {}) {
  const richieste: Richiesta[] = []; let file: string | null = null, sha = 0; const put = [...(o.put ?? [])];
  const f = ((url: string, init: RequestInit = {}) => {
    const h = new Headers(init.headers), metodo = init.method ?? 'GET';
    richieste.push({ url, metodo, auth: h.get('Authorization'), corpo: init.body ? JSON.parse(typeof init.body === 'string' ? init.body : '{}') as Richiesta['corpo'] : null });
    if (metodo === 'GET') {
      if (o.get) return Promise.resolve(new Response('{}', { status: o.get }));
      if (file === null) return Promise.resolve(new Response('{}', { status: 404 }));
      return Promise.resolve(h.get('Accept')?.includes('raw') ? new Response(file) : json({ sha: 's' + String(sha) }));
    }
    const forzato = put.shift();
    if (forzato) return Promise.resolve(new Response('{}', { status: forzato }));
    const c = richieste.at(-1)?.corpo;
    if (file !== null && c?.sha !== 's' + String(sha)) return Promise.resolve(new Response('{}', { status: 409 }));
    file = Buffer.from(c?.content ?? '', 'base64').toString('utf8'); sha++;
    return Promise.resolve(json({}, { status: 201 }));
  }) as unknown as typeof fetch;
  return { f, richieste, file: () => file };
}

function banco(sessioni = [chiusa('2026-12-01'), chiusa('2026-12-04')], gh = github(), segreti: Partial<Segreti> = { permessoOnline: PERMESSO, chiaveTrainer: CHIAVE }) {
  const st: { v: Stato } = { v: stato(sessioni) }, dep = creaDepositoSegreti(null), code: (() => void)[] = [];
  let online = true;
  const sinc = creaSincronia({ fetch: gh.f, segreti: dep, stato: () => st.v, adesso: () => 1_800_000_000_000, flush: () => Promise.resolve(),
    online: () => online, timer: { metti: (f) => { code.push(f); return f; }, togli: (t) => { code.splice(code.findIndex((x) => x === t), 1); } } });
  return { st, dep, gh, sinc, code, pronto: () => dep.scrivi(segreti), rete: (v: boolean) => { online = v; } };
}

describe('permesso', () => {
  it('solo «fine-grained»: i classic aprono tutto l\'account e si rifiutano', () => {
    expect(valutaPermesso(PERMESSO)).toBe('ok');
    expect(valutaPermesso('ghp_' + 'a'.repeat(36))).toBe('troppo-ampio');
    expect(valutaPermesso('ciao')).toBe('non-valido');
  });
  it('non finisce mai nella diagnostica, nemmeno prima di essere salvato', () => {
    expect(ripulisci('errore con ' + PERMESSO + ' dentro')).toBe('errore con [segreto] dentro');
    const d = creaDepositoSegreti(null); collegaSegreti(() => d.noti());
    expect(d.noti()).toEqual([]);
  });
});

describe('invio', () => {
  it('crea il file, poi lo sostituisce col suo sha; il contenuto è solo la busta cifrata', async () => {
    const gh = github();
    expect(await inviaOnline(gh.f, PERMESSO, '{"a":"è"}')).toEqual({ ok: true });
    expect(await inviaOnline(gh.f, PERMESSO, '{"a":2}')).toEqual({ ok: true });
    expect(gh.file()).toBe('{"a":2}');
    expect(gh.richieste.every((r) => r.url === URL_ONLINE && r.auth === 'Bearer ' + PERMESSO)).toBe(true);
    expect(gh.richieste.filter((r) => r.metodo === 'PUT').map((r) => r.corpo?.sha)).toEqual([undefined, 's1']);
  });
  it('motivi distinti: permesso scaduto, spazio che non c\'è, rete assente; un 409 si riprova una volta', async () => {
    expect(await inviaOnline(github({ get: 401 }).f, PERMESSO, '{}')).toEqual({ ok: false, motivo: 'permesso', status: 401 });
    expect(await inviaOnline(github({ put: [404] }).f, PERMESSO, '{}')).toEqual({ ok: false, motivo: 'spazio', status: 404 });
    expect(await inviaOnline(github({ put: [409] }).f, PERMESSO, '{}')).toEqual({ ok: true });
    expect(await inviaOnline(() => Promise.reject(new TypeError('rete')), PERMESSO, '{}')).toEqual({ ok: false, motivo: 'offline', status: 0 });
  });
});

describe('sincronia', () => {
  it('spenta senza permesso: nessuna richiesta di rete', async () => {
    const b = banco(undefined, undefined, { chiaveTrainer: CHIAVE });
    await b.pronto();
    expect(await b.sinc.ora()).toEqual({ tipo: 'spento' });
    expect(b.gh.richieste).toEqual([]);
  });
  it('invia una volta; senza novità non richiama GitHub; una seduta nuova riparte; Stefano la legge con la sua chiave', async () => {
    const b = banco(); await b.pronto();
    expect(await b.sinc.ora()).toEqual({ tipo: 'inviato', sedute: 2 });
    const n = b.gh.richieste.length;
    expect(await b.sinc.ora()).toEqual({ tipo: 'uguale' });
    expect(b.gh.richieste).toHaveLength(n);
    b.st.v = stato([...b.st.v.sessioni, chiusa('2026-12-07')]);
    expect(await b.sinc.ora()).toEqual({ tipo: 'inviato', sedute: 3 });
    expect(b.gh.file()).not.toContain('vertical-leg-press');                     // cifrato
    const vecchio = await busta(archivioV4());
    const f = ((u: string, i?: RequestInit) => (u.startsWith('https://api.github.com') ? b.gh.f(u, i) : Promise.resolve(json(vecchio)))) as unknown as typeof fetch;
    const e = await caricaVistaTrainer({ fetch: f, hash: '#k=' + CHIAVE, base: new URL('https://esempio.test/gym/'), cat: catalogo, adesso: 1_800_000_100_000, online: true });
    expect(e.tipo === 'ok' ? e.stato.sessioni.map((x) => x.data) : e).toEqual(['2026-12-01', '2026-12-04', '2026-12-07']);
  });
  it('meno sedute di prima: da solo non sovrascrive, con «Aggiorna ora» sì', async () => {
    const b = banco(); await b.pronto(); await b.sinc.ora();
    b.st.v = stato([chiusa('2026-12-09')]);
    expect(await b.sinc.ora()).toEqual({ tipo: 'calo', prima: 2, ora: 1 });
    expect(await b.sinc.ora(true)).toEqual({ tipo: 'inviato', sedute: 1 });
  });
  it('senza rete resta in sospeso e parte al giro dopo; storico vuoto mai inviato', async () => {
    const b = banco(); await b.pronto(); b.rete(false);
    expect(await b.sinc.ora()).toEqual({ tipo: 'errore', motivo: 'offline', status: 0 });
    b.rete(true);
    expect((await b.sinc.ora()).tipo).toBe('inviato');
    const v = banco([]); await v.pronto();
    expect(await v.sinc.ora()).toEqual({ tipo: 'vuoto' });
    expect(v.gh.richieste).toEqual([]);
  });
  it('pianifica: tante chiamate, un giro solo', async () => {
    const b = banco(); await b.pronto();
    b.sinc.pianifica(); b.sinc.pianifica(); b.sinc.pianifica();
    expect(b.code).toHaveLength(1);
  });
  it('l\'impronta non dipende dall\'ora di preparazione', () => {
    expect(improntaDi({ aggiornato: 'a', x: 1 })).toBe(improntaDi({ aggiornato: 'b', x: 1 }));
    expect(improntaDi({ aggiornato: 'a', x: 1 })).not.toBe(improntaDi({ aggiornato: 'a', x: 2 }));
  });
});
