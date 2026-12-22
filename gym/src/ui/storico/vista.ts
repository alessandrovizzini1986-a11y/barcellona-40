/* Vista «Storico» (contratto §3.12, §4.3, §4.5, §4.6, §5.3–5.4; inventario §14; bp-3 §9.4–9.6; bp-4 §8.5, §10.4).
   Riepilogo e pagine (richiesta del 01/12, «non pagine e pagine»): #tbanner, poi #storicoHub con le card grandi del
   riepilogo (riepilogo.ts); un tocco apre la pagina di dettaglio in #storicoPag, con «‹ Storico» per tornare (anche il
   tasto indietro: history.pushState sullo stesso URL, il #k= del trainer non cambia). Le pagine contengono le sezioni
   di sempre: «seduta» #glance + briefing; «scheda» #settimanaBox; «muscoli» #gruppiBox (mappa #mappaMuscoli → landmark
   → barre); «progressi» #chartEx/#chartBox/#chartHint; «sedute» #histTop, #daSistemare, #sessList; «dati» #datiHost.
   - Lo scheletro si scrive una volta: #tbanner e #datiHost restano gli stessi nodi fra un disegno e l'altro; ogni
     disegno rifà gli altri contenitori dai modelli puri e poi passa i due host a `est`.
   - Sedute pigre (§4.6): solo i <summary>; il corpo (scheda compilata) al primo toggle aperto, ricordato in
     ui.sedutaEspansa, anche in vista trainer (dal 01/12 le tendine partono chiuse: prima erano tutte aperte, INV-190);
     in vista trainer niente «Elimina sessione», landmark, briefing, «Da sistemare» né card dei dati (§4.5).
   - disegna() SOLO legge (C-30) e calcola tutte le stringhe prima di assegnarle (§5.1); il grafico per esercizio arriva
     in un requestAnimationFrame successivo (bp-4 §6.2 regola 5). Il dettaglio della mappa (aria-live) resta lo stesso
     nodo fra un disegno e l'altro (bp-3 §9.6).
   - Le azioni che scrivono (elimina-seduta, chiudi-dimenticata, scarta-bozza) passano da s.esegui (C-03); mappa,
     landmark e grafico cambiano solo StatoUi (memoria) e ridisegnano la propria parte. */
import type { FinestraMappa, IdMuscolo, MotivoModifica, Servizi, Vista } from '../../types.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { tuttiEs } from '../../dominio/esercizi.ts';
import { chiuseConSerie } from '../../dominio/metriche.ts';
import { MAPPA_VERIFICATA, MUSCOLI, serieSettimanali } from '../../dominio/muscoli.ts';
import { chiudiDimenticata, ricalcolaSettimane, sessioneInCorso } from '../../persistenza/bonifica.ts';
import { disegnaGrafico } from '../componenti/grafici.ts';
import { $, $$, delega, esc } from '../dom.ts';
import { fmtData, virgole } from '../formato.ts';
import { testo } from '../testi.ts';
import { scorriSottoTestata } from '../scorri.ts';
import { sfidaOggi } from '../feste.ts';
import { T as TB, apriBriefing } from './briefing-foglio.ts';
import { colpoDOcchio } from './colpo-occhio.ts';
import { T as TS, daSistemareHtml, vociDaSistemare } from './da-sistemare.ts';
import { volumeGruppiHtml } from './gruppi.ts';
import { landmarkHtml } from './landmark.ts';
import { ORIGINE, VIEWBOX, muscoloVicino } from './mappa-geometria.ts';
import { SCHELETRO_MAPPA, partiMappa, type PartiMappa } from './mappa-muscoli.ts';
import { sommariStorico } from './modello.ts';
import { opzioniGrafico, puntiProgressione, sceltaGrafico, suggerimentoGrafico } from './progressione.ts';
import { schedaCompilata } from './scheda-compilata.ts';
import { corpoSeduta, listaSedute, riepilogoTop } from './sedute.ts';
import { EVENTO_RIEPILOGO, PAGINE, TITOLI, modelloRiepilogo, riepilogoHtml, type PaginaStorico } from './riepilogo.ts';
import {
  modelloScheda, modelloSettimana, schedaHtml, schedeConSedute, settimaneConSedute, settimanaHtml, type ChiaveSettimana,
} from './settimana.ts';

