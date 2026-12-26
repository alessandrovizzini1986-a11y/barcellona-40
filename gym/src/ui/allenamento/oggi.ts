/* «Oggi» (IronHorse 3, passo 2: richiesta del 23/12). In cima all'Allenamento, al posto della card «Prossimo
   allenamento»: una frase che dice cosa tocca fare, a che ora si finisce, un bottone, e sotto ciò che l'app ha capito da
   sola. Ogni riga è un fatto calcolato dai dati (mai un consiglio inventato): settimana saltata, perché questo giorno,
   quali carichi salgono, quanto manca alla stella. Pura. */
import type { Contesto, Dominio, EpochMs, GiornoPiatto } from '../../types.ts';
import { giorniTra, settimanaDi } from '../../catalogo/calendario.ts';
import { giornoSuggerito } from '../../dominio/giorno.ts';
import { chiuseConSerie } from '../../dominio/metriche.ts';
import { esc } from '../dom.ts';
import { modelloSfida } from '../feste.ts';
import { fmtOra } from '../formato.ts';
import type { ModelloAllenamento } from './modello.ts';

export interface RigaCapita { readonly forte: string; readonly resto: string }
export interface ModelloOggi {
  /** da-fare: seduta da iniziare; in-corso: già iniziata; fatto: oggi ci si è già allenati. */
  readonly stato: 'da-fare' | 'in-corso' | 'fatto';
  readonly giorno: string; readonly consigliato: boolean;
  /** Il giorno che tocca la prossima volta: a seduta chiusa il giorno mostrato è ancora quello appena fatto. */
  readonly prossimo: string;
  readonly settimana: number; readonly settimane: number;
  readonly serie: number; readonly fatte: number;
  /** Ora d'arrivo se si parte adesso (o a seduta in corso), col ritmo vero. */
  readonly arrivo: EpochMs | null;
  readonly dataTxt: string;
  readonly capito: readonly RigaCapita[];
}

const giorni = (n: number): string => (n === 0 ? 'oggi' : n === 1 ? 'ieri' : String(n) + ' giorni fa');

