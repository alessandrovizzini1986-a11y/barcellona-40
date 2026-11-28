// Aiuti dei test degli strumenti da sala (P09): esercizi veri del catalogo (S1, S2), celle e Servizi finti che
// registrano ogni scrittura e controllano che passi da esegui (C-03). Dati solo sintetici.
import { expect, vi } from 'vitest';
import type {
  Aptica, Archivio, BersaglioCassetto, Campo, EsercizioPiatto, GiornoPiatto, InfoCella, InfoTimerVisibile, MotivoModifica,
  Servizi, Sessione, Stato, StatoSchermo, StatoTimer, StileToast,
} from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { valoreMostrato } from '../../src/dominio/prossima.ts';
import { creaStatoUi } from '../../src/ui/stato-ui.ts';
import { stato as statoV4 } from '../fabbrica/sintetico.ts';

const vuoto = creaDominio(catalogo, () => []);

/** Il giorno `g` della scheda `sc` (1 o 2, immutabili) alla settimana `w`, senza storia. */
export function giorno(sc: 1 | 2, g: string, w = 1): GiornoPiatto {
  const s = catalogo.schedaPerId(sc);
  const gg = s ? vuoto.schedaSettimana(w, s).giorni.find((x) => x.id === g) : undefined;
  if (!gg) throw new Error('manca il giorno ' + g + ' della scheda ' + String(sc));
  return gg;
}

/** Esercizio piatto della scheda 1 o 2 (settimana w). */
export function es(id: string, w = 1): EsercizioPiatto {
  const def = catalogo.defById(id);
  if (!def) throw new Error('manca ' + id);
  return vuoto.appiattisci(def, w);
}

/** Cella come la darebbe P08 (InfoCella), valori dal target salvo `scritto`. */
export function cella(ex: EsercizioPiatto, i: number, o: {
  campo?: Campo; fatta?: boolean; chiude?: boolean; partner?: EsercizioPiatto | null; ultimaReps?: number | null;
  scritto?: { kg?: number | null; reps?: number | null }; giorno?: GiornoPiatto;
} = {}): InfoCella {
  const tg = ex.target[i];
  const serie = o.scritto ? { kg: o.scritto.kg ?? null, reps: o.scritto.reps ?? null, fatta: !!o.fatta } : undefined;
  return {
    ex, giorno: o.giorno ?? { id: 'X', nome: 'Giorno X', esercizi: [ex] }, i, campo: o.campo ?? 'kg',
    kg: valoreMostrato(serie, tg, null, 'kg'), reps: valoreMostrato(serie, tg, null, 'reps'),
    fatta: !!o.fatta, max: !!tg && !('rt' in tg) && tg.max, ultimaReps: o.ultimaReps ?? null,
    chiudeIlGiorno: !!o.chiude, partner: o.partner ?? null,
  };
}

export interface Finti {
  s: Servizi;
  stato: Stato;
  /** nomi passati a esegui, in ordine */
  eseguiti: string[];
  /** scritture di serie.imposta, con il nome dell'esegui che le contiene */
  imposte: { b: BersaglioCassetto; v: number | null; dentro: string | null }[];
  spunte: { exId: string; i: number; dentro: string | null }[];
  modifiche: { motivo: MotivoModifica; dentro: string | null }[];
  toast: { testo: string; stile: StileToast | undefined }[];
  /** errori presi da esegui (eccezione sincrona o promessa rifiutata), col nome dell'azione: i test li vogliono vuoti */
  errori: { nome: string; errore: unknown }[];
  vibra: ReturnType<typeof vi.fn<Aptica['vibra']>>;
  motore: { aggiungi: ReturnType<typeof vi.fn<(d: 15 | -15) => void>>; ferma: ReturnType<typeof vi.fn<() => void>> };
  schermo: { tocco: ReturnType<typeof vi.fn<() => void>>; aggiorna: ReturnType<typeof vi.fn<() => void>>; cambia(s: StatoSchermo): void };
  vai: ReturnType<typeof vi.fn<() => void>>;
  /** valori scritti in memoria per `exId:i:campo` (come una seduta) */
  scritti: Map<string, number | null>;
  imposta: { timer: StatoTimer | null; inCorso: { id: string; inizio: number } | null; prossima: string | null; cassetto: BersaglioCassetto | null };
}

/** Servizi finti: esegui chiama fn SUBITO e, come quello vero (C-03), non lancia né rifiuta mai: gli errori finiscono
 *  in `errori`. imposta/spunta/modifica annotano se sono state chiamate dentro un esegui. cella() segue i valori
 *  scritti (INV-078: scritto → target). */
