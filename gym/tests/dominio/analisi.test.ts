// Oro analisi.json: 200 storie casuali CON collisioni di data (C-31) rieseguite sulla 1.0 congelata. Ordinamento,
// aderenza, esitoEs, valoreProg/punteggio, segnaliFatica, record (carico, rip, volume, «prima» della scheda
// compilata), progresso, giorno suggerito e al boot, ultimaSerie, tuttiEs, volume per gruppi.
// La fixture è quella salvata nell'oro e il Dominio vive nell'universo della 1.0 (S1, S2): l'ora dell'oro (26/11/2026)
// cade dopo la fine di S2 e una Scheda 3 aggiunta con la procedura §7.6 non deve cambiare il confronto.
import { describe, expect, it } from 'vitest';
import type { EsitoEs, IdGruppo, ProgressoScheda, Sessione } from '../../src/types.ts';
import { schedaDiSessione } from '../../src/catalogo/calendario.ts';
import { exById, tuttiEs } from '../../src/dominio/esercizi.ts';
import { esitoEs, punteggio, segnaliFatica, valoreProg } from '../../src/dominio/esiti.ts';
import { giornoAlBoot, giornoSuggerito } from '../../src/dominio/giorno.ts';
import { aderenza, chiuseConSerie, progressoScheda, volumeGruppi } from '../../src/dominio/metriche.ts';
import { ultimaSerie } from '../../src/dominio/record.ts';
import { contestoA, dominioSu, htmlDaSegnale, leggiOro, ms, schedeV1 } from './aiuti.ts';

type Num = number | string | null;
interface Caso {
  seme: number; ordine: string[];
  aderenza: Record<string, [number, number, number | null]>;
  esiti: (EsitoEs & { sessId: string })[];
  valori: [string, string, Num, Num][];
  segnali: Record<string, string[]>;
  record: Record<string, [string | null, number | null, number | null][]>;
  volume: [string | null, number][];
  compilata: Record<string, string[]>;
  progresso: ProgressoScheda; suggerito: string | null; alBoot: string | null;
  ultima?: Record<string, ([number | null, number | null, boolean] | null)[]>;
  tutti?: string[];
  gruppi28?: Record<IdGruppo, { vol: number; serie: number }>;
  gruppiTutto?: Record<IdGruppo, { vol: number; serie: number }>;
}
/** fixture: seme → sedute, come perturba(storiaCasuale(seme, 4 + seme % 21, [S1, S2])) le ha date alla 1.0. */
const oro = leggiOro<{ commit: string; ora: string; fixture: Record<string, Sessione[]>; casi: Caso[] }>('analisi');
const storia = (seme: number): Sessione[] => {
  const s = oro.fixture[String(seme)];
  if (!s) throw new Error('fixture senza la storia ' + String(seme));
  return s;
};
/** Come `fin` dell'oracolo: -Infinity non sta in JSON. */
const fin = (v: number | null): Num => (v !== null && !Number.isFinite(v) ? String(v) : v);

describe('oro analisi.json', () => {
  it('200 storie della 1.0 di 8bb76de, con collisioni di data', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi.map((c) => c.seme)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
    const collisioni = oro.casi.reduce((n, c) => {
      const date = storia(c.seme).map((s) => s.data);
      return n + date.length - new Set(date).size;
    }, 0);
    expect(collisioni).toBeGreaterThan(50);
  });

  describe.each(oro.casi)('storia $seme', (c) => {
    const sessioni = storia(c.seme);
    const d = dominioSu(sessioni);
    const ctx = contestoA(d, oro.ora);
    const perId = new Map(d.sessioni().map((s) => [s.id, s]));
    const seduta = (id: string) => {
      const s = perId.get(id);
      if (!s) throw new Error('seduta ' + id);
      return s;
    };

    it('stesso ordine stabile della 1.0 (r.1617)', () => {
      expect(d.sessioni().map((s) => s.id)).toEqual(c.ordine);
    });
    it('aderenza di ogni seduta', () => {
      for (const [id, [ok, tot, pct]] of Object.entries(c.aderenza)) expect(aderenza(d, seduta(id)), id).toEqual({ ok, tot, pct });
    });
    it('esitoEs, valoreProg, punteggio sulle ultime due sedute', () => {
      for (const { sessId, ...atteso } of c.esiti) expect(esitoEs(d, ctx, seduta(sessId), atteso.id), sessId + ' ' + atteso.id).toEqual(atteso);
      for (const [sessId, exId, vp, pu] of c.valori) {
        const def = d.cat.defById(exId);
        if (!def) throw new Error(exId);
        expect([fin(valoreProg(seduta(sessId), def)), fin(punteggio(seduta(sessId), def))], sessId + ' ' + exId).toEqual([vp, pu]);
      }
    });
    it('segnaliFatica per scheda (testo HTML della 1.0 ricostruito)', () => {
      for (const sc of schedeV1()) {
        const mie = chiuseConSerie(d).filter((p) => schedaDiSessione(p, d.cat) === sc.id);
        expect(segnaliFatica(d, ctx, sc, mie).map(htmlDaSegnale)).toEqual(c.segnali[String(sc.id)]);
      }
    });
    it('recordCarico, recordRip (anche escludendo chi detiene il record), recordVolume', () => {
      const r = d.record();
      for (const [exId, righe] of Object.entries(c.record)) {
        for (const [escludi, carico, rip] of righe) {
          const e = escludi ?? undefined;
          expect([r.recordCarico(exId, e), r.recordRip(exId, e)], exId + ' senza ' + String(escludi)).toEqual([carico, rip]);
        }
      }
      for (const [escludi, v] of c.volume) expect(r.recordVolume(escludi ?? undefined)).toBe(v);
    });
    it('badge RECORD della scheda compilata (primaPerCompilata, INV-170)', () => {
      const r = d.record();
      for (const [id, nomi] of Object.entries(c.compilata)) {
        const s = seduta(id);
        const miei = Object.entries(s.esercizi).flatMap(([exId, arr]) => {
          const prima = r.primaPerCompilata(exId, s);
          return prima !== null && arr.some((x) => x.fatta && x.kg != null && x.kg > prima) ? [exById(d, ctx, exId)?.nome ?? exId] : [];
        });
        expect(miei.sort(), id).toEqual([...nomi].sort());
      }
    });
    it('progressoScheda, giornoSuggerito, giornoAlBoot', () => {
      expect(progressoScheda(d, ctx)).toEqual(c.progresso);
      expect(giornoSuggerito(d, ctx)).toBe(c.suggerito);
      expect(giornoAlBoot(d, ctx)).toBe(c.alBoot);
    });
    // solo per le prime 50 storie l'oro ha anche questi campi
    if (c.ultima !== undefined) it('ultimaSerie (con il clamp), tuttiEs, volumeGruppi(28) e (0)', () => {
      for (const [exId, serie] of Object.entries(c.ultima ?? {})) {
        expect(serie.map((_, i) => { const u = ultimaSerie(d, exId, i); return u ? [u.kg, u.reps, u.fatta] : null; }), exId).toEqual(serie);
      }
      expect(tuttiEs(d, ctx).map((e) => e.id)).toEqual(c.tutti);
      expect(volumeGruppi(d, 28, ms(oro.ora))).toEqual(c.gruppi28);
      expect(volumeGruppi(d, 0, ms(oro.ora))).toEqual(c.gruppiTutto);
    });
  });
});
