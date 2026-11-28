/* «Da sistemare» (contratto §3.12, bp-1 §6.2): le sedute aperte che non sono in corso. Puro; la classe viene da
   classifica() di persistenza/bonifica.ts (§3.0), le azioni le esegue la vista con s.esegui (C-03):
   - «dimenticata» (serie spuntate, mai chiusa): «Chiudi ora» → modifica('chiudi-dimenticata') (chiusa, fine resta
     null, chiusaIl = adesso; non inventa dati) oppure «Scarta» → modifica('annulla-seduta') (snapshot pre-annulla);
   - «bozza» (valori scritti ma niente spuntato): «Scarta» → modifica('scarta-bozza') (snapshot pre-scarta-bozza).
   Le «in corso» non compaiono, i fantasmi li toglie già la bonifica. Mai in vista trainer. */
import type { Contesto, DataISO, EpochMs, Stato } from '../../types.ts';
import { nomeGiorno } from '../../dominio/esercizi.ts';
import { classifica, segnali } from '../../persistenza/bonifica.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';

/** Testi nuovi di P10 (bp-1 §6.2), non nel catalogo di ui/testi.ts (P07). */
export const T = {
  titolo: 'Da sistemare',
  spiega: 'Sedute rimaste aperte: chiudi quelle che hai fatto davvero, scarta le prove. Finché restano aperte non contano nello storico.',
  chiudi: 'Chiudi ora',
  scarta: 'Scarta',
  fatte: '{n} serie spuntate, mai chiusa',
  fatta: '1 serie spuntata, mai chiusa',
  scritte: '{n} valori scritti, nessuna serie spuntata',
  scritto: '1 valore scritto, nessuna serie spuntata',
  appunti: 'Solo appunti, nessuna serie spuntata',
  confermaScarta: 'Scarto la seduta del {data}? Non finisce nello storico.',
  chiusa: 'Seduta chiusa: ora è nello storico ✔',
  scartata: 'Seduta scartata',
} as const;

export interface VoceDaSistemare {
  readonly id: string; readonly data: DataISO; readonly giornoTxt: string; readonly classe: 'bozza' | 'dimenticata';
  readonly serieFatte: number; readonly valori: number;
}

/** Le aperte classificate «bozza» o «dimenticata» adesso, nell'ordine dello stato (dalla più vecchia). */
export function vociDaSistemare(stato: Readonly<Stato>, adesso: EpochMs, ctx: Contesto): VoceDaSistemare[] {
  const out: VoceDaSistemare[] = [];
  for (const s of stato.sessioni) {
    const c = classifica(s, adesso);
    if (c !== 'bozza' && c !== 'dimenticata') continue;
    const g = segnali(s);
    out.push({ id: s.id, data: s.data, giornoTxt: nomeGiorno(ctx, s.giorno) || s.giorno, classe: c, serieFatte: g.fatte, valori: g.scritte });
  }
  return out;
}

/** La card #daSistemare; '' senza voci. */
export function daSistemareHtml(voci: readonly VoceDaSistemare[]): string {
  if (!voci.length) return '';
  const riga = (v: VoceDaSistemare): string => {
    const n = (uno: string, molti: string, k: number): string => (k === 1 ? uno : molti.replace('{n}', String(k)));
    const cosa = v.classe === 'dimenticata' ? n(T.fatta, T.fatte, v.serieFatte) : v.valori ? n(T.scritto, T.scritte, v.valori) : T.appunti;
    const id = esc(v.id);
    return '<li class="dsriga ' + v.classe + '"><div class="grow"><b>' + fmtData(v.data) + ' · ' + esc(v.giornoTxt) + '</b>' +
      '<span>' + cosa + '</span></div><div class="dsazioni">' +
      (v.classe === 'dimenticata' ? '<button type="button" class="btn sm pri" data-a="chiudi-dimenticata" data-id="' + id + '">' + T.chiudi + '</button>' : '') +
      '<button type="button" class="btn sm danger" data-a="scarta-bozza" data-id="' + id + '">' + T.scarta + '</button></div></li>';
  };
  return '<div class="card dasistemare noshare"><div class="eyebrow">' + T.titolo + '</div><p class="muted">' + T.spiega + '</p>' +
    '<ul>' + voci.map(riga).join('') + '</ul></div>';
}