/** bp-3 §9.6: raggio del «tocco vicino», in pixel dello schermo. */
const RAGGIO_TOCCO_PX = 22;

const eMuscolo = (m: string | undefined): m is IdMuscolo => MUSCOLI.some((x) => x.id === m);

/** Una pagina di dettaglio (nascosta finché non la si apre). */
const pagina = (p: PaginaStorico, corpo: string): string => '<section class="spag" data-p="' + p + '" hidden>' + corpo + '</section>';

function scheletro(trainer: boolean): string {
  return '<div id="tbanner"></div><div id="storicoHub"></div>' +
    '<div id="storicoPag" hidden><div class="spag-testa fisso-sotto-testata"><button type="button" class="btn spag-indietro" data-a="pag-indietro">‹ Storico</button>' +
    '<h2 class="spag-tit" id="spagTitolo" tabindex="-1"></h2></div>' +
    pagina('seduta', '<div id="glance"></div>' +
      (trainer ? '' : '<div class="card briefing-card noshare"><button type="button" class="btn grow" data-a="briefing">' + esc(TB.bottone) +
        '</button><p class="muted">' + esc(TB.spiega) + '</p></div>')) +
    pagina('scheda', '<div id="settimanaBox"></div>') +
    pagina('muscoli', '<h2 class="sec">' + esc(testo('sezione.gruppi')) + '</h2>' +
      '<div id="gruppiBox"><div class="card mappa-card" id="mappaMuscoli">' + SCHELETRO_MAPPA + '</div><div id="landmarkBox"></div>' +
      '<div id="volumeBox"></div></div>') +
    pagina('progressi', '<h2 class="sec">' + esc(testo('sezione.progressione')) + '</h2>' +
      '<div class="card"><select id="chartEx" data-a="grafico" aria-label="Esercizio"></select><div class="chartwrap" id="chartBox"></div>' +
      '<p class="muted" id="chartHint" style="margin-top:8px"></p></div>') +
    pagina('sedute', '<div id="histTop"></div><h2 class="sec">' + esc(testo('sezione.sessioni')) + '</h2>' +
      '<div id="daSistemare"></div><div id="sessList"></div>') +
    pagina('dati', '<div id="datiHost"></div>') +
    '</div>';
}

