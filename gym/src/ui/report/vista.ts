/* Vista «Report» (contratto §3.13, §4.6, §5.3–5.4; INV-174…186): #printhead (#printScheda, #printPeriod), #repPeriod,
   #btnPrint, #reportBody.
   - Lo scheletro si scrive una volta; ogni disegno rifà il selettore, le righe della testata di stampa e il corpo.
   - I blocchi per esercizio (la parte più pesante del corpo) e i loro grafici arrivano in un frame successivo (§4.6): al
     loro posto c'è un <template> segnaposto; prima di stampare si completano subito.
   - beforeprint → router.assicuraDisegnata('report') e poi un ridisegno: una stampa dal menu del browser non trova il
     report vuoto né con l'ora di un disegno vecchio.
   - La scheda compilata del report di una giornata arriva per iniezione da P12 (P10, §3.0: niente import fra viste).
   Il report non scrive nulla: periodo scelto in StatoUi (memoria), stampa con window.print (o con `stampa`, iniettata
   da P12, dove window.print non c'è: l'app Android). */
import type { Servizi, Sessione, Vista } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { disegnaGrafico } from '../componenti/grafici.ts';
import { virgole } from '../formato.ts';
import { $, $$, delega } from '../dom.ts';
import {
  type GraficoEs, type ModelloReport, modelloReport, modelloReportGiorno, opzioniPeriodo, selettoreHtml, valoreScelto,
} from './modello.ts';

const PREFISSO_GRAFICO = 'rep-ch-';
const SEGNAPOSTO = 'repEsercizi';

const SCHELETRO = '<div id="printhead"><h1>Report allenamenti · Alessandro Vizzini</h1>' +
  '<div class="muted" id="printScheda"></div><div class="muted" id="printPeriod"></div></div>' +
  '<div class="card noprint"><div class="row">' +
  '<select id="repPeriod" class="grow" data-a="periodo" aria-label="Periodo o singola giornata"></select>' +
  '<button class="btn pri" id="btnPrint" data-a="stampa">🖨️ Salva PDF</button></div>' +
  '<p class="muted noshare" style="margin-top:9px">Su Android: «Salva PDF» → destinazione «Salva come PDF», poi condividilo su WhatsApp col trainer.</p>' +
  '</div><div id="reportBody"></div>';

export function creaVistaReport(s: Servizi, host: HTMLElement,
  est: { schedaCompilata(sessione: Sessione): string; /** true se ha stampato lei */ stampa?: () => boolean }): Vista {
  const win = host.ownerDocument.defaultView;
  /** Grafici del disegno corrente non ancora nel DOM. */
  let inAttesa: readonly GraficoEs[] = [];
  /** Blocchi per esercizio del disegno corrente non ancora nel DOM (al posto del <template> segnaposto). */
  let blocchiInAttesa: string | null = null;

  const completaGrafici = (): void => {
    if (blocchiInAttesa !== null) {
      const segno = $('#' + SEGNAPOSTO, host);
      if (segno) segno.replaceWith(host.ownerDocument.createRange().createContextualFragment(virgole(blocchiInAttesa)));
      blocchiInAttesa = null;
    }
    if (!inAttesa.length) return;
    const perId = new Map(inAttesa.map((g) => [g.id, g]));
    inAttesa = [];
    for (const el of $$('[id^="' + PREFISSO_GRAFICO + '"]', host)) {
      const g = perId.get(el.id.slice(PREFISSO_GRAFICO.length));
      if (g) el.innerHTML = virgole(disegnaGrafico(g.punti, { unita: g.unita }));
    }
  };

  const vista: Vista = {
    id: 'report',
    host,
    genDisegnata: -1,
    disegna() {
      const ctx = s.contesto(), adesso = s.adesso();
      const gruppi = opzioniPeriodo(s.dominio);
      const scelto = valoreScelto(gruppi, s.ui.periodoReport);
      s.ui.periodoReport = scelto;
      const m: ModelloReport = scelto.startsWith('d:')
        ? modelloReportGiorno(s.dominio, ctx, scelto.slice(2), adesso, (x) => est.schedaCompilata(x))
        : modelloReport(s.dominio, ctx, Number(scelto), adesso, s.archivio.stato.resoconti);
      if (!$('#reportBody', host)) host.innerHTML = SCHELETRO;
      const sel = $<HTMLSelectElement>('#repPeriod', host), corpo = $('#reportBody', host);
      const riga1 = $('#printScheda', host), riga2 = $('#printPeriod', host);
      if (sel) {
        sel.innerHTML = selettoreHtml(gruppi);
        sel.value = scelto;
      }
      if (riga1) riga1.textContent = m.printScheda;
      if (riga2) riga2.textContent = m.printPeriod;
      const diff = m.differito ?? null;
      if (corpo) corpo.innerHTML = virgole(diff ? diff.prima + '<template id="' + SEGNAPOSTO + '"></template>' + diff.dopo : m.corpo);
      blocchiInAttesa = diff ? diff.esercizi : null;
      inAttesa = m.grafici;
      if (!inAttesa.length && blocchiInAttesa === null) return;
      if (win) win.requestAnimationFrame(completaGrafici);
      else completaGrafici();
    },
  };

  delega(host, 'change', (azione, el) => {
    if (azione !== 'periodo' || !(el instanceof HTMLSelectElement)) return;
    s.ui.periodoReport = el.value;                       // r.3359: onchange = renderReport
    vista.disegna();
  });

  delega(host, 'click', (azione) => {
    if (azione !== 'stampa') return;
    // INV-185 (r.3360): ridisegna (ora di «generato il») e dopo 80 ms window.print()
    vista.disegna();
    completaGrafici();
    if (win) win.setTimeout(() => { if (!est.stampa?.()) win.print(); }, COSTANTI.report.stampaDopoMs);
  });

  win?.addEventListener('beforeprint', () => {
    s.router.assicuraDisegnata('report');
    // come «Salva PDF» (INV-185): anche un report già disegnato si rifà, così «generato il …» e la finestra del
    // periodo sono quelle della stampa e non dell'ultimo disegno
    vista.disegna();
    completaGrafici();
  });

  return vista;
}
