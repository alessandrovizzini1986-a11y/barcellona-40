// Aiuti dei test di condivisione: stati sintetici, buste cifrate col modulo (100.000 iterazioni), fetch finto che
// registra le richieste. Dati solo sintetici.
import { cifra } from '../../../src/crypto/busta.ts';
import type { BustaCifrataV1, ContenutoBusta, Sessione, Stato } from '../../../src/types.ts';
import { S, istante, seduta, stato } from '../../fabbrica/sintetico.ts';

export const CHIAVE = 'ProvaIronHorse2026xyzQ';
export const ALTRA = 'AltraChiaveDiProva2026';
export const IT = 100_000;

export function chiuse(): Sessione[] {
  return [
    seduta({ id: '2026-11-03-p1', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
    seduta({ id: '2026-11-05-p2', data: '2026-11-05', settimana: 4, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
    seduta({ id: '2026-11-10-p3', data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6)] } }),
  ];
}

/** 3 chiuse con serie, 1 chiusa senza serie fatte, 1 aperta, luoghi con e senza coordinate, pref e quarantena. */
export function statoMisto(): Stato {
  const senzaSerie = seduta({ id: '2026-11-12-vuota', data: '2026-11-12', settimana: 5, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 6, false)] } });
  const aperta = seduta({ id: '2026-11-20-aperta', data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(20, 6)] } });
  const ss = chiuse();
  const prima = ss[0];
  if (prima) { prima.luogoId = 'l1'; prima.luogoNome = 'Palestra Prova 1'; prima.note = 'nota di prova'; }
  return stato([...ss, senzaSerie, aperta], {
    luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.1, lng: 9.2 }, { id: 'l2', nome: 'Palestra Prova 2' }],
    pref: { geo: true }, resoconti: { '2': 'resoconto di prova' },
    quarantena: [{ tipo: 'sessione', motivi: ['data non valida'], grezzo: { id: 'rotta' }, sorgente: 'prova' }],
  });
}

export function busta(o: unknown, chiave = CHIAVE, contenuto: ContenutoBusta = 'archivio'): Promise<BustaCifrataV1> {
  return cifra(JSON.stringify(o), chiave, contenuto, { iterazioni: IT });
}

/** Archivio v4 come lo pubblica l'app (sedute chiuse con serie, luoghi senza coordinate). */
export function archivioV4(sessioni: Sessione[] = chiuse()): Record<string, unknown> {
  return { formato: 'ironhorse-archivio', v: 4, aggiornato: new Date(istante('2026-11-20', '19:00')).toISOString(), sessioni, luoghi: [{ id: 'l1', nome: 'Palestra Prova 1' }] };
}

export interface FetchFinto {
  f: typeof fetch;
  richieste: { url: string; init: RequestInit | undefined }[];
}

/** Risposta per ogni richiesta: Response, 'rete' (TypeError) o funzione. */
export function fetchFinto(r: (() => Response) | Response | 'rete'): FetchFinto {
  const richieste: FetchFinto['richieste'] = [];
  const f = ((url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    richieste.push({ url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url, init });
    if (r === 'rete') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(typeof r === 'function' ? r() : r.clone());
  }) as typeof fetch;
  return { f, richieste };
}

export const json = (x: unknown, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });
