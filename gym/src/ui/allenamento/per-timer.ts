/* Ciò che il motore del timer, la Focus Bar, la politica dello schermo e la voce chiedono all'allenamento
   (AllenamentoPerTimer, contratto §2, §3.10). La seduta in corso è UNA definizione (sessioneInCorso, C-16); la
   prossima serie e i suoi testi vengono dal dominio (C-14, D-09: quello che senti è quello che vedi). Dalla Scheda 3,
   se l'esercizio è da cominciare e la guida ne mostra l'avvicinamento (passoRampa di modello.ts, la stessa
   definizione), testo e frase dicono quel passo: voce, Focus Bar, avviso perso e timer nativo leggono tutti da qui.
   segnaPlank segna la serie del plank finito passando da esitoSpunta (INV-128/129) e non scrive mai senza una seduta
   valida (C-13, N-11). */
import type { AllenamentoPerTimer, EffettoSpunta, EpochMs, EsitoPlank, ProssimaSerie, Servizi, Sessione } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { annota, tenta, tentaAsync } from '../../errori/diagnostica.ts';
import { bloccoSalvato } from '../../dominio/blocco.ts';
import { sessioneInCorso } from '../../persistenza/bonifica.ts';
import { fraseProssima, prossimaSerie, testoProssima } from '../../dominio/prossima.ts';
import { esitoSpunta } from '../../dominio/spunta.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';
import { scorriSottoTestata } from '../scorri.ts';
import { annuncioRampa } from './azioni.ts';
import { applicaEffetti } from './effetti.ts';
import { disegnaFocus } from './focus.ts';
import { corrente, passoRampa, prossimoPlank } from './modello.ts';
import { togliSalto } from '../../dominio/giorno.ts';
import { nomeLato } from './riga-serie.ts';

/** Il giorno piatto della seduta stessa (scheda e settimana della seduta, non del calendario). */
function giornoDi(s: Servizi, ses: Sessione) {
  const sc = s.cat.schedaPerId(ses.scheda);
  return sc ? s.dominio.schedaSettimana(ses.settimana, sc).giorni.find((g) => g.id === ses.giorno) ?? null : null;
}

