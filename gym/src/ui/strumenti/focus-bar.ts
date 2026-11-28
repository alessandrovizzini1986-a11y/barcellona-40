/* Focus Bar (contratto §3.11, §5.3; bp-3 §8, bp-2 §9): host #focus-bar, implementa VistaTimer per gli effetti del
   motore (P05). Disegno incrementale: i nodi si rifanno solo quando cambia la forma (tipo, cavallo, bottoni, ☀,
   prossima); a ogni secondo cambiano solo testi, anello, barra e lampo, così un tocco su −15/+15/✕ non cade su un nodo
   appena sostituito.
   - prossima = s.motore.stato()?.annuncio?.testo ?? s.allenamento.testoProssima() (C-14, C-18);
   - «seduta» solo se s.allenamento.sedutaInCorso() != null (C-16);
   - nascosta col cassetto aperto: il cassetto lo annuncia con l'evento 'ih-cassetto' sul documento;
   - annunci in #annunci una volta per timer (avvio, dieci, scaduto), mai a ogni passaggio di stato (bp-3 §8.5). */
import type { InfoTimerVisibile, Servizi, Sessione, StatoSchermo, StatoTimer, VistaTimer } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { giornoCorrente } from '../../dominio/esercizi.ts';
import { secondiRT } from '../../dominio/rt.ts';
import { delega } from '../dom.ts';
import { testo } from '../testi.ts';
import {
  formaFocusBar, partiFocusBar, renderFocusBar, scalaBarra, statoFocusBar, testoDurata, type StatoFocusBar,
} from './focus-bar-stato.ts';

/** Evento sul documento quando il cassetto si apre o si chiude (tastierino.ts). */
export const EVENTO_CASSETTO = 'ih-cassetto';

const FINITO = 'Recupero finito.';
/** bp-3 §8.5, come la voce del motore (FRASI.dieci): il catalogo di ui/testi.ts non ha la chiave */
const DIECI = 'Dieci secondi';

/** Identità del timer per gli annunci: id e inizio. ±15 non la cambiano (l'inizio resta), un timer nuovo sì, e così il
 *  +15 a timer scaduto, che fa ripartire un conto da 15 s (nucleo del timer, P05). */
function chiaveTimer(t: StatoTimer | null): string {
  return t ? (t.id ?? '') + '|' + String(t.inizio ?? t.fine - t.tot * 1000) : '';
}

function rtInCorsa(sessione: Sessione, esercizi: readonly { id: string; nome: string; tipo: string }[], adesso: number):
  { label: string; secondi: number } | null {
  for (const e of esercizi) {
    const dato = sessione.rt?.[e.id];
    if (e.tipo === 'rt' && dato?.start) return { label: e.nome, secondi: secondiRT(dato, adesso) };
  }
  return null;
}

