/* Riferimenti di volume RP (contratto §3.12, bp-4 §8.5, D-24): un <details> chiuso sotto la mappa, mai in vista
   trainer, mai nel Report né in «Da sapere»/«Da valutare». Testi neutri; barra con le fasce MV/MEV/MAV/MRV nella scala
   della mappa, corallo oltre il massimo (P14, decisione 3: le classi z0…z4 restano, i colori stanno in storico.css),
   indicatore col numero di serie DIRETTE (stessa finestra della mappa), testo della zona, indirette a parte, badge
   «da verificare» sulle righe con verificato:false (glutei, deltoidi laterali). Nessuna azione: i landmark non cambiano
   target, suggerimenti, aderenza o segnali. Puro. */
import type { IdRP, RisultatoMappa, SchedaDef } from '../../types.ts';
import { LANDMARK, MUSCOLI_RP, NOMI_RP, ORDINE_RP, serieDirette, testoZona, zonaRP } from '../../dominio/landmark.ts';
import { contributiDi } from '../../dominio/muscoli.ts';
import { esc } from '../dom.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';

/** Testi nuovi di P10 (bp-4 §8.5), non nel catalogo di ui/testi.ts (P07). */
export const T = {
  titolo: 'Riferimenti di volume (RP) · indicativi',
  finestra7: 'Serie dirette negli ultimi 7 giorni.',
  finestra28: 'Serie dirette a settimana, media delle ultime 4 settimane.',
  dirette: '{n} serie dirette',
  indirette: '+ {n} indirette, non contate da RP',
  nota: 'Valori di Renaissance Periodization per intermedi; per chi inizia il minimo efficace è più basso. Contano solo le serie dirette. La scheda la decide il trainer.',
  nessuna: 'Nessun muscolo con serie dirette nelle ultime 4 settimane o nella scheda.',
} as const;

export interface RigaLandmark {
  readonly id: IdRP; readonly nome: string; readonly serie: number; readonly indirette: number;
  readonly zona: string; readonly verificato: boolean;
  /** Percentuali sulla barra: fine di MEV-, MEV, MAV, verso MRV; posizione dell'indicatore. */
  readonly fasce: readonly [number, number, number, number]; readonly indicatore: number; readonly rif: string;
}

const numero = (n: number): string => fmtNum(n, 1);
const intervallo = (x: readonly [number, number]): string => numero(x[0]) + '–' + numero(x[1]);

/** bp-4 §8.3: le righe dei muscoli con serie dirette nelle ultime 4 settimane (`ris28`, finestra 'media4') o allenati
 *  direttamente (peso 1) dalla scheda, qualunque sia la finestra mostrata; numeri e zona vengono da `ris` (la finestra
 *  della mappa). */
export function righeLandmark(ris: RisultatoMappa, ris28: RisultatoMappa, sc: SchedaDef): RigaLandmark[] {
  const dirette = serieDirette(ris), dirette28 = serieDirette(ris28);
  const nellaScheda = (rp: IdRP): boolean => sc.giorni.some((g) => g.esercizi.some((e) => {
    const c = contributiDi(e.id);
    return e.tipo !== 'rt' && !!c && MUSCOLI_RP[rp].some((m) => c[m] === 1);
  }));
  return ORDINE_RP.filter((rp) => dirette28[rp].serie > 0 || nellaScheda(rp)).map((rp): RigaLandmark => {
    const lm = LANDMARK[rp], x = dirette[rp];
    const scala = Math.max(lm.mrv[1] * 1.15, x.serie * 1.05, 1);
    const pc = (v: number): number => Math.round((Math.min(v, scala) / scala) * 1000) / 10;
    return {
      id: rp, nome: NOMI_RP[rp], serie: x.serie, indirette: x.indirette, zona: testoZona(zonaRP(x.serie, lm)), verificato: lm.verificato,
      fasce: [pc(lm.mev[0]), pc(lm.mav[0]), pc(lm.mav[1]), pc(lm.mrv[1])], indicatore: pc(x.serie),
      rif: 'MEV ' + intervallo(lm.mev) + ' · MAV ' + intervallo(lm.mav) + ' · MRV ' + intervallo(lm.mrv),
    };
  });
}

function barra(r: RigaLandmark): string {
  const [a, b, c, dd] = r.fasce;
  const pezzo = (cls: string, da: number, a2: number): string =>
    '<i class="' + cls + '" style="left:' + String(da) + '%;width:' + String(Math.max(0, Math.round((a2 - da) * 10) / 10)) + '%"></i>';
  return '<div class="lmbarra" aria-hidden="true">' + pezzo('z0', 0, a) + pezzo('z1', a, b) + pezzo('z2', b, c) + pezzo('z3', c, dd) +
    pezzo('z4', dd, 100) + '<b class="lmind" style="left:' + String(r.indicatore) + '%"></b></div>';
}

/** Il <details data-a="landmark"> (chiuso salvo `aperto`, che la vista ricorda fra un disegno e l'altro). */
export function landmarkHtml(ris: RisultatoMappa, ris28: RisultatoMappa, sc: SchedaDef, aperto: boolean): string {
  const righe = righeLandmark(ris, ris28, sc);
  const corpo = righe.map((r) => '<div class="lmriga"><div class="lmt"><b>' + esc(r.nome) + '</b>' +
      (r.verificato ? '' : '<span class="badge-verifica">' + esc(testo('badge.daVerificare')) + '</span>') +
      '<span class="lmn tnum">' + esc(T.dirette.replace('{n}', numero(r.serie))) + ' · ' + esc(r.zona) + '</span></div>' +
      barra(r) +
      '<div class="lmrif">' + esc(r.rif) + (r.indirette > 0 ? ' · ' + esc(T.indirette.replace('{n}', numero(r.indirette))) : '') + '</div></div>').join('');
  return '<details class="card landmark" data-a="landmark"' + (aperto ? ' open' : '') + '><summary>' + esc(T.titolo) + '</summary>' +
    '<p class="muted">' + esc(ris.finestra === '7g' ? T.finestra7 : T.finestra28) + '</p>' +
    (corpo || '<p class="muted">' + esc(T.nessuna) + '</p>') + '<p class="muted lmnota">' + esc(T.nota) + '</p></details>';
}
