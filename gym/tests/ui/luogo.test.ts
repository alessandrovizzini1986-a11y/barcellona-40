// Luogo via GPS con una geolocalizzazione finta (INV-212, 213, 215, 216; C-35, D-50): il rilevamento silenzioso non
// chiama MAI modifica; quello interattivo scrive con UNA modifica.
import { describe, expect, it, vi } from 'vitest';
import type { Luogo } from '../../src/types.ts';
import { COSTANTI } from '../../src/costanti.ts';
import { creaApiLuogo } from '../../src/ui/luogo.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { serviziFinti } from './aiuti.ts';

const BASE = { lat: 45.0, lng: 9.0 };
/** Metri verso nord → gradi di latitudine (haversine con R = 6 371 000). */
const nord = (m: number): number => BASE.lat + (m / COSTANTI.raggioTerraM) * (180 / Math.PI);

type Esito = { lat: number; lng: number } | { codice: number };
function geoFinta(esito: Esito): { geo: Geolocation; chiamate: PositionOptions[] } {
  const chiamate: PositionOptions[] = [];
  const geo = {
    getCurrentPosition(ok: PositionCallback, ko?: PositionErrorCallback | null, opz?: PositionOptions) {
      chiamate.push(opz ?? {});
      if ('codice' in esito) ko?.({ code: esito.codice, message: 'finto' } as GeolocationPositionError);
      else ok({ coords: { latitude: esito.lat, longitude: esito.lng } } as GeolocationPosition);
    },
  } as unknown as Geolocation;
  return { geo, chiamate };
}

const palestra = (): Luogo => ({ id: 'p1', nome: 'Palestra Uno', lat: BASE.lat, lng: BASE.lng });

function prepara(o: { geo: boolean | null; luoghi?: Luogo[]; esito: Esito; risposta?: string | null; inCorso?: boolean;
  modificaLancia?: Error }) {
  const ses = seduta({ data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, id: 'in-corso',
    esercizi: { 'hack-squat': [S(20, 6)] } });
  const st = stato([ses], { luoghi: o.luoghi ?? [palestra()], pref: { geo: o.geo } });
  const f = serviziFinti({ stato: st, risposta: o.risposta ?? null, modificaLancia: o.modificaLancia,
    inCorso: o.inCorso === false ? null : { id: 'in-corso', inizio: 0 } });
  const g = geoFinta(o.esito);
  const dopo = vi.fn();
  const api = creaApiLuogo({ servizi: () => f.s, geo: g.geo, dopo });
  return { ...f, ...g, dopo, api, ses };
}

describe('rilevamento silenzioso (avvio, partenza della seduta): non scrive mai (C-35)', () => {
  it('senza consenso (pref.geo !== true) non chiede nemmeno la posizione', () => {
    for (const geo of [null, false] as const) {
      const p = prepara({ geo, esito: BASE });
      p.api.rileva(false);
      expect(p.chiamate.length).toBe(0);
      expect(p.modifiche).toEqual([]);
      expect(p.toast).toEqual([]);
    }
  });

  it('palestra vicina: aggiorna solo ui.luogoAttuale, zero modifiche, coordinate salvate intatte, nessun toast', () => {
    const p = prepara({ geo: true, esito: { lat: nord(40), lng: BASE.lng } });
    const prima = JSON.stringify(p.stato);
    p.api.rileva(false);
    expect(p.chiamate).toEqual([{ enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 }]);
    expect(p.modifiche).toEqual([]);
    expect(JSON.stringify(p.stato)).toBe(prima);
    expect(p.s.ui.luogoAttuale).toEqual(palestra());
    expect(p.s.ui.luogoAttuale).not.toBe(p.stato.luoghi[0]);
    expect(p.toast).toEqual([]);
    expect(p.chiedi).not.toHaveBeenCalled();
    expect(p.dopo).toHaveBeenCalledTimes(1);
  });

  it('nessuna palestra vicina: luogo azzerato (INV-216, default 2.0), niente prompt, zero modifiche', () => {
    const p = prepara({ geo: true, esito: { lat: nord(400), lng: BASE.lng } });
    p.s.ui.luogoAttuale = palestra();
    p.api.rileva(false);
    expect(p.s.ui.luogoAttuale).toBeNull();
    expect(p.chiedi).not.toHaveBeenCalled();
    expect(p.modifiche).toEqual([]);
  });

  it('permesso negato all\'avvio: pref.geo NON si scrive, niente toast (C-35)', () => {
    const p = prepara({ geo: true, esito: { codice: 1 } });
    p.api.rileva(false);
    expect(p.modifiche).toEqual([]);
    expect(p.stato.pref.geo).toBe(true);
    expect(p.toast).toEqual([]);
    expect(p.dopo).toHaveBeenCalledTimes(1);
  });

  it('senza API di geolocalizzazione: in silenzio non succede nulla', () => {
    const f = serviziFinti();
    creaApiLuogo({ servizi: () => f.s, geo: null, dopo: vi.fn() }).rileva(false);
    expect(f.toast).toEqual([]);
    expect(f.modifiche).toEqual([]);
  });
});

