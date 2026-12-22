/* Date locali, settimane, scheda di una seduta (contratto §3.2, inventario §5). Puro: l'ora arriva come argomento.
   Le date 'AAAA-MM-GG' sono nel fuso del telefono (mai toISOString, r.1057). */
import type { CatalogoMinimo, DataISO, EpochMs, SchedaDef, SchedaMinima, Sessione, SessioneLike } from '../types.ts';

const GIORNO_MS = 864e5;

const due = (n: number): string => String(n).padStart(2, '0');

/** r.1057 (oggiISO) su un istante qualsiasi. */
export function dataLocale(ms: EpochMs): DataISO {
  const d = new Date(ms);
  return String(d.getFullYear()) + '-' + due(d.getMonth() + 1) + '-' + due(d.getDate());
}

/** 12:00 locali di quel giorno (C-06): lontano da mezzanotte e dai cambi d'ora. */
export function mezzogiornoDi(iso: DataISO): EpochMs {
  return new Date(iso + 'T12:00').getTime();
}

export function aggiungiGiorni(iso: DataISO, n: number): DataISO {
  const d = new Date(iso + 'T12:00');
  d.setDate(d.getDate() + n);
  return dataLocale(d.getTime());
}

/** a − da, in giorni di calendario (i giorni di 23 o 25 ore contano 1). */
export function giorniTra(da: DataISO, a: DataISO): number {
  return Math.round((mezzogiornoDi(a) - mezzogiornoDi(da)) / GIORNO_MS);
}

/** r.1495–1500: floor((iso T12 − inizio T00) / 7 giorni) + 1, limitata a [1, settimane]. */
export function settimanaDi(iso: DataISO, sc: SchedaMinima): number {
  const g0 = new Date(sc.inizio + 'T00:00').getTime();
  const d = new Date(iso + 'T12:00').getTime();
  const w = Math.floor((d - g0) / (7 * GIORNO_MS)) + 1;
  return Math.max(1, Math.min(sc.settimane, w));
}

const conSerie = (s: SessioneLike): boolean => Object.values(s.esercizi).some((serie) => serie.some((x) => x.fatta)) ||
  Object.values(s.rt ?? {}).some((r) => (r.sec ?? 0) > 0);

/** Settimana di calendario della scheda senza limiti (0 o meno = prima dell'inizio). */
function settimanaGrezza(iso: DataISO, sc: SchedaMinima): number {
  return Math.floor((new Date(iso + 'T12:00').getTime() - new Date(sc.inizio + 'T00:00').getTime()) / (7 * GIORNO_MS)) + 1;
}

/** Richiesta del 21/12 («la settimana 4 l'ho saltata e mi proponevi i pesi della 5: tienine conto sempre»): la settimana
 *  del PROGRAMMA non è quella del calendario. Si parte dalla settimana di calendario della prima seduta con serie fatte
 *  nella scheda (com'era: chi comincia in ritardo parte da lì) e si avanza di una per ogni settimana di calendario
 *  PRECEDENTE in cui c'è stata almeno una seduta; una settimana senza sedute non fa avanzare. Senza buchi coincide con
 *  settimanaDi. Limitata a [1, settimane]. Dalla Scheda 3. `sedute`: tutte (si contano solo quelle della scheda, con serie fatte). */
export function settimanaEffettiva(iso: DataISO, sc: SchedaMinima, sedute: readonly SessioneLike[], cat: CatalogoMinimo): number {
  return Math.max(1, Math.min(sc.settimane, effettivaLibera(iso, sc, sedute, cat)));
}

/** Fuori periodo con le settimane saltate (dalla Scheda 3): 'prima' dell'inizio, 'dopo' solo quando sono state fatte
 *  tutte le settimane del programma (non a una data fissa: ogni settimana saltata sposta la fine). Schede 1 e 2: date. */
