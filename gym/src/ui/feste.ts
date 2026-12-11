/* Addobbi delle feste (richiesta del 05/12: «addobbare temporaneamente fino al 6 gennaio»). Si accendono da soli dal
   1° dicembre al 6 gennaio e spariscono il 7: nessuno deve ricordarsi di toglierli.
   - inFeste / stagione: le date limite (vale ogni anno).
   - salutoFeste: Vigilia, Natale, Santo Stefano, 31/12, 1/1, Befana; negli altri giorni il saluto di sempre con 🎄.
   - modelloSfida / sfidaHtml: «Sfida delle feste», ispirata ai calendari dell'avvento delle app di allenamento
     (StrengthLog, FizzUp) e alle sfide di fine anno (Festive 500 di Strava): un albero di 9 palline (righe 1+3+5), una
     per seduta chiusa nel periodo, con la stella in cima alla nona. 9 = le sedute che si possono davvero fare (07/12: fatte
     1, 4 e 7 dicembre, in programma 10, 14, 17, 21, 28 e 30, poi stop fino all'8 gennaio): la stella si può accendere.
   Luci, neve e cappello sono solo CSS (body.feste, stile/feste.css). Puro, solo lettura. */
import type { DataISO, Dominio, EpochMs, Sessione } from '../types.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { esc } from './dom.ts';

/** Righe dell'albero dall'alto: una pallina per seduta. */
const RIGHE = [1, 3, 5] as const;
/** Sedute per accendere tutto l'albero e la stella. */
export const OBIETTIVO_FESTE = RIGHE.reduce((a, b) => a + b, 0);

/** Primo e ultimo giorno delle feste che contengono `data`; null fuori dal periodo. */
export function stagione(data: DataISO): { inizio: DataISO; fine: DataISO } | null {
  const a = Number(data.slice(0, 4)), m = Number(data.slice(5, 7)), g = Number(data.slice(8, 10));
  if (m === 12) return { inizio: String(a) + '-12-01', fine: String(a + 1) + '-01-06' };
  if (m === 1 && g <= 6) return { inizio: String(a - 1) + '-12-01', fine: String(a) + '-01-06' };
  return null;
}

export const inFeste = (data: DataISO): boolean => stagione(data) !== null;

/** Il saluto dei giorni di festa; negli altri giorni del periodo `base` con 🎄 al posto della sua emoji. */
export function salutoFeste(data: DataISO, base: string): string {
  if (!inFeste(data)) return base;
  const anno = Number(data.slice(0, 4));
  switch (data.slice(5)) {
    case '12-24': return 'Buona Vigilia 🎄';
    case '12-25': return 'Buon Natale 🎅';
    case '12-26': return 'Buon Santo Stefano 🎁';
    case '12-31': return 'Ciao ' + String(anno) + ' 🥂';
    case '01-01': return 'Buon ' + String(anno) + ' 🎆';
    case '01-06': return 'Buona Befana 🧦';
    default: return base.replace(/\s*\S+$/u, '') + ' 🎄';
  }
}

export interface ModelloSfida {
  readonly fatte: number; readonly obiettivo: number; readonly ultimoGiorno: boolean;
  /** Per ogni seduta contata, in ordine di data: true se ha esercizi saltati (la sua pallina tremola). Facoltativo. */
  readonly tremano?: readonly boolean[];
}

/** 11/12: una seduta «a metà» ha almeno un esercizio del giorno dichiarato saltato o senza nessuna serie fatta (né RT).
 *  Gli esercizi del giorno vengono dal catalogo; senza, da quelli scritti nella seduta. */
export function conSalti(d: Dominio, s: Sessione): boolean {
  if (Object.values(s.saltati ?? {}).some((v) => v)) return true;
  const def = d.cat.schedaPerId(s.scheda)?.giorni.find((g) => g.id === s.giorno);
  const ids = def ? def.esercizi.map((e) => e.id) : Object.keys(s.esercizi);
  return ids.some((id) => !(s.esercizi[id] ?? []).some((x) => x.fatta) && !((s.rt?.[id]?.sec ?? 0) > 0));
}

/** Sedute chiuse con almeno una serie fatta, nel periodo delle feste che contiene `oggi`; null fuori dal periodo.
 *  Una seduta saltata del tutto non accende nulla; una con esercizi saltati accende una pallina che tremola. */
export function modelloSfida(d: Dominio, oggi: DataISO): ModelloSfida | null {
  const st = stagione(oggi);
  if (!st) return null;
  const contate = d.sessioni().filter((s) => s.chiusa && s.data >= st.inizio && s.data <= st.fine &&
    Object.values(s.esercizi).some((serie) => serie.some((x) => x.fatta)))
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  return { fatte: contate.length, obiettivo: OBIETTIVO_FESTE, ultimoGiorno: oggi === st.fine, tremano: contate.map((s) => conSalti(d, s)) };
}

/** La sfida di oggi, pronta da mettere in pagina ('' fuori dal periodo): per le viste che non leggono il calendario. */
export const sfidaOggi = (d: Dominio, adesso: EpochMs): string => sfidaHtml(modelloSfida(d, dataLocale(adesso)));

/** L'albero: righe dall'alto (1, 3, 5 palline); si accende dal basso, come si addobba. */
export function sfidaHtml(m: ModelloSfida | null): string {
  if (!m) return '';
  const accese = Math.min(m.fatte, m.obiettivo), completo = m.fatte >= m.obiettivo;
  const righe: readonly number[] = RIGHE;
  // indice di accensione: la riga in basso (5 palline) per prima, in ordine di data
  const html = righe.map((n, r) => {
    const sotto = righe.slice(r + 1).reduce((a, b) => a + b, 0);
    return '<span class="fs-riga">' + Array.from({ length: n }, (_, k) => {
      const i = sotto + k;
      return '<i class="fs-p' + (i < accese ? ' on' + (m.tremano?.[i] ? ' trema' : '') : '') + '"></i>';
    }).join('') + '</span>';
  }).join('');
  const nTrema = (m.tremano ?? []).slice(0, accese).filter(Boolean).length;
  const legenda = nTrema ? '<small class="fs-trema">⚡ ' + (nTrema === 1 ? '1 pallina tremola' : String(nTrema) + ' palline tremolano') +
    ': ' + (nTrema === 1 ? 'seduta' : 'sedute') + ' con esercizi saltati</small>' : '';
  const mancano = m.obiettivo - accese;
  const nota = completo
    ? (m.fatte > m.obiettivo ? '🌟 Albero completo, e ' + String(m.fatte - m.obiettivo) + ' in più!' : '🌟 Albero completo: stella accesa!')
    : m.ultimoGiorno ? 'Ultimo giorno: ' + (mancano === 1 ? 'manca 1 seduta' : 'mancano ' + String(mancano) + ' sedute')
      : 'Ancora ' + String(mancano) + ' per accendere la stella';
  return '<section class="feste-sfida' + (completo ? ' completo' : '') + '" data-testid="sfida-feste" aria-label="Sfida delle feste: ' +
    String(m.fatte) + ' sedute su ' + String(m.obiettivo) + '">' +
    '<span class="fs-albero" aria-hidden="true"><span class="fs-stella">★</span>' + html + '<span class="fs-tronco"></span></span>' +
    '<span class="fs-testo"><b>🎄 Sfida delle feste</b><span class="fs-conto tnum">' + String(m.fatte) + ' di ' + String(m.obiettivo) +
    ' sedute</span><small>dal 1° dicembre al 6 gennaio</small><span class="fs-nota">' + esc(nota) + '</span>' + legenda + '</span></section>';
}
