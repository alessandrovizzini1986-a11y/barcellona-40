/* Rampa di riscaldamento nella card (bp-4 §7.5, contratto §3.10, §5.4): «🔥 Rampa · proposta dell'app» con il badge
   «da verificare» e la riga «non conta nel volume né nei record». Pura. Aperta da sola solo dove la consiglia
   rampaConsigliata; altrove si apre col tocco su «Rampa». Numeri nuovi: virgola (fmtNum). */
import { esc } from '../dom.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';
import type { ModelloRampa } from './modello.ts';

export function rampaHtml(r: ModelloRampa | null): string {
  if (!r) return '';
  const fatti = r.passi.filter((p) => p.fatta).length;
  const testa = '<button class="rampa-testa" data-a="rampa-apri" aria-expanded="' + String(r.aperta) + '">' +
    '<b>🔥 Rampa · proposta dell\'app</b><span class="badge-dv">' + esc(testo('badge.daVerificare')) + '</span>' +
    '<span class="tot tnum">' + String(fatti) + '/' + String(r.passi.length) + '</span></button>';
  if (!r.aperta) return '<div class="rampa chiusa" data-testid="rampa-' + esc(r.exId) + '">' + testa + '</div>';
  const passi = r.passi.map((p, k) =>
    '<li class="' + (p.fatta ? 'ok' : '') + '"><span class="tx tnum">' + esc(fmtNum(p.kg)) + ' kg × ' + String(p.rip) + '</span>' +
    '<button class="tk" data-a="rampa-ck" data-k="' + String(k) + '" aria-pressed="' + String(p.fatta) +
    '" aria-label="Passo di rampa ' + String(k + 1) + ' fatto">✓</button></li>').join('');
  return '<div class="rampa" data-testid="rampa-' + esc(r.exId) + '">' + testa +
    '<p class="muted">non conta nel volume né nei record</p><ol>' + passi + '</ol></div>';
}
