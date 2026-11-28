/* Logica pura del tastierino da sala (contratto §3.11, bp-3 §7.3–§7.8; prototipo proto/tastierino.mjs, 14 casi).
   Nessun DOM, nessuna eccezione: un tasto rifiutato restituisce lo STESSO oggetto stato (chi chiama vibra 'annulla').
   Il display tiene il valore assoluto e il segno a parte: per gli assistiti il carico salvato è negativo (r.1079).
   Testi nuovi della 2.0: numeri con la virgola (fmtNum, §5.2). */
import type { Campo, EsercizioPiatto, InfoCella } from '../../types.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';

/** Contratto §3.11, più `ultima` (quarto tasto rapido «Ultima: X» di bp-3 §7.3, che l'unione del contratto non ha):
 *  sostituisce il display col valore dell'ultima volta. */
export type Tasto =
  | { tipo: 'cifra'; c: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' }
  | { tipo: 'decimale' } | { tipo: 'cancella' } | { tipo: 'azzera' } | { tipo: 'segno' } | { tipo: 'ripristina' }
  | { tipo: 'passo'; d: number } | { tipo: 'avanti' } | { tipo: 'dischi' } | { tipo: 'conferma' } | { tipo: 'chiudi' }
  | { tipo: 'ultima'; v: number };
export interface RegolaCampo { decimali: 0 | 2; cifreIntere: 3; max: number; segnoAmmesso: boolean }
/** testo senza segno, con la virgola; fresco = il prossimo tasto sostituisce (display selezionato). */
export interface StatoDisplay { testo: string; negativo: boolean; fresco: boolean }

const CIFRE = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
type Cifra = (typeof CIFRE)[number];
export const eCifra = (c: string): c is Cifra => (CIFRE as readonly string[]).includes(c);

/** reps: interi fino a 999 · kg: 2 decimali fino a 500 (assistiti: 200, come il min −200 di r.2314) e segno ammesso. */
export function regolaCampo(campo: Campo, ex: Pick<EsercizioPiatto, 'assist' | 'tipo'>): RegolaCampo {
  if (campo === 'reps') return { decimali: 0, cifreIntere: 3, max: 999, segnoAmmesso: false };
  return { decimali: 2, cifreIntere: 3, max: ex.assist ? 200 : 500, segnoAmmesso: ex.assist };
}

/** Display appena aperto (fresco): il primo tasto sostituisce il valore, come una calcolatrice. */
export function daNumero(n: number | null): StatoDisplay {
  return { testo: n === null ? '' : fmtNum(Math.abs(n)), negativo: n !== null && n < 0, fresco: true };
}

/** '22,' → 22 · '' → null · ',' → null · mai −0. */
export function valore(st: StatoDisplay): number | null {
  if (st.testo === '' || st.testo === ',') return null;
  const v = parseFloat(st.testo.replace(',', '.'));
  if (Number.isNaN(v)) return null;
  return v === 0 ? 0 : st.negativo ? -v : v;
}

/** bp-3 §7.4, regole 1–6. I tasti che non toccano il display (avanti, dischi, conferma, chiudi, ripristina) e quelli
 *  rifiutati restituiscono `st` stesso. */
export function premi(st: StatoDisplay, t: Tasto, r: RegolaCampo): StatoDisplay {
  switch (t.tipo) {
    case 'cifra': {
      const base = st.fresco ? '' : st.testo;
      const [int = '', dec] = base.split(',');
      let nuovo: string;
      if (dec !== undefined) {
        if (dec.length >= r.decimali) return st;
        nuovo = base + t.c;
      } else {
        nuovo = (int === '0' ? '' : int) + t.c;                    // niente zeri iniziali: 007 → 7
        if (nuovo.length > r.cifreIntere) return st;
      }
      if (parseFloat(nuovo.replace(',', '.')) > r.max) return st;  // il dominio non riceve mai valori assurdi
      return { testo: nuovo, negativo: st.negativo, fresco: false };
    }
    case 'decimale': {
      if (r.decimali === 0) return st;
      const base = st.fresco ? '' : st.testo;
      if (base.includes(',')) return st;
      return { testo: (base === '' ? '0' : base) + ',', negativo: st.negativo, fresco: false };
    }
    case 'cancella':
      return { testo: st.fresco ? '' : st.testo.slice(0, -1), negativo: st.negativo, fresco: false };
    case 'azzera':
      return { testo: '', negativo: st.negativo, fresco: false };
    case 'segno':
      return r.segnoAmmesso ? { testo: st.testo, negativo: !st.negativo, fresco: st.fresco } : st;
    case 'passo': {
      // sul valore mostrato in assoluto: per gli assistiti +2,5 aumenta l'assistenza (−35 → −37,5); quarti di kg (r.2423)
      const v = Math.abs(valore(st) ?? 0);
      const q = r.decimali ? 4 : 1;
      const nv = Math.min(r.max, Math.max(0, Math.round((v + t.d) * q) / q));
      return { testo: fmtNum(nv), negativo: st.negativo, fresco: true };
    }
    case 'ultima':
      return { testo: fmtNum(Math.abs(t.v)), negativo: t.v < 0, fresco: true };
    default:
      return st;
  }
}

/** Unità letta nel testo invisibile: «chili per lato», «chili di assistenza», «ripetizioni», «secondi». */
function unita(ex: EsercizioPiatto, campo: Campo, negativo: boolean, uno: boolean): string {
  if (campo === 'reps') {
    if (ex.tipo === 'tempo') return uno ? 'secondo' : 'secondi';
    if (ex.tipo === 'rt') return 'RT';
    return uno ? 'ripetizione' : 'ripetizioni';
  }
  const chili = uno ? 'chilo' : 'chili';
  if (ex.assist) return chili + (negativo ? ' di assistenza' : ' di zavorra');
  if (ex.doppio) return chili + ' per ' + ex.doppio;
  if (ex.uni) return chili + ' per ' + ex.uni;
  if (ex.perMano) return chili + ' a mano';
  return chili;
}

/** aria-valuetext (bp-3 §7.8): «22,5 chili per lato» · «35 chili di assistenza» · «6 ripetizioni» · «40 secondi». */
export function testoAria(st: StatoDisplay, ex: EsercizioPiatto, campo: Campo): string {
  const v = valore(st);
  if (v === null) return 'vuoto';
  const a = Math.abs(v);
  return fmtNum(a) + ' ' + unita(ex, campo, st.negativo, a === 1);
}

const passo = (d: number): Tasto => ({ tipo: 'passo', d });

/** bp-3 §7.3. P = ex.passo (2,5 di default, r.1579). kg dischi/macchina: −P · +P/2 · +P (il mezzo passo solo se è un
 *  multiplo di 0,25: con P = 1,25 diventa −P · +P · +2P); manubri: −P · +P · +2P; reps: −1 · +1 · +2; secondi e RT:
 *  −5 · +5 · +10. Quarto tasto: 🧮 se capaceDischi, altrimenti «Ultima: X» se esiste (mai per l'RT). */
export function tastiRapidi(ex: EsercizioPiatto, campo: Campo | 'rt', ultima: number | null): Tasto[] {
  if (campo === 'rt') return [passo(-5), passo(5), passo(10)];
  let tasti: Tasto[];
  if (campo === 'reps') tasti = ex.tipo === 'tempo' ? [passo(-5), passo(5), passo(10)] : [passo(-1), passo(1), passo(2)];
  else {
    const p = ex.passo || 2.5;
    const mezzo = p / 2;
    const manubri = ex.doppio === 'mano' || ex.perMano || !Number.isInteger(mezzo * 4);
    tasti = manubri ? [passo(-p), passo(p), passo(2 * p)] : [passo(-p), passo(mezzo), passo(p)];
    if (capaceDischi(ex)) return [...tasti, { tipo: 'dischi' }];
  }
  return ultima === null ? tasti : [...tasti, { tipo: 'ultima', v: ultima }];
}

/** bp-3 §7.3: hack squat, curl EZ, french press EZ (carico per lato o attrezzo a dischi). */
export function capaceDischi(ex: Pick<EsercizioPiatto, 'doppio' | 'attrezzo'>): boolean {
  return ex.doppio === 'lato' || /dischi|bilanciere|asta/i.test(ex.attrezzo);
}

/** I 7 casi di bp-3 §7.7, nell'ordine di esitoSpunta (giorno completo → niente timer; superset pos. 1 → niente timer). */
export function etichettaConferma(c: InfoCella | { rt: true }): string {
  if ('rt' in c) return testo('cassetto.salvaRT');
  if (c.fatta) return testo('cassetto.salva');
  if (c.chiudeIlGiorno) return testo('cassetto.confermaFine');
  if (c.ex.ssPos === 1 && c.partner) return testo('cassetto.confermaSuperset', { partner: c.partner.nome });
  if (c.ex.rec > 0) return testo('cassetto.conferma', { recTxt: c.ex.recTxt });
  return testo('cassetto.confermaSemplice');
}

/** Tastiera fisica (bp-3 §7.8): cifre, `,` e `.` (lo stesso separatore), Backspace, Delete, Tab (cambia campo),
 *  ↑/↓ (±passo), Home (0) / End (massimo), Enter (conferma), Escape (chiude). null = tasto non gestito. */
export function tastoDaTastiera(chiave: string, passoCampo: number, max: number): Tasto | null {
  if (eCifra(chiave)) return { tipo: 'cifra', c: chiave };
  switch (chiave) {
    case ',': case '.': case 'Decimal': return { tipo: 'decimale' };
    case 'Backspace': return { tipo: 'cancella' };
    case 'Delete': return { tipo: 'azzera' };
    case 'ArrowUp': return passo(passoCampo);
    case 'ArrowDown': return passo(-passoCampo);
    case 'Home': return passo(-max);
    case 'End': return passo(max);
    case 'Tab': return { tipo: 'avanti' };
    case 'Enter': return { tipo: 'conferma' };
    case 'Escape': return { tipo: 'chiudi' };
    default: return null;
  }
}