describe('rilevamento interattivo (tocco su 📍): una modifica', () => {
  it('palestra vicina: «Cerco…», una modifica(\'luogo\'): pref.geo, media mobile, luogo nella seduta in corso', () => {
    const p = prepara({ geo: null, esito: { lat: nord(50), lng: BASE.lng } });
    p.api.rileva(true);
    expect(p.modifiche).toEqual(['luogo']);
    expect(p.stato.pref.geo).toBe(true);
    const l = p.stato.luoghi[0]!;
    expect(l.lat).toBeCloseTo((BASE.lat * 3 + nord(50)) / 4, 12);
    expect(l.lng).toBe(BASE.lng);
    expect(p.ses.luogoId).toBe('p1');
    expect(p.ses.luogoNome).toBe('Palestra Uno');
    expect(p.s.ui.luogoAttuale).toMatchObject({ id: 'p1', nome: 'Palestra Uno' });
    expect(p.toast).toEqual([
      { testo: 'Cerco la posizione…', stile: undefined },
      { testo: 'Sei da Palestra Uno (50 m) 📍', stile: 'good' },
    ]);
    expect(p.chiedi).not.toHaveBeenCalled();
    expect(p.dopo).toHaveBeenCalledTimes(1);
  });

  it('soglia di 150 m (RAGGIO_M, r.1875)', () => {
    const dentro = prepara({ geo: true, esito: { lat: nord(149), lng: BASE.lng } });
    dentro.api.rileva(true);
    expect(dentro.toast[1]?.testo).toBe('Sei da Palestra Uno (149 m) 📍');
    const fuori = prepara({ geo: true, esito: { lat: nord(151), lng: BASE.lng } });
    fuori.api.rileva(true);
    expect(fuori.chiedi).toHaveBeenCalledTimes(1);
  });

  it('i luoghi senza coordinate non si riconoscono (INV-003)', () => {
    const p = prepara({ geo: true, luoghi: [{ id: 'senza', nome: 'Senza GPS' }], esito: BASE, risposta: null });
    p.api.rileva(true);
    expect(p.chiedi).toHaveBeenCalledTimes(1);
    expect(p.stato.luoghi).toEqual([{ id: 'senza', nome: 'Senza GPS' }]);
  });

  it('posto nuovo col nome: luogo salvato con id dall\'ora iniettata, «… salvata» (r.1935–1939)', () => {
    const p = prepara({ geo: true, luoghi: [], esito: { lat: 41.9, lng: 12.5 }, risposta: '  Palestra Due  ' });
    p.api.rileva(true);
    expect(p.chiedi).toHaveBeenCalledWith('Nuovo posto: come si chiama questa palestra?', 'Palestra');
    expect(p.modifiche).toEqual(['luogo']);
    const id = 'l' + p.s.adesso().toString(36);
    expect(p.stato.luoghi).toEqual([{ id, nome: 'Palestra Due', lat: 41.9, lng: 12.5 }]);
    expect(p.ses.luogoId).toBe(id);
    expect(p.toast[1]).toEqual({ testo: 'Palestra Due salvata: la riconosco da sola 📍', stile: 'good' });
  });

  it('id già usato: si aggiunge un suffisso', () => {
    const f0 = serviziFinti();
    const id = 'l' + f0.s.adesso().toString(36);
    const p = prepara({ geo: true, luoghi: [{ id, nome: 'Vecchio' }], esito: BASE, risposta: 'Nuovo' });
    p.api.rileva(true);
    expect(p.stato.luoghi.map((l) => l.id)).toEqual([id, id + '-1']);
  });

  it('senza nome: «Posizione presa, nessun nome salvato», pref.geo = true, luogo azzerato, seduta senza luogo', () => {
    const p = prepara({ geo: null, luoghi: [], esito: BASE, risposta: '   ' });
    p.s.ui.luogoAttuale = palestra();
    p.api.rileva(true);
    expect(p.modifiche).toEqual(['luogo']);
    expect(p.stato.pref.geo).toBe(true);
    expect(p.stato.luoghi).toEqual([]);
    expect(p.s.ui.luogoAttuale).toBeNull();
    expect(p.ses.luogoId).toBeUndefined();
    expect(p.toast[1]).toEqual({ testo: 'Posizione presa, nessun nome salvato', stile: undefined });
  });

  it('senza seduta in corso il luogo non si scrive in nessuna seduta', () => {
    const p = prepara({ geo: true, esito: BASE, inCorso: false });
    p.api.rileva(true);
    expect(p.ses.luogoId).toBeUndefined();
    expect(p.s.ui.luogoAttuale?.id).toBe('p1');
  });

  it('permesso negato: una modifica(\'pref\') con pref.geo = false e toast; se era già false nessuna scrittura', () => {
    const p = prepara({ geo: null, esito: { codice: 1 } });
    p.api.rileva(true);
    expect(p.modifiche).toEqual(['pref']);
    expect(p.stato.pref.geo).toBe(false);
    expect(p.toast).toEqual([{ testo: 'Cerco la posizione…', stile: undefined }, { testo: 'Permesso posizione negato', stile: 'warn' }]);
    const q = prepara({ geo: false, esito: { codice: 1 } });
    q.api.rileva(true);
    expect(q.modifiche).toEqual([]);
    expect(q.toast[1]?.testo).toBe('Permesso posizione negato');
  });

  it('altri errori: «Posizione non disponibile», nessuna scrittura', () => {
    for (const codice of [2, 3]) {
      const p = prepara({ geo: true, esito: { codice } });
      p.api.rileva(true);
      expect(p.modifiche).toEqual([]);
      expect(p.toast[1]).toEqual({ testo: 'Posizione non disponibile', stile: 'warn' });
    }
  });

  it('senza API: toast warn «Questo telefono non espone il GPS» (r.1921)', () => {
    const f = serviziFinti();
    creaApiLuogo({ servizi: () => f.s, geo: null, dopo: vi.fn() }).rileva(true);
    expect(f.toast).toEqual([{ testo: 'Questo telefono non espone il GPS', stile: 'warn' }]);
  });

  it('se la modifica non parte (archivio occupato) niente toast di successo e lo stato UI non cambia', () => {
    const occupato = new Error('ErroreOccupato');
    const p = prepara({ geo: true, esito: BASE, modificaLancia: occupato });
    p.api.rileva(true);
    expect(p.errori).toEqual([occupato]);
    expect(p.toast).toEqual([{ testo: 'Cerco la posizione…', stile: undefined }]);
    expect(p.s.ui.luogoAttuale).toBeNull();
  });
});
