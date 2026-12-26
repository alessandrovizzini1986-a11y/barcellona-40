/* «Il percorso di oggi» (richiesta del 22/12): la seduta disegnata come l'altimetria di una tappa. Pura.
   - Ogni esercizio è una montagna del suo colore, ogni serie un punto; l'altezza è il carico della serie rispetto alla
     più pesante di quell'esercizio (fra oggi e l'ultima volta). Un superset è una montagna sola, A e B alternate.
   - La linea tratteggiata è l'ultima volta: dove il profilo la supera si sta facendo di più.
   - Le serie fatte si accendono, il cavallo sta sulla prossima; gli esercizi saltati restano spenti.
   - L'arrivo è stimato sul ritmo vero: durata reale / durata del piano nelle ultime 3 sedute dello stesso giorno e
     scheda (altrimenti le ultime 6), corretta strada facendo col ritmo di oggi. Provata sulle sedute vere: errore medio
     8 minuti contro i 18 della stima fissa di stimaMinuti. La durata reale è quella del lavoro, dalla prima serie
     fatta (l'ancora della seduta): ciò che sta fra «Inizia» e la prima serie, cioè riscaldamento e avvicinamento,
     non entra nel ritmo; i minuti di riscaldamento ancora da fare li aggiunge chi mostra l'arrivo (guida.ts). */
import type { Dominio, EpochMs, EsercizioPiatto, Serie, Sessione } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { saltato } from '../../dominio/giorno.ts';
import { valoreMostrato } from '../../dominio/prossima.ts';
import { precedenteSerie, ultimaSerie } from '../../dominio/record.ts';
import { colorEx } from '../colori.ts';
import { esc } from '../dom.ts';
import { fmtNum, fmtOra } from '../formato.ts';
import type { ModelloAllenamento } from './modello.ts';
import { nomeLato } from './riga-serie.ts';

export interface PassoPercorso {
  readonly exId: string; readonly i: number; readonly nome: string; readonly n: number;
  readonly fatta: boolean; readonly saltata: boolean;
  /** Altezze 0–1 di oggi e dell'ultima volta (null se non c'è). */
  readonly h: number; readonly prima: number | null;
  readonly testo: string; readonly testoPrima: string;
  /** Posizione orizzontale 0–100. */
  readonly x: number;
}
export interface ModelloPercorso {
  readonly passi: readonly PassoPercorso[];
  readonly monti: readonly { readonly da: number; readonly a: number; readonly colore: string; readonly passi: readonly number[]; readonly saltato: boolean }[];
  /** Fine della pianura di partenza, 0–100. */
  readonly avvio: number;
  /** Indice del passo da fare; -1 a percorso finito. */
  readonly qui: number;
  readonly fatti: number; readonly restano: number; readonly sopra: number;
  readonly arrivo: EpochMs; readonly iniziata: boolean;
}

/** Peso di una serie nel piano, in secondi: la stessa formula di stimaMinuti. */
const pesoS = (rec: number): number => (rec || COSTANTI.stimaDurata.recDefaultS) + COSTANTI.stimaDurata.extraS;

const mediana = (v: readonly number[]): number => {
  const o = [...v].sort((a, b) => a - b), m = o.length >> 1;
  return o.length % 2 ? o[m] ?? 1 : ((o[m - 1] ?? 1) + (o[m] ?? 1)) / 2;
};

/** Da quando conta il lavoro di una seduta iniziata: dalla prima serie fatta, se la seduta la ricorda (le sedute della
 *  1.0 no: per loro vale l'inizio). */
const inizioLavoro = (s: Pick<Sessione, 'ancora'>, inizio: EpochMs): EpochMs => Math.max(inizio, s.ancora ?? 0);

/** Durata reale / durata del piano delle sedute passate; 1 senza sedute utili (durata fra 15 minuti e 3 ore). */
export function ritmo(d: Dominio, giorno: string, scheda: number): number {
  const dati = d.sessioni().flatMap((s) => {
    if (!s.chiusa || !s.inizio || !s.fine) return [];
    const vero = (s.fine - inizioLavoro(s, s.inizio)) / 1000;
    const piano = Object.entries(s.esercizi).reduce((t, [id, arr]) => {
      const e = d.cat.defById(id);
      return e ? t + pesoS(e.rec) * arr.filter((x) => x.fatta).length : t;
    }, 0);
    return vero >= 900 && vero <= 10_800 && piano > 0 ? [{ r: vero / piano, uguale: s.giorno === giorno && s.scheda === scheda }] : [];
  });
  const uguali = dati.filter((x) => x.uguale).slice(-3), usa = uguali.length ? uguali : dati.slice(-6);
  return usa.length ? mediana(usa.map((x) => x.r)) : 1;
}