export function serviziFinti(o: {
  esercizi?: readonly EsercizioPiatto[]; modo?: 'proprietario' | 'trainer'; modalita?: Archivio['modalita'];
  stato?: Stato; adesso?: number; celle?: (b: BersaglioCassetto, base: InfoCella | null) => InfoCella | null;
  schermo?: StatoSchermo;
} = {}): Finti {
  const st = o.stato ?? statoV4([]);
  const adesso = o.adesso ?? new Date('2026-11-16T18:00:00').getTime();
  const dominio = creaDominio(catalogo, () => st.sessioni);
  const esercizi = o.esercizi ?? [es('hack-squat', 6)];
  let dentro: string | null = null;
  let schermo: StatoSchermo = o.schermo ?? 'libero';
  const ascoltiSchermo: ((x: StatoSchermo) => void)[] = [];
  const f: Finti = {
    s: undefined as unknown as Servizi, stato: st, eseguiti: [], imposte: [], spunte: [], modifiche: [], toast: [], errori: [],
    vibra: vi.fn<Aptica['vibra']>(() => true),
    motore: { aggiungi: vi.fn<(d: 15 | -15) => void>(), ferma: vi.fn<() => void>() },
    schermo: { tocco: vi.fn<() => void>(), aggiorna: vi.fn<() => void>(), cambia: (x) => { schermo = x; for (const c of ascoltiSchermo) c(x); } },
    vai: vi.fn<() => void>(),
    scritti: new Map(),
    imposta: { timer: null, inCorso: null, prossima: null, cassetto: null },
  };
  const chiave = (exId: string, i: number, c: Campo): string => exId + ':' + String(i) + ':' + c;
  function cellaBase(b: BersaglioCassetto): InfoCella | null {
    const ex = esercizi.find((e) => e.id === b.exId);
    if (!ex) return null;
    const kg = f.scritti.get(chiave(b.exId, b.i, 'kg')), reps = f.scritti.get(chiave(b.exId, b.i, 'reps'));
    const scritto = kg === undefined && reps === undefined ? undefined : { kg: kg ?? null, reps: reps ?? null };
    return cella(ex, b.i, { campo: b.campo, ...(scritto ? { scritto } : {}) });
  }
  const archivio = {
    get stato() { return st; },
    get modalita() { return o.modalita ?? 'idb'; },
    modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void> {
      f.modifiche.push({ motivo, dentro });
      fn(st);
      return Promise.resolve();
    },
  } as unknown as Archivio;
  f.s = {
    modo: o.modo ?? 'proprietario', cat: catalogo, archivio, dominio,
    contesto: () => calcolaContesto(dominio, adesso, null),
    ui: creaStatoUi(o.modo ?? 'proprietario', 'allenamento'),
    motore: {
      stato: () => f.imposta.timer, aggiungi: f.motore.aggiungi, ferma: f.motore.ferma,
      avvia: vi.fn(), attivo: () => f.imposta.timer !== null, riconcilia: vi.fn(), sospendi: vi.fn(),
    },
    schermo: {
      tocco: f.schermo.tocco, aggiorna: f.schermo.aggiorna, stato: () => schermo, modalita: () => 'seduta', impostaModalita: vi.fn(),
      suCambio: (cb: (x: StatoSchermo) => void) => { ascoltiSchermo.push(cb); return () => { ascoltiSchermo.splice(ascoltiSchermo.indexOf(cb), 1); }; },
    },
    aptica: { tipo: 'vibrate', vibra: f.vibra },
    cassetto: { apri: vi.fn(), chiudi: vi.fn(), aperto: () => f.imposta.cassetto },
    serie: {
      imposta(b: BersaglioCassetto, v: number | null): Promise<void> {
        f.imposte.push({ b, v, dentro });
        f.scritti.set(chiave(b.exId, b.i, b.campo), v);
        return Promise.resolve();
      },
      spunta(exId: string, i: number): Promise<void> {
        f.spunte.push({ exId, i, dentro });
        return Promise.resolve();
      },
      cella: (b: BersaglioCassetto) => (o.celle ? o.celle(b, cellaBase(b)) : cellaBase(b)),
    },
    allenamento: {
      sedutaInCorso: () => f.imposta.inCorso, testoProssima: () => f.imposta.prossima, vaiAllaSerie: f.vai,
      prossimaSerie: () => null, fraseProssima: () => '', rtInCorsa: () => false, focusAperto: () => false,
      segnaPlank: vi.fn(),
    },
    adesso: () => adesso,
    toast: (testo: string, stile?: StileToast) => { f.toast.push({ testo, stile }); },
    esegui: (nome: string, fn: () => void | Promise<void>) => {
      f.eseguiti.push(nome);
      const prima = dentro;
      dentro = nome;
      try {
        const r = fn();
        if (r) r.catch((errore: unknown) => { f.errori.push({ nome, errore }); });
      } catch (errore) {
        f.errori.push({ nome, errore });
      } finally {
        dentro = prima;
      }
    },
  } as unknown as Servizi;
  return f;
}

/** Dopo un test: nessun errore preso da esegui, nemmeno da una promessa rifiutata (si aspetta un giro di eventi). */
export async function senzaErrori(f: Finti): Promise<void> {
  await new Promise<void>((fatto) => { setTimeout(fatto, 0); });
  expect(f.errori).toEqual([]);
}

/** Info del timer come le produce l'esecutore degli effetti (P05). */
export function infoTimer(o: Partial<InfoTimerVisibile> = {}): InfoTimerVisibile {
  return { tipo: 'recupero', label: 'Hack squat', restanteMs: 72_000, totMs: 150_000, frazione: 0.48, scaduto: false,
    cavallo: false, lampo: false, ...o };
}

/** Seduta aperta sintetica con serie fatte. */
export function sedutaAperta(o: { id?: string; giorno?: string; scheda?: number; inizio?: number; esercizi?: Sessione['esercizi']; rt?: Sessione['rt'] } = {}): Sessione {
  const s: Sessione = {
    id: o.id ?? 's1', data: '2026-11-16', giorno: o.giorno ?? 'A', scheda: o.scheda ?? 2, settimana: 6, chiusa: false,
    inizio: o.inizio ?? new Date('2026-11-16T17:37:00').getTime(), fine: null, esercizi: o.esercizi ?? {},
  };
  if (o.rt) s.rt = o.rt;
  return s;
}