export function modelloOggi(d: Dominio, ctx: Contesto, m: ModelloAllenamento, arrivo: EpochMs | null): ModelloOggi | null {
  const g: GiornoPiatto | null = m.giorno;
  if (!g?.esercizi.length || !m.hero || ctx.fuori !== '') return null;
  const chiuse = chiuseConSerie(d), ultima = chiuse.at(-1) ?? null;
  const fattoOggi = !m.sessione?.inizio && chiuse.some((s) => s.data === ctx.oggi);
  const sugg = giornoSuggerito(d, ctx);
  const capito: RigaCapita[] = [];

  // 1. settimane saltate: il programma è rimasto indietro rispetto al calendario
  const calendario = settimanaDi(ctx.oggi, ctx.scheda), saltate = calendario - ctx.settimana;
  if (saltate > 0 && ctx.daSeduta === null) {
    capito.push({ forte: 'Resti sulla settimana ' + String(ctx.settimana) + '.',
      resto: (saltate === 1 ? 'Ne hai saltata una' : 'Ne hai saltate ' + String(saltate)) + ', quindi non salgo alla ' + String(calendario) + '.' });
  }
  // 2. perché questo giorno
  if (!fattoOggi && ultima && g.id === sugg && ultima.giorno !== g.id) {
    capito.push({ forte: 'Tocca al giorno ' + g.id + '.', resto: 'L\'ultima seduta è stata il giorno ' + ultima.giorno + ', ' + giorni(giorniTra(ultima.data, ctx.oggi)) + '.' });
  } else if (!fattoOggi && g.id !== sugg && sugg) {
    capito.push({ forte: 'Hai scelto il giorno ' + g.id + '.', resto: 'In ordine toccherebbe il giorno ' + sugg + ': lo cambi qui sotto.' });
  }
  // 3. i carichi che salgono rispetto alla settimana prima
  const su = fattoOggi ? [] : m.prossimo?.righe.filter((r) => r.su) ?? [];
  // «+10» è in chili, «+2+2» chili per lato; «+12 rip» e «+5"» hanno già la loro unità
  const quanto = (delta: string): string => (/^\+[\d.,+]+$/.test(delta) ? delta + ' kg' : delta.replace(/ rip$/, ' ripetizioni').replace(/"$/, ' secondi'));
  if (su.length === 1 && su[0]) capito.push({ forte: su[0].nome + ' sale.', resto: quanto(su[0].delta) + ' rispetto alla settimana scorsa.' });
  else if (su.length > 1) {
    capito.push({ forte: String(su.length) + ' esercizi salgono.', resto: su.slice(0, 3).map((x) => x.nome + ' ' + quanto(x.delta)).join(', ') + (su.length > 3 ? ' e altri.' : '.') });
  }
  // 4. la stella delle feste
  const sfida = modelloSfida(d, ctx.oggi);
  if (sfida && sfida.fatte < sfida.obiettivo) {
    const mancano = sfida.obiettivo - sfida.fatte;
    capito.push(mancano === 1 && !fattoOggi
      ? { forte: 'Con questa accendi la stella.', resto: 'È l\'ultima seduta che manca all\'albero.' }
      : { forte: (mancano === 1 ? 'Manca 1 seduta' : 'Mancano ' + String(mancano) + ' sedute') + ' alla stella.', resto: 'Hai tempo fino al 6 gennaio.' });
  }
  return {
    stato: m.sessione?.inizio ? 'in-corso' : fattoOggi ? 'fatto' : 'da-fare',
    giorno: g.id, consigliato: g.id === sugg, prossimo: sugg ?? g.id, settimana: ctx.settimana, settimane: ctx.scheda.settimane,
    serie: m.hero.tot, fatte: m.hero.fatte, arrivo,
    dataTxt: new Date(ctx.adesso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }),
    capito,
  };
}

export function oggiHtml(o: ModelloOggi | null): string {
  if (!o) return '';
  const titolo = o.stato === 'in-corso' ? 'Stai facendo il <b>giorno ' + esc(o.giorno) + '</b>.'
    : o.stato === 'fatto' ? 'Per oggi hai <b>finito</b>.'
      : (o.consigliato ? 'Oggi tocca al ' : 'Oggi fai il ') + '<b>giorno ' + esc(o.giorno) + '</b>.';
  const ora = o.arrivo ? fmtOra(o.arrivo) : '';
  const sotto = 'Settimana ' + String(o.settimana) + ' di ' + String(o.settimane) + ' · ' + (o.stato === 'in-corso'
    ? String(o.fatte) + ' serie su ' + String(o.serie) + (ora ? ' · arrivo previsto <b class="tnum" data-z="oggi-ora">' + ora + '</b>' : '')
    : o.stato === 'fatto' ? 'la prossima volta: giorno ' + esc(o.prossimo)
      : String(o.serie) + ' serie' + (ora ? ' · se parti ora finisci verso le <b class="tnum" data-z="oggi-ora">' + ora + '</b>' : ''));
  const bottone = o.stato === 'in-corso' ? '<button type="button" class="og-via" data-a="guida">Continua</button>'
    : '<button type="button" class="og-via' + (o.stato === 'fatto' ? ' lieve' : '') + '" data-a="inizia">' + (o.stato === 'fatto' ? 'Allenati ancora' : 'Inizia') + '</button>';
  return '<section class="oggi" data-testid="oggi" data-stato="' + o.stato + '" aria-label="Oggi"><div class="og-aura" aria-hidden="true"></div>' +
    '<p class="og-eyebrow">' + esc(o.dataTxt) + '</p><h2 class="og-titolo">' + titolo + '</h2><p class="og-sotto">' + sotto + '</p>' + bottone +
    (o.capito.length ? '<ul class="og-capito" aria-label="Capito da sola">' + o.capito.map((r) => '<li><span><b>' + esc(r.forte) + '</b> ' + esc(r.resto) + '</span></li>').join('') + '</ul>' : '') +
    '</section>';
}
