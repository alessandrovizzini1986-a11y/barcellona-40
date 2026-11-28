/* Card dei push up a tempo (RT, INV-130/131, r.2285–2291, r.2604–2626): pura. Il campo «RT fatte» è un bottone che
   apre il cassetto (bp-3 §7.3: ±5 fra i tasti rapidi); il cronometro si aggiorna ogni secondo dalla vista (tick).
   Testi della 1.0 col punto (INV-047). Le zone [data-z] si riscrivono negli aggiornamenti mirati. */
import { esc } from '../dom.ts';
import { colorEx } from '../colori.ts';
import { fmtNum } from '../formato.ts';
import { testoMSS } from '../../dominio/rt.ts';
import type { ModelloCard, ModelloRT } from './modello.ts';

/** Il corpo della card RT (anche in modalità trainer). */
export function corpoRT(exId: string, r: ModelloRT): string {
  const play = r.corre
    ? '<button class="btn grow" data-a="rtpausa">⏸ Pausa</button>'
    : '<button class="btn pri grow" data-a="rtplay">' + (r.sec ? '▶ Riprendi' : '▶ Parti') + '</button>';
  const reps = r.reps === null ? 'RT fatte' : esc(fmtNum(r.reps));
  const done = r.registrati !== null
    ? '<div class="rtdone">' + String(r.reps || 0) + ' RT in ' + String(Math.floor(r.registrati / 60)) + '\' ' + String(r.registrati % 60) +
      '" · ' + (r.registrati < r.limite ? 'sotto gli 8 minuti: settimana prossima +' + String(r.passo) + ' RT 💪' : 'target invariato la prossima volta') + '</div>'
    : '';
  return '<div class="big"><b class="tnum">' + String(r.target) + '</b><span>ripetizioni totali</span></div>' +
    '<div data-z="rt-crono"><div class="crono tnum' + (r.corre ? ' run' : '') + '" data-crono="' + esc(exId) + '">' + testoMSS(r.sec) + '</div></div>' +
    '<div class="row"><span data-z="rt-play" class="grow row">' + play + '</span>' +
    '<button class="val rtnum' + (r.reps === null ? ' proposto' : '') + '" data-a="rtnum" data-f="reps" aria-haspopup="dialog" aria-label="' +
    esc('RT fatte: ' + (r.reps === null ? 'vuoto' : fmtNum(r.reps)) + '. Modifica') + '"><b class="tnum">' + reps + '</b></button></div>' +
    '<div class="row" style="margin-top:9px"><button class="btn grow" data-a="rtchiudi">■ Chiudi e salva</button></div>' +
    '<div data-z="rt-done">' + done + '</div>';
}

/** INV-130: titolo, «a tempo · gruppo», 📖 se c'è la nota. */
export function cardRT(c: ModelloCard): string {
  const e = c.ex;
  if (!c.rt) return '';
  return '<article class="card ex rtbox" data-ex="' + esc(e.id) + '" style="--exc:' + colorEx(e.id) + '">' +
    '<div class="head"><div class="grow"><h3>' + esc(e.nome) + '</h3><div class="tgt tnum">a tempo · ' + esc(c.gruppo) + '</div></div>' +
    (e.note ? '<button class="howbtn" data-a="come" data-ex="' + esc(e.id) + '" aria-label="Come si fa">📖</button>' : '') + '</div>' +
    corpoRT(e.id, c.rt) + '</article>';
}
