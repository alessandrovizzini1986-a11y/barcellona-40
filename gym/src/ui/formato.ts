/* Formati di data, ora e numeri (INV-224, contratto §3.9, §5.2). I testi ereditati dalla 1.0 tengono i numeri col
   punto (li produce il dominio); fmtNum è per i testi NUOVI della 2.0 (virgola it-IT, bp-3 §3.5). */
import type { DataISO, EpochMs, InfoProg } from '../types.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { esc } from './dom.ts';

/** gg/mm/aa (r.1058). Un istante si converte prima nella data LOCALE (mai toISOString). */
export function fmtData(x: DataISO | EpochMs): string {
  const iso = typeof x === 'number' ? dataLocale(x) : x;
  const [a = '', m = '', g = ''] = iso.split('-');
  return g + '/' + m + '/' + a.slice(2);
}

/** HH:MM it-IT, '' se manca (r.1059: anche 0 conta come mancante). */
export function fmtOra(ms: EpochMs | null): string {
  return ms ? new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
}

/** it-IT con la virgola, niente separatore delle migliaia: 22,5 · 8,75 · 1250. Mai «-0»: ICU scrive il segno
 *  anche sullo zero negativo e su ciò che arrotonda a zero, quindi quei valori diventano 0 prima di formattare. */
export function fmtNum(n: number, maxDecimali = 2): string {
  if (Math.abs(n) < 0.5 / 10 ** maxDecimali) n = 0;
  return n.toLocaleString('it-IT', { maximumFractionDigits: maxDecimali, useGrouping: false });
}

/** toLocaleDateString('it-IT', opz) sul mezzogiorno locale della data (lontano dai cambi d'ora). */
export function fmtDataLunga(iso: DataISO, opz: Intl.DateTimeFormatOptions): string {
  return new Date(iso + 'T12:00').toLocaleDateString('it-IT', opz);
}

/** 'ven 20 nov' (selettore del report, r.3241). */
export function fmtGiornoBreve(iso: DataISO): string {
  return fmtDataLunga(iso, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** C-17: HTML di statoProgTxt IDENTICO alla 1.0 (r.1539–1545); '' per null. */
export function testoProgHtml(i: InfoProg | null): string {
  if (!i) return '';
  if (i.tipo === 'base') return '<br>Settimana ' + String(i.settimana) + ': si parte dal carico base.';
  return '<br>Settimana ' + String(i.w) + ': max ' + String(i.max) + ' rip a ' + esc(i.kgTxt) + ' kg → ' +
    (i.su ? '<b>' + esc(i.su) + '</b>' : 'target invariato') + '.';
}
