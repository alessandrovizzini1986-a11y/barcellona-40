/* Modelli puri dello Storico (contratto §3.12, bp-4 §6.1–6.2, D-06): sommari delle sedute per i <summary>
   (r.3110–3119) e piccoli calcoli condivisi dai moduli della vista. Niente DOM, niente orologio: l'ora arriva dal
   Contesto o come argomento. Aderenza e statistiche delle sedute chiuse passano dalla memo del dominio
   (d.memoSeduta, valida fino al prossimo invalida()), così lo Storico non le ricalcola a ogni disegno. */
import type { DataISO, Dominio, EpochMs, SchedaDef, SchedaMinima, Servizi, Sessione, StatSessione } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { nomeGiorno } from '../../dominio/esercizi.ts';
import { aderenza, statSessione } from '../../dominio/metriche.ts';
import { fmtOra } from '../formato.ts';

/** Tutto ciò che serve a un <summary> dell'elenco sedute (bp-4 §6.1). */
export interface SommarioSeduta {
  id: string; data: DataISO; giornoTxt: string; pt: boolean; aderenzaPct: number | null;
  schedaNome: string; settimana: number; serie: number; vol: number; oraInizio: string | null; durataMin: number | null;
  luogoNome: string | null;
}

/** r.2865, r.3016, r.3112: minuti fra inizio e fine, almeno 1; null se manca l'uno o l'altro. */
export function durataMin(s: Pick<Sessione, 'inizio' | 'fine'>): number | null {
  return s.inizio && s.fine ? Math.max(1, Math.round((s.fine - s.inizio) / 60000)) : null;
}

/** statSessione (r.2206) con la memo del dominio per le sedute chiuse. */
export function statDi(d: Dominio, s: Sessione): StatSessione {
  return d.memoSeduta(s, 'stat', () => statSessione(s));
}

/* Date e settimane: copie di catalogo/calendario.ts (P01), che la matrice di §3.0 non lascia importare a ui/storico
   (rapporto P10). Stesse regole e stessi risultati. */

/** 12:00 locali di quel giorno. */
export function mezzogiornoDi(iso: DataISO): EpochMs {
  return new Date(iso + 'T12:00').getTime();
}

/** r.1495–1500: floor((iso T12 − inizio T00) / 7 giorni) + 1, limitata a [1, settimane]. */
export function settimanaDi(iso: DataISO, sc: SchedaMinima): number {
  const w = Math.floor((mezzogiornoDi(iso) - new Date(sc.inizio + 'T00:00').getTime()) / (7 * 864e5)) + 1;
  return Math.max(1, Math.min(sc.settimane, w));
}

/** schedaDi (r.1483–1493, INV-031): campo valido → 1° esercizio con serie fatta → 1° id rt → 1° id noto → data. */
export function schedaDi(d: Dominio, s: Sessione): SchedaDef {
  const cat = d.cat;
  if (s.scheda) {
    const x = cat.schedaPerId(s.scheda);
    if (x) return x;
  }
  const ids = Object.keys(s.esercizi);
  for (const id of ids) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc && (s.esercizi[id] ?? []).some((x) => x.fatta)) return sc;
  }
  for (const id of Object.keys(s.rt ?? {})) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc) return sc;
  }
  for (const id of ids) {
    const sc = cat.schedaDiEsercizio(id);
    if (sc) return sc;
  }
  return cat.schedaPerData(s.data);
}

/** r.1501 (INV-030): s.settimana se valorizzata, altrimenti dalla data nella sua scheda. */
export function settDi(d: Dominio, s: Sessione): number {
  return s.settimana || settimanaDi(s.data, schedaDi(d, s));
}

/** Le sedute chiuse dalla più recente (r.3086: filtro sulle chiuse, poi reverse). */
export function chiuseRecenti(d: Dominio): Sessione[] {
  return d.sessioni().filter((s) => s.chiusa).reverse();
}

/** Classe dell'aderenza (r.3054, r.3116): '' a target (≥ 95, o non calcolabile), 'mid' da 75 a 94, 'low' sotto 75. */
export function classeAderenza(pct: number | null): '' | 'mid' | 'low' {
  if (pct === null || pct >= COSTANTI.aderenza.verde) return '';
  return pct >= COSTANTI.aderenza.arancio ? 'mid' : 'low';
}

/** r.3110–3119 come dato: dalla più recente, una voce per seduta chiusa. Il nome del giorno viene dalla scheda del
 *  Contesto (nomeGiorno r.1771, INV-166), come nella 1.0. */
export function sommariStorico(s: Pick<Servizi, 'dominio' | 'contesto'>): readonly SommarioSeduta[] {
  const d = s.dominio, ctx = s.contesto();
  return chiuseRecenti(d).map((x): SommarioSeduta => {
    const st = statDi(d, x);
    return {
      id: x.id, data: x.data, giornoTxt: nomeGiorno(ctx, x.giorno) || x.giorno, pt: x.pt === true,
      aderenzaPct: aderenza(d, x).pct, schedaNome: schedaDi(d, x).nome, settimana: settDi(d, x),
      serie: st.serie, vol: st.vol, oraInizio: x.inizio ? fmtOra(x.inizio) : null, durataMin: durataMin(x),
      luogoNome: x.luogoNome ? x.luogoNome : null,
    };
  });
}