export function creaVistaStorico(s: Servizi, host: HTMLElement, est: {
  sezioneDati(host: HTMLElement): void; bannerTrainer(host: HTMLElement): void }): Vista {
  const trainer = s.modo === 'trainer';
  const doc = host.ownerDocument, win = doc.defaultView;
  /** Il <details> dei landmark resta com'era fra un disegno e l'altro (chiuso all'inizio, bp-4 §8.5). */
  let landmarkAperto = false;
  let graficoInCoda = false;
  /** true quando l'esercizio del grafico l'ha scelto chi usa la pagina: da lì in poi non lo si cambia più. */
  let graficoScelto = false;
  /** La pagina di dettaglio aperta (null = riepilogo). Solo memoria; il tasto indietro la chiude (history.pushState). */
  let paginaAperta: PaginaStorico | null = null;
  /** La settimana scelta con le frecce (solo memoria); null = l'ultima con sedute. */
  let settimana: ChiaveSettimana | null = null;
  /** «Tutta la scheda» (le settimane affiancate, la vista chiesta da Stefano) o «Settimana»; la scheda scelta. */
  let modoSett: 'settimana' | 'scheda' = 'scheda';
  let schedaScelta: number | null = null;
  /** Il contenuto del dettaglio della mappa ultimo scritto, per nodo. */
  const dettagliScritti = new WeakMap<Element, string>();

  const metti = (sel: string, h: string): void => { const el = $(sel, host); if (el) el.innerHTML = virgole(h); };

  /** Le stringhe della mappa e dei landmark. bp-3 §9.3 regola 5: «oggi» per il proprietario, in vista trainer la data
   *  dell'ultima seduta pubblicata. bp-4 §8.3: le righe RP guardano le ultime 4 settimane, qualunque sia la finestra. */
  const htmlMappa = (): { parti: PartiMappa; landmark: string } => {
    const d = s.dominio, ctx = s.contesto(), f = s.ui.mappa.finestra;
    const rif = trainer ? chiuseConSerie(d).pop()?.data ?? ctx.oggi : ctx.oggi;
    const inCorso = trainer ? null : sessioneInCorso(s.archivio.stato, s.adesso());
    const ris = serieSettimanali(d, rif, f, inCorso);
    return {
      parti: partiMappa({ ris, selezionato: s.ui.mappa.muscolo, verificata: MAPPA_VERIFICATA, modo: s.modo }),
      landmark: trainer ? '' : landmarkHtml(ris, f === 'media4' ? ris : serieSettimanali(d, rif, 'media4', inCorso), ctx.scheda, landmarkAperto),
    };
  };
  /** bp-3 §9.6: il dettaglio si riscrive solo quando cambia, così il lettore di schermo annuncia la scelta del muscolo
   *  o della finestra e non ogni ridisegno della vista. */
  const mettiMappa = (h: { parti: PartiMappa; landmark: string }): void => {
    metti('#mappaMuscoli .mtop', h.parti.sopra);
    const dett = $('#mappaMuscoli .mdett', host);
    if (dett && dettagliScritti.get(dett) !== h.parti.dettaglio) {
      dett.innerHTML = h.parti.dettaglio;
      dettagliScritti.set(dett, h.parti.dettaglio);
    }
    metti('#mappaMuscoli .mbase', h.parti.sotto);
    metti('#landmarkBox', h.landmark);
  };
  const disegnaMappa = (): void => { mettiMappa(htmlMappa()); };
  const htmlSettimana = (): string => {
    return modoSett === 'scheda' ? schedaHtml(modelloScheda(s.dominio, s.contesto(), schedaScelta))
      : settimanaHtml(modelloSettimana(s.dominio, s.contesto(), settimana));
  };

  const disegnaGraficoScelto = (): void => {
    const p = s.ui.graficoEx ? puntiProgressione(s.dominio, s.ui.graficoEx) : { punti: [], corpo: false };
    const grafico = disegnaGrafico(p.punti, { unita: p.corpo ? 'rip' : 'kg' }), suggerimento = suggerimentoGrafico(p);
    metti('#chartBox', grafico);
    const hint = $('#chartHint', host);
    if (hint) hint.textContent = suggerimento;
  };
  /** bp-4 §6.2 regola 5: dopo il disegno della vista, il grafico in un requestAnimationFrame successivo (ripiego
   *  setTimeout 16 ms); più disegni di fila ne chiedono uno solo. */
  const graficoDopo = (): void => {
    if (graficoInCoda) return;
    graficoInCoda = true;
    const vai = (): void => {
      graficoInCoda = false;
      disegnaGraficoScelto();
    };
    if (win && typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(vai);
    else if (win) win.setTimeout(vai, 16);
    else vai();
  };

  /** Il corpo di una seduta (scheda compilata + «Elimina sessione»): una volta sola per <details>. */
  const disegnaCorpo = (el: HTMLElement): void => {
    el.dataset['disegnata'] = '1';
    delete el.dataset['attesa'];
    const id = el.dataset['id'];
    const x = s.dominio.sessioni().find((y) => y.id === id && y.chiusa);
    if (x) el.insertAdjacentHTML('beforeend', corpoSeduta(schedaCompilata(s, x), x.id, trainer));
  };

  /** Mostra il riepilogo (p null) o una pagina di dettaglio; la pagina nuova parte dall'alto col fuoco sul titolo. */
  const applicaPagina = (p: PaginaStorico | null): void => {
    paginaAperta = p;
    const hub = $('#storicoHub', host), pag = $('#storicoPag', host);
    if (hub) hub.hidden = p !== null;
    if (pag) pag.hidden = p === null;
    for (const sez of $$('.spag', host)) sez.hidden = sez.dataset['p'] !== p;
    const tit = $('#spagTitolo', host);
    if (tit) tit.textContent = p ? TITOLI[p] : '';
    if (p === 'progressi') graficoDopo();
    if (p === 'scheda') allaSettimana();                 // da nascosta la tabella non ha misure
  };
  /** Quante pagine dello Storico sono nella cronologia sopra il riepilogo (0 = riepilogo). */
  let profondita = 0;
  /** L'ultima pagina chiusa: al ritorno sul riepilogo il fuoco va sulla sua card. */
  let ultimaChiusa: PaginaStorico | null = null;
  /** Apre una pagina: ogni passaggio è un passo della cronologia, così il tasto indietro torna alla pagina di prima
   *  (dalla tessera della seduta all'elenco e indietro alla seduta); «‹ Storico» salta tutti i passi. */
  const vaiPagina = (p: PaginaStorico): void => {
    if (paginaAperta === p) return;
    profondita++;
    tenta('storico.pagina', () => { win?.history.pushState({ ihStorico: p, liv: profondita }, ''); });
    applicaPagina(p);
    win?.scrollTo({ top: 0, behavior: 'auto' });
    $<HTMLElement>('#spagTitolo', host)?.focus({ preventScroll: true });
  };
  const tornaAlRiepilogo = (): void => {
    if (profondita > 0 && win) win.history.go(-profondita);     // popstate fa il resto
    else applicaPagina(null);
  };
  win?.addEventListener('popstate', (e: PopStateEvent) => {
    const st: unknown = e.state;
    const o = st && typeof st === 'object' && 'ihStorico' in st ? st as { ihStorico: unknown; liv?: unknown } : null;
    const nuova = o && PAGINE.includes(o.ihStorico as PaginaStorico) ? o.ihStorico as PaginaStorico : null;
    profondita = nuova && typeof o?.liv === 'number' ? o.liv : 0;
    if (nuova === paginaAperta) return;
    if (paginaAperta) ultimaChiusa = paginaAperta;
    applicaPagina(nuova);
    win?.scrollTo({ top: 0, behavior: 'auto' });
    if (nuova === null) {
      ($<HTMLElement>('#storicoHub [data-a="pag"][data-p="' + (ultimaChiusa ?? '') + '"]', host) ??
        $<HTMLElement>('#storicoHub [data-a="pag"]', host))?.focus({ preventScroll: true });
    } else $<HTMLElement>('#spagTitolo', host)?.focus({ preventScroll: true });
  });
  // la tab «Storico» toccata mentre lo Storico è già aperto torna al riepilogo (secondo tocco = radice); la cattura
  // arriva prima del router, quando la vista è ancora quella di prima del tocco
  doc.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('nav.tabs button[data-v="history"]')) return;
    if (host.classList.contains('on') && paginaAperta !== null) tornaAlRiepilogo();
  }, true);
  // il tour (e chi altro ne ha bisogno) chiede il riepilogo: i suoi passi indicano le card
  doc.addEventListener(EVENTO_RIEPILOGO, () => { if (paginaAperta !== null) tornaAlRiepilogo(); });

  /** Colpo d'occhio cliccabile (richiesta di Stefano del 01/12): l'anello porta alla seduta nell'elenco, una tessera alle
   *  serie di quell'esercizio. Il markup resta quello della 1.0 (gli oro lo confrontano): ruolo, fuoco e azione si
   *  aggiungono qui, dopo il disegno. */
  const collegaGlance = (id: string | null): void => {
    if (!id) return;
    const rendi = (el: Element | null, azione: string, nome?: string): void => {
      if (!(el instanceof HTMLElement)) return;
      el.dataset['a'] = azione;
      el.dataset['id'] = id;
      if (nome !== undefined) el.dataset['nome'] = nome;
      el.setAttribute('role', 'button');
      el.tabIndex = 0;                                    // il nome accessibile è il testo visibile (WCAG 2.5.3)
    };
    rendi($('#glance .ghero', host), 'vai-seduta');
    for (const gt of $$('#glance .gt', host)) {
      const nome = gt.querySelector('b')?.textContent ?? '';
      rendi(gt, 'vai-esercizio', nome);
      // segno che la tessera si tocca (dopo il disegno: il markup del colpo d'occhio resta quello della 1.0)
      if (!gt.querySelector('.gvai')) gt.insertAdjacentHTML('beforeend', '<span class="gvai" aria-hidden="true">Serie ›</span>');
    }
    const hero = $('#glance .ghero .grow', host);
    if (hero && !hero.querySelector('.gvai')) hero.insertAdjacentHTML('beforeend', '<span class="gvai" aria-hidden="true">Serie della seduta ›</span>');
  };

  /** Apre la seduta nell'elenco (disegnando il corpo se manca) e porta lo schermo alla seduta o all'esercizio. */
  const vaiAllaSeduta = (id: string, nome: string | null): void => {
    const det = $$<HTMLDetailsElement>('#sessList details.sess', host).find((x) => x.dataset['id'] === id);
    if (!det) return;
    vaiPagina('sedute');
    if (!det.dataset['disegnata']) disegnaCorpo(det);
    det.open = true;
    const sc = nome ? $$('.sc', det).find((x) => x.querySelector('.sch b')?.textContent === nome) ?? null : null;
    const meta: HTMLElement = sc ?? det;
    if (meta.tabIndex < 0) meta.tabIndex = -1;
    if (win) scorriSottoTestata(meta, win);             // sotto la testata sticky, anche quando si compatta
    meta.focus({ preventScroll: true });
  };

  /** «Tutta la scheda» è più larga dello schermo: la si porta sull'ultima settimana con sedute (la colonna dell'esercizio
   *  resta ferma a sinistra), così si vede subito la settimana di adesso e si scorre indietro. */
  const allaSettimana = (): void => {
    const box = $('#settimanaBox .swscroll', host), th = $<HTMLElement>('#settimanaBox th.swora', host);
    const fisso = $<HTMLElement>('#settimanaBox thead .swfix', host);
    if (!box || !th || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = Math.max(0, th.offsetLeft - (fisso?.offsetWidth ?? 0) - 8);
  };

  const vista: Vista = {
    id: 'storico',
    host,
    genDisegnata: -1,
    disegna() {
      const d = s.dominio, ctx = s.contesto(), adesso = s.adesso();
      const es = tuttiEs(d, ctx);
      s.ui.graficoEx = sceltaGrafico(es, s.ui.graficoEx);
      if (!graficoScelto && s.ui.graficoEx && puntiProgressione(d, s.ui.graficoEx).punti.length < 2) {
        s.ui.graficoEx = es.find((x) => puntiProgressione(d, x.id).punti.length >= 2)?.id ?? s.ui.graficoEx;
      }
      // §5.1: prima tutte le stringhe, poi le assegnazioni, così un errore non lascia la vista aggiornata a metà
      const glance = colpoDOcchio(d, ctx);
      const top = riepilogoTop(d, adesso);
      const sett = htmlSettimana();
      const mappa = htmlMappa();
      const volume = volumeGruppiHtml(d, ctx, adesso);
      const opzioni = opzioniGrafico(es);
      const voci = trainer ? [] : vociDaSistemare(s.archivio.stato, adesso, ctx);
      const sistemare = trainer ? '' : daSistemareHtml(voci);
      // la Sfida delle feste in cima al riepilogo, così la vede anche Stefano (dal 1/12 al 6/1)
      const hub = sfidaOggi(d, adesso) + riepilogoHtml(modelloRiepilogo(d, ctx, {
        trainer, adesso, daSistemare: voci.length,
        ultimoBackup: trainer ? null : tenta('storico.backup', () => s.archivio.meta.ultimoExportIl) ?? null }), trainer);
      // dal 01/12 anche in vista trainer le tendine partono chiuse (prima tutte aperte, INV-190)
      const lista = listaSedute(sommariStorico(s), {
        trainer: false, espanse: s.ui.sedutaEspansa,
        corpo: (id) => {
          const x = d.sessioni().find((y) => y.id === id && y.chiusa);
          return x ? corpoSeduta(schedaCompilata(s, x), id, trainer) : '';
        },
      });
      if (!$('#sessList', host)) {
        host.innerHTML = scheletro(trainer);
        applicaPagina(paginaAperta);
      }
      metti('#storicoHub', hub);
      metti('#glance', glance);
      collegaGlance(chiuseConSerie(d).pop()?.id ?? null);
      metti('#histTop', top);
      metti('#settimanaBox', sett);
      allaSettimana();
      mettiMappa(mappa);
      metti('#volumeBox', volume);
      const sel = $<HTMLSelectElement>('#chartEx', host);
      if (sel) {
        sel.innerHTML = opzioni;
        sel.value = s.ui.graficoEx ?? '';
      }
      metti('#daSistemare', sistemare);
      metti('#sessList', lista);
      const banner = $('#tbanner', host), dati = $('#datiHost', host);
      if (banner) est.bannerTrainer(banner);
      if (dati) est.sezioneDati(dati);
      graficoDopo();
    },
  };

  /** Mappa: il muscolo toccato (regione, riga dell'elenco o «tocco vicino» sulla figura, bp-3 §9.6). */
  const muscoloToccato = (el: HTMLElement, e: Event): IdMuscolo | null => {
    const diretto = el.dataset['m'] ?? (e.target instanceof Element ? e.target.closest<SVGElement>('[data-m]')?.dataset['m'] : undefined);
    if (diretto !== undefined) return eMuscolo(diretto) ? diretto : null;
    const svg = el.closest('svg');
    if (!svg || !(e instanceof MouseEvent)) return null;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const kx = VIEWBOX.w / r.width, ky = VIEWBOX.h / r.height;
    const x = (e.clientX - r.left) * kx, y = (e.clientY - r.top) * ky;
    const lato = x >= ORIGINE.dietro[0] ? 'dietro' : 'davanti';
    return muscoloVicino(lato, x - ORIGINE[lato][0], y - ORIGINE[lato][1], RAGGIO_TOCCO_PX * kx);
  };

  const scrivi = (nome: MotivoModifica, toast: string, fn: Parameters<Servizi['archivio']['modifica']>[1], stile?: 'good'): void => {
    s.esegui(nome, () => {
      const p = s.archivio.modifica(nome, fn);
      if (stile) s.toast(toast, stile);
      else s.toast(toast);
      return p;
    });
  };

  delega(host, 'click', (azione, el, e) => {
    const id = el.dataset['id'] ?? '';
    switch (azione) {
      case 'elimina-seduta':
        // INV-167 (r.3130–3134): conferma, poi via dallo storico; toast senza stile né vibrazione
        if (trainer || !s.conferma(testo('storico.confermaElimina'))) return;
        s.ui.sedutaEspansa.delete(id);
        scrivi('elimina-seduta', testo('storico.eliminata'), (st) => {
          st.sessioni = st.sessioni.filter((x) => x.id !== id);
          ricalcolaSettimane(st.sessioni, s.cat);            // tolta l'unica seduta di una settimana, le dopo scalano
        });
        return;
      case 'chiudi-dimenticata':
        if (trainer) return;
        scrivi('chiudi-dimenticata', TS.chiusa, (st) => {
          const x = st.sessioni.find((y) => y.id === id);
          if (x && !x.chiusa) chiudiDimenticata(x, s.adesso());
        }, 'good');
        return;
      case 'scarta-bozza': {
        if (trainer) return;
        const voce = vociDaSistemare(s.archivio.stato, s.adesso(), s.contesto()).find((v) => v.id === id);
        if (!voce || !s.conferma(TS.confermaScarta.replace('{data}', fmtData(voce.data)))) return;
        // bp-1 §6.2: una dimenticata scartata ha lo snapshot pre-annulla, una bozza pre-scarta-bozza
        scrivi(voce.classe === 'dimenticata' ? 'annulla-seduta' : 'scarta-bozza', TS.scartata,
          (st) => { st.sessioni = st.sessioni.filter((x) => x.id !== id || x.chiusa); });
        return;
      }
      case 'mappa-finestra': {
        const v = el.dataset['v'];
        if (v !== '7g' && v !== 'media4') return;
        s.ui.mappa.finestra = v satisfies FinestraMappa;
        disegnaMappa();
        $<HTMLElement>('#mappaMuscoli [data-a="mappa-finestra"][data-v="' + v + '"]', host)?.focus();
        return;
      }
      case 'mappa-muscolo': {
        const m = muscoloToccato(el, e);
        if (!m) return;
        const riga = el.classList.contains('mriga');
        s.ui.mappa.muscolo = s.ui.mappa.muscolo === m ? null : m;
        disegnaMappa();
        if (riga) $<HTMLElement>('#mappaMuscoli .mriga[data-m="' + m + '"]', host)?.focus();
        return;
      }
      case 'sett-modo': {
        const v = el.dataset['v'];
        if (v !== 'settimana' && v !== 'scheda') return;
        modoSett = v;
        metti('#settimanaBox', htmlSettimana());
        allaSettimana();
        $<HTMLElement>('#settimanaBox [data-a="sett-modo"][data-v="' + v + '"]', host)?.focus();
        return;
      }
      case 'sett-prec':
      case 'sett-succ': {
        const passo = azione === 'sett-prec' ? -1 : 1;
        if (modoSett === 'scheda') {
          const m = modelloScheda(s.dominio, s.contesto(), schedaScelta);
          const nuova = m ? schedeConSedute(s.dominio)[m.indice + passo] : undefined;
          if (nuova === undefined) return;
          schedaScelta = nuova;
        } else {
          const m = modelloSettimana(s.dominio, s.contesto(), settimana);
          const nuova = m ? settimaneConSedute(s.dominio)[m.indice + passo] : undefined;
          if (!nuova) return;
          settimana = nuova;
        }
        metti('#settimanaBox', htmlSettimana());
        allaSettimana();
        // il fuoco resta sulla freccia premuta; se è finita in fondo (disabilitata) passa all'altra
        const f = $<HTMLButtonElement>('#settimanaBox [data-a="' + azione + '"]', host);
        (f && !f.disabled ? f : $<HTMLButtonElement>('#settimanaBox [data-a="' + (azione === 'sett-prec' ? 'sett-succ' : 'sett-prec') + '"]', host))?.focus();
        return;
      }
      case 'pag': {
        const p = el.dataset['p'];
        if (PAGINE.includes(p as PaginaStorico)) vaiPagina(p as PaginaStorico);
        return;
      }
      case 'pag-indietro':
        tornaAlRiepilogo();
        return;
      case 'vai-seduta':
      case 'vai-esercizio':
        vaiAllaSeduta(id, azione === 'vai-esercizio' ? el.dataset['nome'] ?? null : null);
        return;
      case 'briefing':
        if (!trainer) apriBriefing(s, doc.getElementById('sheetHost') ?? doc.body);
        return;
    }
  });

  // anello e tessere del colpo d'occhio hanno role=button: Invio e spazio come il clic
  host.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || (e.key !== 'Enter' && e.key !== ' ') || !t.matches('#glance [role="button"][data-a]')) return;
    e.preventDefault();
    t.click();
  });

  delega(host, 'toggle', (azione, el) => {
    if (!(el instanceof HTMLDetailsElement)) return;
    if (azione === 'landmark') { landmarkAperto = el.open; return; }
    if (azione !== 'seduta') return;
    const id = el.dataset['id'] ?? '';
    if (el.open) s.ui.sedutaEspansa.add(id);
    else s.ui.sedutaEspansa.delete(id);
    if (el.open && !el.dataset['disegnata']) disegnaCorpo(el);
  });

  delega(host, 'change', (azione, el) => {
    if (azione !== 'grafico' || !(el instanceof HTMLSelectElement)) return;
    s.ui.graficoEx = el.value;                            // r.3135: onchange = disegnaGrafico
    graficoScelto = true;
    disegnaGraficoScelto();
  });

  return vista;
}
