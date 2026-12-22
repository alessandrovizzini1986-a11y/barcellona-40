/* Vista «Scheda» (contratto §3.13, §4.6, §5.3–5.4; INV-146…151): #planHead con .wkbar, #planList con l'archivio
   pigro, resoconto (#resocontoInfo, #resoconto).
   - Lo scheletro (titolo e textarea del resoconto) si scrive una volta sola: i ridisegni rifanno #planHead e #planList,
     così il resoconto non perde il fuoco e non viene sovrascritto mentre lo si scrive (INV-151, r.2018).
   - Le schede archiviate si disegnano al primo toggle (§4.6).
   - disegna() non scrive mai (C-30); la digitazione del resoconto passa da s.esegui → modifica('resoconto') (C-03). */
import type { MotivoRidisegno, Servizi, Stato, Vista } from '../../types.ts';
import { apriComeSiFa } from '../componenti/come-si-fa.ts';
import { $, delega, esc } from '../dom.ts';
import { virgole } from '../formato.ts';
import { testo } from '../testi.ts';
import { corpoArchivio, listaScheda, testataScheda, testoResocontoInfo } from './modello.ts';

/** INV-151: resoconti[String(id)] ?? ''. Il vecchio `resoconto` della 1.0 è già in resoconti['1'] (migrazione, P02). */
export function resocontoDi(stato: Readonly<Stato>, idScheda: number): string {
  return stato.resoconti[String(idScheda)] ?? '';
}

const SEGNAPOSTO = 'Es. Il chin up con elastico arancione + giallo: 4×3 pulite…\nHack squat: nel max 9 ripetizioni a 12,5+12,5…';

function scheletro(): string {
  return '<div id="planHead"></div><div id="planList"></div>' +
    '<h2 class="sec">' + esc(testo('sezione.resoconto')) + '</h2>' +
    '<div class="card"><p class="muted" style="margin-bottom:10px" id="resocontoInfo"></p>' +
    '<textarea id="resoconto" data-a="resoconto" aria-label="' + esc(testo('sezione.resoconto')) + '" placeholder="' +
    esc(SEGNAPOSTO).replace(/\n/g, '&#10;') + '"></textarea></div>';
}

export function creaVistaScheda(s: Servizi, host: HTMLElement): Vista {
  const doc = host.ownerDocument;

  delega(host, 'click', (azione, el) => {
    if (azione !== 'come') return;
    // INV-150 (r.2594–2597): vibrazione tap e «Come si fa» alla settimana del Contesto
    const def = s.cat.defById(el.dataset['ex'] ?? '');
    if (!def) return;
    s.aptica.vibra('tap', 'tocco');
    apriComeSiFa(s, s.dominio.appiattisci(def, s.contesto().settimana));
  });

  delega(host, 'toggle', (azione, el) => {
    if (azione !== 'archivio' || !(el instanceof HTMLDetailsElement) || !el.open || el.dataset['disegnata']) return;
    const k = s.cat.schedaPerId(Number(el.dataset['id']));
    if (!k) return;
    el.dataset['disegnata'] = '1';
    el.insertAdjacentHTML('beforeend', corpoArchivio(s.dominio, s.contesto(), k));
  });

  delega(host, 'input', (azione, el) => {
    if (azione !== 'resoconto' || !(el instanceof HTMLTextAreaElement)) return;
    const valore = el.value, id = String(s.contesto().scheda.id);
    // r.2598: un resoconto per scheda, quella del Contesto
    s.esegui('resoconto', () => s.archivio.modifica('resoconto', (st) => { st.resoconti[id] = valore; }));
  });

  return {
    id: 'scheda',
    host,
    genDisegnata: -1,
    disegna() {
      const ctx = s.contesto();
      const testata = testataScheda(ctx), lista = listaScheda(s.dominio, ctx);
      if (!$('#planHead', host)) host.innerHTML = scheletro();
      const head = $('#planHead', host), list = $('#planList', host), info = $('#resocontoInfo', host);
      const area = $<HTMLTextAreaElement>('#resoconto', host);
      if (head) head.innerHTML = virgole(testata);
      if (list) list.innerHTML = virgole(lista);
      if (info) info.textContent = testoResocontoInfo(ctx.scheda);
      if (area && doc.activeElement !== area) area.value = resocontoDi(s.archivio.stato, ctx.scheda.id);
    },
    // La digitazione del resoconto non ridisegna: il testo è già nella textarea (§4.3, INV-151).
    aggiorna(motivo: MotivoRidisegno) {
      return motivo === 'resoconto';
    },
  };
}