export function creaAllenamentoPerTimer(s: () => Servizi,
  doc: Document | null = typeof document === 'undefined' ? null : document): AllenamentoPerTimer {
  const prossima = (): ProssimaSerie | null => {
    const sv = s(), c = corrente(sv);
    return c.giorno ? prossimaSerie(sv.dominio, c.ctx, c.giorno, c.sessione) : null;
  };
  /** Il passo di avvicinamento che viene prima di `p`, se la guida lo mostra. Solo dalla Scheda 3: prima la voce dice
   *  sempre la serie di lavoro, come la 1.0. */
  const avvicinamento = (p: ProssimaSerie | null): ReturnType<typeof passoRampa> => {
    const sv = s(), c = corrente(sv);
    if (!p || p.idx !== 0 || !c.giorno || c.ctx.scheda.id < 3) return null;
    return passoRampa(sv, c.giorno, p.exId, c.sessione);
  };

  function segnaPlank(exId: string, idx: number, secondi: number, fine: EpochMs, viva: boolean, sessId: string | null): EsitoPlank {
    const sv = s(), adesso = sv.adesso();
    const no: EsitoPlank = { segnata: false, restano: 0, recSec: 0, nome: sv.cat.defById(exId)?.n ?? '', ultimo: false };
    if (sessId === null || adesso - fine > COSTANTI.finestraRipresaMs) return no;
    const ses = sv.archivio.stato.sessioni.find((x) => x.id === sessId);
    if (!ses || ses.chiusa) return no;
    const g = giornoDi(sv, ses), ex = g?.esercizi.find((e) => e.id === exId);
    if (!g || !ex || !ses.esercizi[exId]?.[idx] || ses.esercizi[exId][idx].fatta) return no;
    const inizioEraVuoto = ses.inizio == null;
    const ref: { x: Sessione | null } = { x: null };
    let p: Promise<void>;
    try {
      // INV-128: reps = secondi, kg = 0, fatta; l'inizio (se vuoto) è la fine del plank
      p = sv.archivio.modifica('serie-fatta', (st) => {
        const x = st.sessioni.find((y) => y.id === sessId), r = x?.esercizi[exId]?.[idx];
        if (!x || !r || x.chiusa || r.fatta) return;
        r.kg = 0;
        r.reps = secondi;
        r.fatta = true;
        togliSalto(x, exId);
        if (x.inizio == null) x.inizio = fine;
        ref.x = x;
      });
    } catch (e) {
      annota('errore', 'allenamento:plank', e);
      return no;
    }
    void tentaAsync('allenamento:plank', p);
    const x = ref.x;
    if (!x) return no;
    const restano = (x.esercizi[exId] ?? []).filter((r) => !r.fatta).length + Math.max(0, ex.serie - (x.esercizi[exId]?.length ?? 0));
    if (viva) {
      // side plank: si dice quale lato tocca adesso invece di quante ne restano (richiesta del 04/12)
      const prossimo = sv.dominio.cat.defById(exId)?.lati === true && restano ? prossimoPlank(ex, x) : null;
      sv.toast(testo('plank.completato', { sec: secondi }) + (prossimo ? testo('plank.oraLato', { lato: nomeLato(prossimo.idx) })
        : restano ? testo('plank.restano', { n: restano }) : testo('plank.finito')), 'good');
      // INV-129: stesso esitoSpunta della spunta manuale (record, allenamento completato); il motore ha già vibrato
      // «esercizio» e gestisce recupero e cavallo, quindi qui niente vibrazioni (una sola per spunta, INV-095).
      // «✔ {nome} completato» ripeterebbe il toast qui sopra («· esercizio finito»): la 1.0 ne dava uno (r.2832)
      const effetti = esitoSpunta(sv.dominio, sv.contesto(), {
        giorno: g, ex, i: idx, sessione: x, kg: 0, reps: secondi, inizioEraVuoto,
        geoConsenso: sv.archivio.stato.pref.geo === true, luogoNoto: !!x.luogoNome, focusAperto: sv.ui.focus.aperto,
        origine: 'plank', adesso,
      });
      const doppio = '✔ ' + ex.nome + ' completato';
      applicaEffetti(sv, effetti.flatMap((e): EffettoSpunta[] => (e.tipo === 'vibra' || (e.tipo === 'toast' && e.testo === doppio) ? []
        : e.tipo === 'festa' ? [{ ...e, firma: null }] : [e])));
    }
    return { segnata: true, restano, recSec: ex.rec, nome: ex.nome, ultimo: restano === 0 };
  }

  return {
    /** C-16: = sessioneInCorso dello stato; inizio = inizio ?? ancora (?? adesso per una seduta con soli valori o note). */
    sedutaInCorso() {
      const sv = s(), adesso = sv.adesso();
      const x = sessioneInCorso(sv.archivio.stato, adesso);
      return x ? { id: x.id, inizio: x.inizio ?? x.ancora ?? adesso } : null;
    },
    prossimaSerie: prossima,
    /** Con l'avvicinamento la frase porta anche il nome: chi ascolta a fine esercizio deve sapere dove andare. */
    fraseProssima: () => {
      const p = prossima(), r = avvicinamento(p);
      return p && r ? p.nome + '. ' + annuncioRampa(r.k, r.n, r).frase : fraseProssima(p);
    },
    /** Anche il testo scritto (Focus Bar, avviso perso, notifica dell'app) porta il nome: sotto «Recupero · <esercizio
     *  appena finito>» una rampa senza nome si leggeva come sua. Il passo è in forma corta, quello che dice la voce
     *  («rampa 5 × 8», senza «passo 1/2» né «kg»): la riga della Focus Bar a 390 px tiene 340 px, e dopo il nome
     *  «Rampa · passo 1/2 · 5 kg × 8» non ci sta per nessun esercizio. Prima i numeri, poi il nome: se la riga è
     *  stretta i puntini tagliano la coda del nome, mai il carico. */
    testoProssima: () => {
      const p = prossima(), r = avvicinamento(p);
      if (!p) return null;
      return r ? 'rampa ' + fmtNum(r.kg) + ' × ' + String(r.rip) + ' · ' + p.nome : testoProssima(p);
    },
    segnaPlank,
    /** RT in corsa, o un blocco EMOM/AMRAP che sta andando (Scheda 3): per schermo, tour e banner d'aggiornamento è
     *  la stessa cosa, un esercizio a tempo che non va interrotto. */
    rtInCorsa() {
      const sv = s();
      const x = sessioneInCorso(sv.archivio.stato, sv.adesso());
      if (x && Object.values(x.rt ?? {}).some((d) => d.start != null)) return true;
      return sv.modo === 'proprietario' && bloccoSalvato(tenta('blocco', () => doc?.defaultView?.localStorage ?? null) ?? null, sv.adesso()) !== null;
    },
    /** Tab Allenamento, scorrimento alla card attiva (o pagina del focus), cassetto sulla prossima serie. */
    vaiAllaSerie() {
      const sv = s();
      if (sv.modo !== 'proprietario') return;
      sv.router.mostra('allenamento', { transizione: false });
      const p = prossima();
      if (!p) return;
      const g = corrente(sv).giorno;
      if (sv.ui.focus.aperto) {
        const k = g?.esercizi.findIndex((e) => e.id === p.exId) ?? -1;
        if (k >= 0 && k !== sv.ui.focus.idx) {
          sv.ui.focus.idx = k;
          disegnaFocus(sv);
        }
      } else if (doc) {
        const card = Array.from(doc.querySelectorAll<HTMLElement>('#workoutList article.ex')).find((el) => el.dataset['ex'] === p.exId);
        if (card?.classList.contains('chiuso')) {
          // chiusa a mano: si riapre, così il cassetto ha la sua riga sotto gli occhi
          sv.ui.chiusi.delete(p.exId);
          sv.ui.aperti.add(p.exId);
          sv.router.invalida('ui');
        }
        const win = doc.defaultView;
        const meta = card?.closest('.ssgroup') ?? card;
        if (meta && win) scorriSottoTestata(meta, win);   // sotto la testata sticky, anche quando si compatta
      }
      const ex = g?.esercizi.find((e) => e.id === p.exId);
      sv.cassetto.apri({ exId: p.exId, i: p.idx, campo: ex && (ex.corpo || ex.tipo === 'tempo') ? 'reps' : 'kg' });
    },
    focusAperto: () => s().ui.focus.aperto,
  };
}