export function fuoriProgramma(iso: DataISO, sc: SchedaDef, sedute: readonly Sessione[],
  cat: CatalogoMinimo): 'prima' | 'dopo' | '' {
  if (sc.id < 3) return fuoriPeriodo(iso, sc);
  if (iso < sc.inizio) return 'prima';
  if (!sedute.some((s) => conSerie(s) && schedaDellaSeduta(s, cat).id === sc.id)) return fuoriPeriodo(iso, sc);   // mai cominciata: le date
  if (effettivaLibera(iso, sc, sedute, cat) <= sc.settimane) return '';
  // l'ultima settimana può stare a cavallo di due settimane di calendario (A venerdì, B lunedì): finisce coi suoi giorni fatti
  const ultimi = new Set(sedute.filter((s) => schedaDellaSeduta(s, cat).id === sc.id && settDi(s, cat) === sc.settimane && conSerie(s)).map((s) => s.giorno));
  return sc.giorni.every((g) => ultimi.has(g.id)) ? 'dopo' : '';
}

function effettivaLibera(iso: DataISO, sc: SchedaMinima, sedute: readonly SessioneLike[], cat: CatalogoMinimo): number {
  const c = settimanaGrezza(iso, sc);
  // le Schede 1 e 2 (l'universo della 1.0) restano col calendario, come le ha già viste Stefano
  if (sc.id < 3) return c;
  const fatte = new Set<number>();
  for (const s of sedute) {
    if (!conSerie(s)) continue;
    if (schedaDellaSeduta(s, cat).id !== sc.id) continue;
    const w = settimanaGrezza(s.data, sc);
    if (w >= 1 && w < c) fatte.add(w);
  }
  return fatte.size ? Math.min(...fatte) + fatte.size : c;
}

/** 21/12: riallinea `settimana` delle sedute (dalla Scheda 3 in poi: le schede prima restano come le ha viste Stefano)
 *  alla settimana del programma. Muta le sedute; restituisce quante ne ha cambiate. Idempotente. */
export function ricalcolaSettimane(sedute: Sessione[], cat: CatalogoMinimo): number {
  let n = 0;
  for (const s of sedute) {
    const sc = schedaDellaSeduta(s, cat);
    if (sc.id < 3 || s.chiusa === false && !s.ancora) continue;
    const w = settimanaEffettiva(s.data, sc, sedute, cat);
    if (s.settimana !== w) { s.settimana = w; n++; }
  }
  return n;
}

/** r.1483–1493 (schedaDi): la scheda, non solo il suo id. */
function schedaDellaSeduta(s: SessioneLike, cat: CatalogoMinimo): SchedaMinima {
  if (s.scheda) {
    const x = cat.schedaPerId(s.scheda);
    if (x) return x;
  }
  for (const id of Object.keys(s.esercizi)) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc && (s.esercizi[id] ?? []).some((x) => x.fatta)) return sc;
  }
  for (const id of Object.keys(s.rt ?? {})) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc) return sc;
  }
  for (const id of Object.keys(s.esercizi)) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc) return sc;
  }
  return cat.schedaPerData(s.data);
}

/** r.1483–1493, INV-031: campo valido → 1° esercizio con serie fatta → 1° id rt → 1° id esercizi noto → data. */
export function schedaDiSessione(s: SessioneLike, cat: CatalogoMinimo): number {
  return schedaDellaSeduta(s, cat).id;
}

/** r.1501, INV-030: s.settimana se valorizzata, altrimenti dalla data nella sua scheda. */
export function settDi(s: SessioneLike, cat: CatalogoMinimo): number {
  return s.settimana || settimanaDi(s.data, schedaDellaSeduta(s, cat));
}

/** r.1558–1560, INV-032. */
export function fuoriPeriodo(oggi: DataISO, sc: Pick<SchedaDef, 'inizio' | 'fine'>): 'prima' | 'dopo' | '' {
  return oggi < sc.inizio ? 'prima' : oggi > sc.fine ? 'dopo' : '';
}

/** 00:00:00.000 locale del giorno dopo. */
export function prossimaMezzanotte(ms: EpochMs): EpochMs {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}