/** «Quanto pesa» la serie: 1RM stimato col carico, secondi o ripetizioni senza. L'assistenza è negativa: meno è meglio. */
function sforzo(ex: EsercizioPiatto, kg: number | null, reps: number | null): number | null {
  if (ex.tipo === 'tempo' || ex.corpo || !kg) return reps;
  return kg * (1 + (reps ?? 0) / (kg < 0 ? -30 : 30));
}

/** Da sforzo ad altezza 0–1: 1 = la serie più dura dell'esercizio. */
function quota(v: number | null, cima: number): number | null {
  if (v === null) return null;
  if (cima < 0) return v < 0 ? cima / v : 1;
  return cima > 0 ? Math.max(0, v) / cima : 1;
}

function testoSerie(ex: EsercizioPiatto, kg: number | null, reps: number | null): string {
  const r = reps === null ? 'max' : fmtNum(reps);
  if (ex.tipo === 'tempo') return r + '″';
  if (ex.corpo || !kg) return reps === null ? 'al massimo' : r + ' rip';
  const c = ex.doppio && kg > 0 ? fmtNum(kg) + '+' + fmtNum(kg) : fmtNum(Math.abs(kg));
  return (kg < 0 ? 'assist. ' : '') + c + ' kg × ' + r;
}

/** Spazio fra due montagne, in serie. */
const VALLE = 1.5;
/** Pianura prima della prima montagna, in serie: lì aspetta il cavallo. */
const AVVIO = 3;

export function modelloPercorso(d: Dominio, m: ModelloAllenamento, scheda: number, adesso: EpochMs): ModelloPercorso | null {
  const g = m.giorno, ses: Sessione | null = m.sessione;
  if (!g?.esercizi.length) return null;
  const gruppi: EsercizioPiatto[][] = [];
  for (const e of g.esercizi) {
    const u = gruppi.at(-1);
    if (e.ss && u?.[0]?.ss === e.ss) u.push(e);
    else gruppi.push([e]);
  }
  const lunghezza = gruppi.reduce((t, gr) => t + gr.reduce((n, e) => n + (e.tipo === 'rt' ? 1 : e.serie), 0), 0) + VALLE * gruppi.length + AVVIO;
  const passi: PassoPercorso[] = [];
  const monti: { da: number; a: number; colore: string; passi: number[]; saltato: boolean }[] = [];
  let pos = AVVIO;
  for (const gr of gruppi) {
    const da = pos;
    pos += VALLE / 2;
    const dati = gr.map((ex) => {
      const lati = d.cat.defById(ex.id)?.lati === true;
      const finito = m.card.find((c) => c.ex.id === ex.id)?.finito === true, salta = saltato(ses, ex.id);
      const serie = Array.from({ length: ex.tipo === 'rt' ? 1 : ex.serie }, (_, i) => {
        const x: Serie | undefined = ses?.esercizi[ex.id]?.[i], u = ultimaSerie(d, ex.id, i), p = precedenteSerie(d, ex.id, i);
        const kg = ex.corpo ? null : valoreMostrato(x, ex.target[i], u, 'kg').valore;
        const reps = valoreMostrato(x, ex.target[i], u, 'reps').valore;
        return { fatta: ex.tipo === 'rt' ? finito : !!x?.fatta, kg, reps, p, v: sforzo(ex, kg, reps ?? p?.reps ?? null), vp: p ? sforzo(ex, ex.corpo ? null : p.kg, p.reps) : null };
      });
      const valori = serie.flatMap((s) => [s.v, s.vp]).filter((v): v is number => v !== null);
      return { ex, lati, salta, serie, cima: valori.length ? Math.max(...valori) : 0 };
    });
    const monte = { da: 0, a: 0, colore: colorEx(gr[0]?.id ?? ''), passi: [] as number[], saltato: dati.every((x) => x.salta) };
    for (let i = 0; i < Math.max(...dati.map((x) => x.serie.length)); i++) {
      for (const { ex, lati, salta, serie, cima } of dati) {
        const s = serie[i];
        if (!s) continue;
        monte.passi.push(passi.length);
        passi.push({
          exId: ex.id, i, nome: ex.nome, n: ex.serie, fatta: s.fatta, saltata: salta && !s.fatta,
          h: quota(s.v, cima) ?? 0.6, prima: quota(s.vp, cima), x: ((pos + 0.5) / lunghezza) * 100,
          testo: (ex.tipo === 'rt' ? 'ripetizioni totali' : (lati ? nomeLato(i) : 'serie ' + String(i + 1) + ' di ' + String(ex.serie)) +
            ' · ' + testoSerie(ex, s.kg, s.reps)),
          testoPrima: s.p ? testoSerie(ex, ex.corpo ? null : s.p.kg, s.p.reps) : '',
        });
        pos++;
      }
    }
    pos += VALLE / 2;
    monte.da = (da / lunghezza) * 100;
    monte.a = (pos / lunghezza) * 100;
    monti.push(monte);
  }

  const daFare = (p: PassoPercorso): boolean => !p.fatta && !p.saltata;
  let qui = passi.findIndex((p) => p.exId === m.attivo && daFare(p));
  if (qui < 0) qui = passi.findIndex(daFare);
  const peso = (p: PassoPercorso): number => pesoS(g.esercizi.find((e) => e.id === p.exId)?.rec ?? 0);
  const somma = (f: (p: PassoPercorso) => boolean): number => passi.filter(f).reduce((t, p) => t + peso(p), 0);
  const fatti = passi.filter((p) => p.fatta).length, base = ritmo(d, g.id, scheda), pianoFatto = somma((p) => p.fatta);
  // il ritmo di oggi conta sempre di più: con 8 serie fatte vale quanto lo storico
  let r = base;
  if (ses?.inizio && fatti >= 3 && pianoFatto > 0) {
    const oggi = Math.min(3, Math.max(0.5, (adesso - inizioLavoro(ses, ses.inizio)) / 1000 / pianoFatto));
    r = (base * 8 + oggi * fatti) / (8 + fatti);
  }
  return {
    passi, monti, avvio: (AVVIO / lunghezza) * 100, qui, fatti, restano: passi.filter(daFare).length, iniziata: !!ses?.inizio,
    sopra: passi.filter((p) => p.fatta && p.prima !== null && p.h > p.prima + 1e-6).length,
    arrivo: adesso + somma(daFare) * r * 1000,
  };
}

