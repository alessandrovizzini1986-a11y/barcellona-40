/* Date locali, settimane, scheda di una seduta (contratto §3.2, inventario §5). Puro: l'ora arriva come argomento.
   Le date 'AAAA-MM-GG' sono nel fuso del telefono (mai toISOString, r.1057). */
import type { CatalogoMinimo, DataISO, EpochMs, SchedaDef, SchedaMinima, SessioneLike } from '../types.ts';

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
