/* Chiusura della seduta come lista di effetti (contratto §3.5, INV-101, r.2513–2548): ferma il timer, UN solo
   obiettivo festeggiato e il toast finale. C-42: scheda e settimana si leggono dalla seduta, MAI dal Contesto. */
import type { Contesto, Dominio, EffettoSpunta, IngressoChiusura } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { mezzogiornoDi, schedaDiSessione, settDi } from '../catalogo/calendario.ts';
import { aderenza, progressoDi, settimanaPiena, statSessione } from './metriche.ts';

const kgIt = (v: number): string => Math.round(v).toLocaleString('it-IT');

/** Il chiamante passa il Contesto letto con s.contesto() dopo la modifica (di qui si usa solo «adesso», via x). */
export function esitoChiusura(d: Dominio, ctx: Contesto, x: IngressoChiusura): EffettoSpunta[] {
  const s = x.sessione;
  const st = statSessione(s);
  const fine = s.fine ?? x.adesso, inizio = s.inizio ?? fine;
  const min = Math.max(1, Math.round((fine - inizio) / 60000));
  const out: EffettoSpunta[] = [{ tipo: 'stopTimer' }];
  const sc = d.cat.schedaPerId(schedaDiSessione(s, d.cat)) ?? d.cat.schedaPerData(s.data);
  const w = settDi(s, d.cat);
  const ad = aderenza(d, s), prog = progressoDi(d, sc, w);
  const nSess = d.sessioni().filter((p) => p.chiusa).length;
  const settimana = d.sessioni().filter((p) => p.chiusa && x.adesso - mezzogiornoDi(p.data) < 7 * 864e5).length;
  const n = COSTANTI.coriandoli;
  const festa = (icona: string, testo: string, firma: 'obiettivo' | 'volume', k: number): void => {
    out.push({ tipo: 'festa', icona, testo, firma, n: k });
  };
  const toast = (testo: string, stile: 'goal' | 'pr'): void => { out.push({ tipo: 'toast', testo, stile }); };
  if (ad.pct !== null && ad.pct >= 100 && !Object.values(s.saltati ?? {}).some(Boolean)) {
    festa('🎯', 'SEDUTA PERFETTA · 100% DEI TARGET', 'obiettivo', n.perfetta);
    toast('🎯 Tutte le serie a target: esattamente quello che c\'era scritto', 'goal');
  } else if (settimanaPiena(d, sc, w)) {
    festa('📅', 'SETTIMANA COMPLETA' + (prog.streak > 1 ? ' · ' + String(prog.streak) + ' DI FILA' : ''), 'obiettivo', n.settimana);
    toast('📅 Settimana ' + String(w) + ' completa: tutti i giorni della scheda fatti', 'goal');
  } else if (st.vol > x.volPrec && x.volPrec > 0) {
    festa('💪', 'RECORD DI VOLUME · ' + kgIt(st.vol) + ' kg', 'volume', n.volume);
    toast('💪 Sessione più pesante di sempre: ' + kgIt(st.vol) + ' kg', 'pr');
  } else if (COSTANTI.traguardi.some((t) => t === nSess)) {
    festa('🥇', 'ALLENAMENTO N° ' + String(nSess), 'obiettivo', n.traguardo);
    toast('🥇 Traguardo: ' + String(nSess) + (nSess === 1 ? 'ª sessione, si comincia!' : 'ª sessione'), 'goal');
  } else if (settimana >= COSTANTI.ritmoSettimana) {
    festa('🔥', String(settimana) + ' ALLENAMENTI QUESTA SETTIMANA', 'obiettivo', n.ritmo);
    toast('🔥 ' + String(settimana) + ' allenamenti in 7 giorni: che ritmo', 'goal');
  } else out.push({ tipo: 'vibra', firma: 'sessione' });
  out.push({
    tipo: 'toast', stile: 'good',
    testo: 'Sessione salvata · ' + String(st.serie) + ' serie · ' + String(min) + ' min' + (ad.pct !== null ? ' · 🎯 ' + String(ad.pct) + '%' : ''),
  });
  return out;
}