/* ── disegno: coordinate 0–100 × 0–100, y verso il basso; il CSS allarga l'SVG alla card ── */
const TERRA = 100, VALICO = 84, CIMA = 26;
/** Le quote stanno quasi tutte fra 0,6 e 1: si allarga quella fascia, altrimenti le salite non si vedono. */
export const altezza = (h: number): number => VALICO - (VALICO - CIMA) * (0.42 + 0.58 * Math.min(1, Math.max(0, (h - 0.55) / 0.45)));
const f = (n: number): string => String(Math.round(n * 100) / 100);

/** Curva morbida fra i punti, senza mai superarne l'altezza (tangenti orizzontali). */
function curva(p: readonly (readonly [number, number])[]): string {
  return p.map(([x, y], i) => {
    const q = p[i - 1];
    if (!q) return 'M' + f(x) + ' ' + f(y);
    const mx = (q[0] + x) / 2;
    return 'C' + f(mx) + ' ' + f(q[1]) + ' ' + f(mx) + ' ' + f(y) + ' ' + f(x) + ' ' + f(y);
  }).join('');
}

/** Il crinale di una montagna: da valico a valico, una cima per serie e una selletta fra una serie e l'altra. */
function crinale(da: number, a: number, cime: readonly (readonly [number, number])[]): string {
  const punti: (readonly [number, number])[] = [[da, VALICO]];
  cime.forEach((c, i) => {
    const q = cime[i - 1];
    if (q) punti.push([(q[0] + c[0]) / 2, Math.max(q[1], c[1]) + 9]);
    punti.push(c);
  });
  return curva([...punti, [a, VALICO]]);
}

/** Punto in cui sta il cavallo, in percentuale della zona. */
export function puntoCavallo(m: ModelloPercorso): { x: number; y: number } {
  const p = m.passi[m.qui];
  if (!p) return { x: 93, y: VALICO };
  return m.fatti === 0 && !m.iniziata ? { x: m.avvio, y: VALICO + 2 } : { x: p.x, y: altezza(p.h) };
}