export function creaFocusBar(host: HTMLElement, s: () => Servizi): VistaTimer & { aggiorna(): void; distruggi(): void } {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  let info: InfoTimerVisibile | null = null;
  let forma = '';
  /** ciò che si è già annunciato del timer `chiave` */
  let annunciato: { chiave: string; dieci: boolean; fine: boolean } | null = null;
  let cronometro: number | null = null;
  /** ☀ e «tocca lo schermo» seguono il lock: ci si iscrive al primo disegno, non alla creazione (binding tardivo, D-04) */
  let togliSchermo: (() => void) | null = null;
  /** «Tocca lo schermo…» finché un tocco può servire (bp-2 §7.4). Una richiesta partita DENTRO un gesto (il ✓, o il click
   *  che wakelock.ts riprova a 'serve-tocco': navigator.userActivation.isActive, Safari 16.4 e Chrome 72) e rifiutata vuol
   *  dire che il sistema dice di no comunque (risparmio energetico, batteria bassa): la riga 2 torna a «Prossima», come a lock
   *  libero. Un rifiuto FUORI dal gesto (gestore.aggiorna() al rientro, a fine recupero) non dice niente e lascia l'invito
   *  com'era; senza userActivation l'invito resta. Un lock riuscito o rilasciato riparte da capo. */
  let richiestaNelGesto = false;
  let toccoInutile = false;
  const seguiSchermo = (st: StatoSchermo): void => {
    if (st === 'serve-tocco') {
      if (richiestaNelGesto) toccoInutile = true;
    } else if (st !== 'richiesta') toccoInutile = false;
    richiestaNelGesto = st === 'richiesta' && (win?.navigator as Partial<Navigator> | undefined)?.userActivation?.isActive === true;
  };

  function stato(sv: Servizi): StatoFocusBar {
    if (sv.modo === 'trainer') return { tipo: 'nascosta' };
    const adesso = sv.adesso();
    const inCorso = sv.allenamento.sedutaInCorso();
    const sessione = inCorso ? sv.archivio.stato.sessioni.find((x) => x.id === inCorso.id) ?? null : null;
    const giorno = sessione ? giornoCorrente(sv.contesto(), sessione.giorno) : null;
    return statoFocusBar({
      modo: sv.modo, sessione, giorno, timer: info,
      rt: sessione && giorno ? rtInCorsa(sessione, giorno.esercizi, adesso) : null,
      adesso,
      prossima: sv.motore.stato()?.annuncio?.testo ?? sv.allenamento.testoProssima(),
      cassettoAperto: sv.cassetto.aperto() !== null,
    });
  }

  /** #annunci (aria-live polite), mai a ogni secondo (bp-3 §8.5): all'avvio «Recupero, 2 minuti», a dieci «Dieci
   *  secondi», a scaduto «Recupero finito. Prossima: …», ognuno una volta per timer. Chiudere il cassetto (nascosta →
   *  recupero) o ricaricare la pagina non riannuncia la durata intera: un timer visto per la prima volta dice il tempo
   *  che resta. «Dieci» segue il segnale del motore (`dieci` nello stato, r.2842: solo per timer da almeno 30 s; dopo
   *  ±15 il motore lo può ridare, e allora si riannuncia) e tace
   *  se il segnale è arrivato col cassetto aperto e lo si chiude fuori dalla finestra (a 3 s sarebbe falso). */
  function annuncia(sv: Servizi, st: StatoFocusBar): void {
    if (st.tipo !== 'recupero' && st.tipo !== 'scaduto') return;
    const zona = doc.getElementById('annunci');
    if (!zona) return;
    const t = sv.motore.stato();
    const chiave = chiaveTimer(t);
    if (annunciato?.chiave !== chiave) {
      annunciato = { chiave, dieci: t?.dieci === 1, fine: false };
      if (st.tipo === 'recupero') {
        zona.textContent = testo('fb.annuncioAvvio', { durata: testoDurata(st.info.restanteMs) });
        return;
      }
    }
    if (st.tipo === 'recupero') {
      // ±15 toglie `dieci` (nucleo, senzaSegnali) e lascia l'inizio: quando il motore lo rimette, la voce lo ridice e
      // l'annuncio pure
      if (t?.dieci !== 1) {
        annunciato.dieci = false;
        return;
      }
      if (annunciato.dieci) return;
      annunciato.dieci = true;
      if (st.info.restanteMs > COSTANTI.timer.avvisoDieci.daMs) zona.textContent = DIECI;
    } else if (!annunciato.fine) {
      annunciato.fine = true;
      zona.textContent = st.prossima === null ? FINITO : testo('fb.annuncioFine', { testoProssima: st.prossima });
    }
  }

  function aggiornaParti(st: Exclude<StatoFocusBar, { tipo: 'nascosta' }>, schermo: StatoSchermo): void {
    const p = partiFocusBar(st, schermo);
    const fb = host.querySelector<HTMLElement>('.fb');
    if (!fb) return;
    if (fb.className !== p.classe) fb.className = p.classe;
    const tempo = host.querySelector<HTMLElement>('.fb-tempo');
    if (tempo && tempo.innerHTML !== p.tempo) tempo.innerHTML = p.tempo;
    const titolo = host.querySelector<HTMLElement>('[data-testid="fb-titolo"]');
    if (titolo && titolo.textContent !== p.titolo) titolo.textContent = p.titolo;
    const sotto = host.querySelector<HTMLElement>('.fb-sotto');
    if (sotto && sotto.textContent !== p.sotto) sotto.textContent = p.sotto;
    const prossima = host.querySelector<HTMLElement>('[data-testid="fb-prossima"]');
    if (prossima && p.prossima !== null && prossima.textContent !== p.prossima) prossima.textContent = p.prossima;
    host.querySelector('.fg')?.setAttribute('stroke-dashoffset', p.offset);
    // barra (SPEC Forge §4.7): prima la durata, poi il valore, così la transizione nuova parte con la durata giusta;
    // stesso valore → nessuna transizione nuova (un ridisegno fuori dal tick non la riavvia)
    const barra = host.querySelector<HTMLElement>('.fb-barra i');
    if (barra) {
      barra.style.transitionDuration = String(p.barraMs) + 'ms';
      barra.style.transform = scalaBarra(p.barra);
    }
  }

  function fermaCronometro(): void {
    if (cronometro !== null) win?.clearInterval(cronometro);
    cronometro = null;
  }

  function disegna(): void {
    const sv = s();
    const st = stato(sv);
    annuncia(sv, st);
    if (st.tipo === 'nascosta') {
      host.hidden = true;
      if (forma !== 'nascosta') host.innerHTML = '';
      forma = 'nascosta';
      fermaCronometro();
      return;
    }
    if (!togliSchermo) {
      seguiSchermo(sv.schermo.stato());          // una richiesta già in volo nel gesto che apre la barra conta
      togliSchermo = sv.schermo.suCambio((x) => { seguiSchermo(x); disegna(); });
    }
    const reale = sv.schermo.stato();
    const schermo: StatoSchermo = reale === 'serve-tocco' && toccoInutile ? 'libero' : reale;
    const f = formaFocusBar(st, schermo);
    host.hidden = false;
    if (f !== forma) {
      host.innerHTML = renderFocusBar(st, schermo);
      forma = f;
    } else aggiornaParti(st, schermo);
    // il cronometro RT non ha tick del motore: uno al secondo, solo a pagina visibile (r.3551–3554)
    if (st.tipo === 'rt' && cronometro === null && win) {
      cronometro = win.setInterval(() => { if (doc.visibilityState !== 'hidden') disegna(); }, 1000);
    } else if (st.tipo !== 'rt') fermaCronometro();
  }

  /** Gesti sul timer: aptica 'tap' come r.2852–2854, poi lo schermo nel gesto (bp-2 §7.3). */
  function gestoTimer(nome: string, azione: (sv: Servizi) => void): void {
    const sv = s();
    sv.esegui(nome, () => {
      sv.aptica.vibra('tap', 'tocco');
      azione(sv);
      sv.schermo.tocco();
      sv.schermo.aggiorna();
    });
  }

  const togliClick = delega(host, 'click', (azione, el) => {
    if (el instanceof HTMLButtonElement && el.disabled) return;
    if (azione === 'fb-vai') s().allenamento.vaiAllaSerie();
    else if (azione === 'fb-meno15') gestoTimer('fb.meno15', (sv) => { sv.motore.aggiungi(-15); });
    else if (azione === 'fb-piu15') gestoTimer('fb.piu15', (sv) => { sv.motore.aggiungi(15); });
    else if (azione === 'fb-stop') gestoTimer('fb.stop', (sv) => { sv.motore.ferma(); });
  });
  const suCassetto = (): void => { disegna(); };
  doc.addEventListener(EVENTO_CASSETTO, suCassetto);

  host.setAttribute('aria-label', 'Recupero e prossima serie');
  host.hidden = true;

  return {
    timer(i: InfoTimerVisibile | null): void {
      info = i;
      disegna();
    },
    aggiorna: disegna,
    distruggi(): void {
      togliClick();
      togliSchermo?.();
      togliSchermo = null;
      doc.removeEventListener(EVENTO_CASSETTO, suCassetto);
      fermaCronometro();
      host.innerHTML = '';
      host.hidden = true;
    },
  };
}
