/* Tutorial guidato (contratto §3.14, §5.3; INV-227…229, r.3360–3430; bp-3 §13.3). Otto passi: ognuno porta alla tab
   giusta (router.mostra, che la disegna se serve), dopo 160 ms scorre l'elemento al centro, dopo altri 120 ms disegna il
   velo bucato sull'elemento (clip-path, margine 8 px, bordo minimo 6 px) con l'anello e il riquadro sotto se c'è
   spazio (240 px), altrimenti sopra. Ogni tocco vibra 'tap'; «Salta» e «Fine» segnano gym_tut_v1 = '1'; «Fine» dà il
   toast «Pronto: buon allenamento 💪» (Salta no); al ridimensionamento il passo si ridisegna.
   Cambi voluti (§5.5, D-23): passi 3 e 4 sulla prima card APERTA (corregge INV-229) con i testi del tastierino e della
   Focus Bar (bp-3 §13.3), passo 6 con la mappa dei muscoli, passo 7 col backup cifrato. Stile in tutorial.css (.tut).
   Il tutorial non scrive nulla oltre a gym_tut_v1. Non c'è in vista trainer (§4.5). */
import type { IdVista, Servizi } from '../types.ts';
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { tenta } from '../errori/diagnostica.ts';
import { esc } from '../ui/dom.ts';
import { testo } from '../ui/testi.ts';

export const PASSI_TUTORIAL: readonly { v: IdVista; sel: string; titolo: string; testo: string }[] = [
  { v: 'scheda', sel: '#planHead .wkbar', titolo: 'La tua scheda',
    testo: 'Giorni A e B, sei settimane. La settimana in corso si calcola dalla data: la barra accesa è quella di oggi.' },
  { v: 'allenamento', sel: '#dayChips', titolo: 'Si comincia',
    testo: 'Scegli il giorno, poi spunta il riscaldamento: 8\' di aerobico e 7\' di mobilità, col timer già pronto.' },
  { v: 'allenamento', sel: '.ex:not(.chiuso) .serie', titolo: 'Le serie',
    testo: 'Carico e ripetizioni sono già compilati col target della settimana. Toccali per cambiarli col tastierino: «Conferma & Recupera» salva, spunta la serie e fa partire il recupero.' },
  { v: 'allenamento', sel: '.ex:not(.chiuso) .serie .ck', titolo: 'Il recupero',
    testo: 'Spunta la serie e il recupero parte da solo: lo vedi nella barra in basso, con la prossima serie. La ✕ lo chiude se vuoi ripartire subito.' },
  { v: 'allenamento', sel: '.ex.rtbox, .ex:last-of-type', titolo: 'Esercizi speciali',
    testo: 'Serie a MAX: scrivi le ripetizioni fatte, decidono i carichi della settimana dopo. Superset ⇄: i due esercizi di fila, il recupero parte dopo il secondo.' },
  { v: 'storico', sel: '#histTop .tiles', titolo: 'Storico e grafici',
    testo: 'Volume, costanza, progressione per esercizio e mappa dei muscoli allenati. Tutto si aggiorna da solo.' },
  { v: 'storico', sel: '#btnExport', titolo: 'Backup',
    testo: 'Il browser può cancellare i dati del sito: esporta ogni tanto un backup, meglio cifrato con la tua passphrase, e lo rimetti a posto con Importa.' },
  { v: 'report', sel: '#btnPrint', titolo: 'Report per il trainer',
    testo: 'Scegli il periodo o un singolo allenamento, poi Salva PDF e mandaglielo. Il resoconto lo scrivi nella tab Scheda.' },
];

interface Riquadro { x: number; y: number; w: number; h: number }

/** r.3398–3400: margine 8 px, bordo minimo 6 px, larghezza mai oltre lo schermo meno 12 px. */
export function riquadroDi(r: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, larghezza: number): Riquadro {
  const m = COSTANTI.tutorial.margine;
  return { x: Math.max(6, r.left - m), y: Math.max(6, r.top - m), w: Math.min(larghezza - 12, r.width + m * 2), h: r.height + m * 2 };
}