/** La riga sotto il profilo: la serie scelta col dito, o la prossima. */
export function dettaglioHtml(m: ModelloPercorso, k: number): string {
  const p = m.passi[k];
  const saltate = m.passi.filter((x) => x.saltata).length;
  if (!p) return '<span class="pz-dove"><b>Arrivato!</b><small>' + (saltate ? String(m.fatti) + ' serie fatte, ' + String(saltate) + (saltate === 1 ? ' saltata' : ' saltate') : 'Tutte le serie sono fatte') + '</small></span>';
  const stato = p.saltata ? 'saltato' : p.fatta ? '✓ fatta' : k === m.qui ? (m.iniziata ? 'adesso' : 'si parte da qui') : '';
  return '<span class="pz-dove"><b>' + esc(p.nome) + '</b><small>' + (stato ? '<i>' + stato + '</i> · ' : '') + esc(p.testo) +
    (p.testoPrima ? ' <span class="pz-prima">(ultima volta ' + esc(p.testoPrima) + ')</span>' : '') + '</small></span>' +
    '<button type="button" class="btn sm pz-vai" data-a="percorso-vai" data-ex="' + esc(p.exId) + '">Vai ›</button>';
}

export function percorsoHtml(m: ModelloPercorso | null, k?: number): string {
  if (!m) return '';
  const scelto = k ?? m.qui;
  let monti = '', luce = '', ombra = '', clip = '';
  m.monti.forEach((mo, j) => {
    const mie = mo.passi.flatMap((i) => { const p = m.passi[i]; return p ? [p] : []; });
    const linea = crinale(mo.da, mo.a, mie.map((p) => [p.x, altezza(p.h)] as const));
    const piena = (j ? linea : 'M0 ' + String(VALICO) + 'L' + linea.slice(1)) + 'V' + String(TERRA) + 'H' + f(j ? mo.da : 0) + 'Z';
    const st = ' style="--exc:' + mo.colore + '"';
    monti += '<path class="pz-m"' + st + ' d="' + piena + '"/><path class="pz-c' + (mo.saltato ? ' salt' : '') + '"' + st + ' d="' + linea + '"/>';
    luce += '<path class="pz-l"' + st + ' d="' + piena + '"/><path class="pz-lc"' + st + ' d="' + linea + '"/>';
    const prima = mie.filter((p) => p.prima !== null);
    if (prima.length > 1) ombra += '<path class="pz-o" d="' + curva(prima.map((p) => [p.x, altezza(p.prima ?? 0)] as const)) + '"/>';
    // ogni serie fatta accende la sua fetta; la prima e l'ultima della montagna arrivano a valle
    mie.forEach((p, i) => {
      if (!p.fatta) return;
      const a = mie[i - 1], b = mie[i + 1], x0 = a ? (a.x + p.x) / 2 : mo.da, x1 = b ? (b.x + p.x) / 2 : mo.a;
      clip += '<rect data-m="' + String(j) + '" x="' + f(x0) + '" y="0" width="' + f(x1 - x0 + 0.1) + '" height="100"/>';
    });
  });
  const q = puntoCavallo(m), sc = m.passi[scelto], finito = m.qui < 0;
  const eta = finito ? 'traguardo' : m.iniziata ? 'arrivo previsto' : 'se parti ora';
  return '<section class="percorso" data-testid="percorso" aria-label="Il percorso di oggi">' +
    '<div class="pz-testa"><span class="eyebrow">Il percorso di oggi</span><span class="pz-eta">' + eta +
    ' <b class="tnum" data-testid="percorso-arrivo">🏁' + (finito ? '' : ' ' + esc(fmtOra(m.arrivo))) + '</b></span></div>' +
    '<div class="pz-zona" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">' +
    '<defs><clipPath id="pz-fatte">' + clip + '</clipPath></defs>' + monti + '<g clip-path="url(#pz-fatte)">' + luce + '</g>' + ombra + '</svg>' +
    '<i class="pz-mira"' + (sc ? ' style="left:' + f(sc.x) + '%;top:' + f(altezza(sc.h)) + '%"' : ' hidden') + '></i>' +
    '<span class="pz-cavallo" style="left:' + f(q.x) + '%;top:' + f(q.y) + '%"></span></div>' +
    '<div class="pz-riga">' + dettaglioHtml(m, scelto) + '</div>' +
    '<p class="pz-leg"><span class="pz-tr"></span>l\'ultima volta' +
    (m.sopra ? '<b>▲ ' + String(m.sopra) + ' serie sopra' + '</b>' : '') + '</p></section>';
}
