/* Mappa muscolare (contratto §3.12, bp-3 §9.4–9.6, C-12): figura davanti e dietro colorata per fascia di serie
   settimanali, elenco per gruppo (il percorso da tastiera e da lettore di schermo: le regioni sono aria-hidden),
   dettaglio del muscolo scelto, legenda, esclusi (RT «serie libere» e, C-12, esercizi senza contributi «senza mappa»),
   nota e badge «da verificare» finché il trainer non approva i contributi. Puro: il conteggio è serieSettimanali (P04),
   lo stato (finestra, muscolo) sta in StatoUi.mappa. Numeri nuovi: virgola, al più un decimale (§5.2). */
import type { Fascia, FinestraMappa, IdGruppo, IdMuscolo, ModoApp, RisultatoMappa, VoceMuscolo } from '../../types.ts';
import { GRUPPI } from '../../dominio/metriche.ts';
import { MUSCOLI } from '../../dominio/muscoli.ts';
import { esc } from '../dom.ts';
import { fmtData, fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';
import { ORIGINE, REGIONI, SAGOMA, VIEWBOX, poligono, specchia, type VistaMappa } from './mappa-geometria.ts';

export interface ModelloMappa {
  readonly ris: RisultatoMappa; readonly selezionato: IdMuscolo | null; readonly verificata: boolean; readonly modo: ModoApp;
}

/** Testi nuovi di P10 che non stanno nel catalogo di ui/testi.ts (P07): le varianti per la media di 4 settimane e le
 *  righe nuove (rapporto P10). */
export const T = {
  intestazione: '{finestra} · al {data}',
  nota28: 'Media settimanale delle serie fatte nelle ultime 4 settimane. Muscolo principale = 1 serie, di supporto = ½. Fasce dagli studi sul volume settimanale (meno di 5, 5–9, 10 e oltre). Mappa indicativa: da verificare col trainer.',
  vuota28: 'Nessuna serie nelle ultime 4 settimane.',
  senzaMappa: 'Senza mappa: {nomi} (contributi muscolari ancora da aggiungere)',
  tocca: 'Tocca un muscolo per vedere da quali esercizi arrivano le serie.',
  nessunEsercizio: 'Nessun esercizio fatto lo ha allenato in questo periodo.',
  finestra: 'Periodo della mappa',
  davanti: 'Davanti',
  dietro: 'Dietro',
  serie: 'serie',
  fascia: 'fascia',
  aria: 'Mappa muscolare, {finestra}: {elenco}',
  ariaVuota: 'nessuna serie',
} as const;

/** bp-3 §9.4: legenda e nome della fascia. */
export const FASCE: Readonly<Record<Fascia, string>> = { 0: '0', 1: '1–4,5', 2: '5–9,5', 3: '10 e oltre' };

/** Segnaposto {nome} come testo() di P07, per i testi locali (un nome con «$» resta com'è). */
const riempi = (t: string, p: Readonly<Record<string, string>>): string => t.replace(/\{(\w+)\}/g, (tutto, k: string) => p[k] ?? tutto);
const nomeMuscolo = (id: IdMuscolo): string => MUSCOLI.find((m) => m.id === id)?.nome ?? id;
const numero = (n: number): string => fmtNum(n, 1);
const finestraTxt = (f: FinestraMappa): string => testo(f === '7g' ? 'mappa.finestra7' : 'mappa.finestra28');
/** «(ultimi 7 giorni)» / «(media 4 settimane)» */
const tra = (f: FinestraMappa): string => '(' + finestraTxt(f).toLowerCase() + ')';
const conSerie = (r: RisultatoMappa): VoceMuscolo[] =>
  MUSCOLI.map((m) => r.voci[m.id]).filter((v) => v.serie > 0).sort((a, b) => b.serie - a.serie);

/** L'SVG delle due figure; ogni regione (metà e specchio) è un <polygon class="m fN" data-m>. Il tocco passa per la
 *  delega sull'svg (data-a="mappa-muscolo"), anche fuori dalle regioni («tocco vicino», nella vista). */
export function mappaSVG(m: ModelloMappa): string {
  const attivi = conSerie(m.ris);
  const elenco = attivi.length ? attivi.map((v) => nomeMuscolo(v.id) + ' ' + numero(v.serie) + ' ' + T.serie).join(', ') : T.ariaVuota;
  const figura = (vista: VistaMappa): string => {
    const [ox, oy] = ORIGINE[vista];
    const regioni = REGIONI.filter((r) => r.vista === vista).map((r) => {
      const cls = 'm f' + String(m.ris.voci[r.m].fascia) + (m.selezionato === r.m ? ' sel' : '');
      return [r.punti, specchia(r.punti)].map((p) => '<polygon class="' + cls + '" data-m="' + r.m + '" points="' + poligono(p) + '"/>').join('');
    }).join('');
    return '<g transform="translate(' + String(ox) + ',' + String(oy) + ')"><path class="sagoma" d="' + SAGOMA[vista] + '"/>' + regioni +
      '<text class="mlbl" x="100" y="442" text-anchor="middle">' + (vista === 'davanti' ? T.davanti : T.dietro) + '</text></g>';
  };
  return '<svg class="mappa" viewBox="0 0 ' + String(VIEWBOX.w) + ' ' + String(VIEWBOX.h) + '" role="img" data-a="mappa-muscolo" aria-label="' +
    esc(riempi(T.aria, { finestra: finestraTxt(m.ris.finestra).toLowerCase(), elenco })) + '">' +
    figura('davanti') + figura('dietro') + '</svg>';
}

/** bp-3 §9.6: tabella per gruppo, un <button aria-pressed> per muscolo (Muscolo · Serie · Fascia). Il nome accessibile
 *  viene dal contenuto, «Dorsali: 7,5 serie, fascia 5–9,5»: le parole che a schermo non si vedono stanno in span
 *  .parlato (nascosti alla vista, letti dal lettore di schermo), così il nome contiene il testo visibile nello stesso
 *  ordine (WCAG 2.5.3). Un aria-label diverso dal testo a schermo lo violerebbe. */
export function elencoMuscoli(m: ModelloMappa): string {
  return (Object.keys(GRUPPI) as IdGruppo[]).map((g) => {
    const righe = MUSCOLI.filter((x) => x.gruppo === g).map((x) => {
      const v = m.ris.voci[x.id], on = m.selezionato === x.id;
      return '<button type="button" class="mriga' + (on ? ' on' : '') + '" data-a="mappa-muscolo" data-m="' + x.id + '" aria-pressed="' +
        String(on) + '">' +
        '<i class="mq f' + String(v.fascia) + '" aria-hidden="true"></i><span class="mn">' + esc(x.nome) + '</span><span class="parlato">: </span>' +
        '<span class="ms tnum">' + numero(v.serie) + '</span><span class="parlato"> ' + T.serie + ', ' + T.fascia + ' </span>' +
        '<span class="mf">' + FASCE[v.fascia] + '</span></button>';
    }).join('');
    return righe ? '<div class="mgr"><div class="eyebrow">' + esc(GRUPPI[g].nome) + '</div>' + righe + '</div>' : '';
  }).join('');
}

/** «Dorsali · 7,5 serie (ultimi 7 giorni) · fascia 5–9,5» e, sotto, da quali esercizi arrivano le serie. */
export function dettaglioMuscolo(v: VoceMuscolo, finestra: FinestraMappa = '7g'): string {
  const da = v.da.map((c) => '<li>' + esc(c.nome) + ' · ' + numero(c.serie) + ' ' + T.serie + ' × ' + (c.peso === 1 ? '1' : '½') + '</li>').join('');
  return '<b>' + esc(nomeMuscolo(v.id)) + '</b> · ' + numero(v.serie) + ' ' + T.serie + ' ' + tra(finestra) + ' · ' + T.fascia + ' ' + FASCE[v.fascia] +
    (da ? '<ul>' + da + '</ul>' : '<p class="muted">' + T.nessunEsercizio + '</p>');
}

/** bp-3 §9.6: lo scheletro della card #mappaMuscoli. Il dettaglio è la regione aria-live="polite": resta lo stesso nodo
 *  fra un disegno e l'altro (un lettore di schermo non annuncia una regione live appena inserita) e cambia solo il suo
 *  contenuto; sopra e sotto si riscrivono a ogni disegno. */
export const SCHELETRO_MAPPA = '<div class="mtop"></div><div class="mdett" data-testid="mappa-dettaglio" aria-live="polite"></div>' +
  '<div class="mbase"></div>';

/** Il contenuto delle tre parti dello scheletro. */
export interface PartiMappa { readonly sopra: string; readonly dettaglio: string; readonly sotto: string }

/** Sopra: testata, periodo, scelta della finestra, figura, legenda; dettaglio del muscolo scelto; sotto: elenco, esclusi
 *  e nota. Senza serie nella finestra: figura tutta fascia 0 e la frase «Nessuna serie…», dettaglio vuoto (il CSS lo
 *  nasconde), niente elenco. */
export function partiMappa(m: ModelloMappa): PartiMappa {
  const r = m.ris, f = r.finestra;
  const vuota = conSerie(r).length === 0;
  const scelta = (v: FinestraMappa): string => '<button type="button" role="radio" aria-checked="' + String(f === v) + '" class="' +
    (f === v ? 'on' : '') + '" data-a="mappa-finestra" data-v="' + v + '">' + esc(finestraTxt(v)) + '</button>';
  const voce = m.selezionato ? r.voci[m.selezionato] : null;
  const nomi = (motivo: 'rt' | 'senza-mappa'): string => r.esclusi.filter((x) => x.motivo === motivo).map((x) => x.nome).join(', ');
  const rt = nomi('rt'), senza = nomi('senza-mappa');
  return {
    sopra: '<div class="mtesta"><div class="eyebrow">' + esc(testo('mappa.titolo')) + '</div>' +
        (m.verificata ? '' : '<span class="badge-verifica">' + esc(testo('badge.daVerificare')) + '</span>') + '</div>' +
      '<p class="mper">' + esc(riempi(T.intestazione, { finestra: finestraTxt(f), data: fmtData(r.al).slice(0, 5) })) + '</p>' +
      '<div class="storico-seg" role="radiogroup" aria-label="' + T.finestra + '">' + scelta('7g') + scelta('media4') + '</div>' +
      '<div class="mfig">' + mappaSVG(m) + '</div>' +
      '<div class="mleg">' + ([0, 1, 2, 3] as const).map((x) => '<span><i class="mq f' + String(x) + '" aria-hidden="true"></i>' + FASCE[x] + '</span>').join('') + '</div>' +
      (vuota ? '<p class="mvuota">' + esc(f === '7g' ? testo('mappa.vuota') : T.vuota28) + '</p>' : ''),
    dettaglio: vuota ? '' : voce ? dettaglioMuscolo(voce, f) : '<p class="muted">' + T.tocca + '</p>',
    sotto: (vuota ? '' : '<div class="melenco">' + elencoMuscoli(m) + '</div>') +
      (rt ? '<p class="muted mescl">' + esc(testo('mappa.esclusi', { nomi: rt })) + '</p>' : '') +
      (senza ? '<p class="muted mescl">' + esc(riempi(T.senzaMappa, { nomi: senza })) + '</p>' : '') +
      '<p class="muted mnota">' + esc(f === '7g' ? testo('mappa.nota') : T.nota28) + '</p>',
  };
}