/** r.3402–3404: il velo copre tutto tranne il riquadro (poligono con il buco). */
export function velo(b: Riquadro | null): string {
  if (!b) return 'none';
  const x2 = b.x + b.w, y2 = b.y + b.h;
  return 'polygon(0 0,100% 0,100% 100%,0 100%,0 ' + String(b.y) + 'px,' + String(b.x) + 'px ' + String(b.y) + 'px,' +
    String(b.x) + 'px ' + String(y2) + 'px,' + String(x2) + 'px ' + String(y2) + 'px,' + String(x2) + 'px ' + String(b.y) + 'px,0 ' +
    String(b.y) + 'px)';
}

export function htmlPasso(i: number, b: Riquadro | null, altezza: number): string {
  const st = PASSI_TUTORIAL[i];
  if (!st) return '';
  const n = PASSI_TUTORIAL.length;
  const sotto = !b || b.y + b.h + COSTANTI.tutorial.spazio < altezza;
  const pos = sotto ? 'top:' + String((b ? b.y + b.h : altezza / 2) + 16) + 'px' : 'bottom:' + String(altezza - (b ? b.y : altezza) + 16) + 'px';
  return '<div class="tut" id="tut" role="dialog" aria-modal="false" aria-labelledby="tut-titolo">' +
    '<div class="veil" style="clip-path:' + velo(b) + '"></div>' +
    (b ? '<div class="ringlight" style="left:' + String(b.x) + 'px;top:' + String(b.y) + 'px;width:' + String(b.w) + 'px;height:' +
      String(b.h) + 'px"></div>' : '') +
    '<div class="box" style="' + pos + '">' +
    '<div class="n">' + String(i + 1) + ' / ' + String(n) + '</div>' +
    '<h4 id="tut-titolo">' + esc(st.titolo) + '</h4><p>' + esc(st.testo) + '</p>' +
    '<div class="nav"><button type="button" class="skip" data-a="tut-salta">Salta</button>' +
    '<button type="button" class="b" data-a="tut-indietro"' + (i === 0 ? ' disabled' : '') + '>Indietro</button>' +
    '<button type="button" class="b pri" data-a="tut-avanti">' + (i === n - 1 ? 'Fine' : 'Avanti') + '</button></div>' +
    '</div></div>';
}

export function creaTutorial(s: Servizi, host: HTMLElement, storage: Pick<Storage, 'getItem' | 'setItem'> | null): { apri(): void } {
  const doc = host.ownerDocument, win = doc.defaultView;
  let passo = -1;
  /** Ogni passo nuovo annulla i timeout del precedente (tocchi rapidi, ridimensionamenti). */
  let giro = 0;

  const chiudi = (): void => {
    passo = -1;
    giro++;
    host.innerHTML = '';
    tenta('tutorial', () => { storage?.setItem(CHIAVI_LS.tutorial, '1'); });
  };

  const disegna = (i: number, el: Element | null): void => {
    const r = el ? el.getBoundingClientRect() : null;
    const larghezza = win?.innerWidth ?? 390, altezza = win?.innerHeight ?? 844;
    host.innerHTML = htmlPasso(i, r ? riquadroDi(r, larghezza) : null, altezza);
  };

  const mostra = (): void => {
    const st = PASSI_TUTORIAL[passo];
    if (!st) {
      chiudi();
      s.toast(testo('tutorial.fine'), 'good');
      return;
    }
    const mio = ++giro, i = passo;
    s.router.mostra(st.v);
    s.router.assicuraDisegnata(st.v);
    win?.setTimeout(() => {
      if (mio !== giro) return;
      const el = doc.querySelector(st.sel);
      el?.scrollIntoView({ block: 'center', behavior: 'instant' });
      win.setTimeout(() => { if (mio === giro) disegna(i, el); }, COSTANTI.tutorial.disegnoMs);
    }, COSTANTI.tutorial.scrollMs);
  };

  host.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-a]') : null;
    if (!b || b.disabled) return;
    const a = b.dataset['a'];
    s.aptica.vibra('tap', 'tocco');
    if (a === 'tut-salta') chiudi();
    else if (a === 'tut-indietro' && passo > 0) { passo--; mostra(); }
    else if (a === 'tut-avanti') { passo++; mostra(); }
  });
  win?.addEventListener('resize', () => { if (passo >= 0) mostra(); });

  return {
    apri() {
      passo = 0;
      s.aptica.vibra('tap', 'tocco');
      mostra();
    },
  };
}
