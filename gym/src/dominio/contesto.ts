/* Contesto (contratto §3.5, C-05, D-40, N-08): «la seduta in corso vince sul calendario». Puro e idempotente.
   `inCorso` = sessioneInCorso dello stato, passata da app/contesto-vivo.ts (il dominio non importa persistenza/). */
import type { Contesto, Dominio, EpochMs, Sessione } from '../types.ts';
import { dataLocale, fuoriProgramma, settimanaEffettiva } from '../catalogo/calendario.ts';

export function calcolaContesto(d: Dominio, adesso: EpochMs, inCorso: Sessione | null): Contesto {
  const oggi = dataLocale(adesso);                                   // sempre la data vera
  if (inCorso) {
    const scheda = d.cat.schedaPerId(inCorso.scheda) ?? d.cat.schedaPerData(oggi);
    const settimana = Math.max(1, Math.min(scheda.settimane, inCorso.settimana));
    return {
      adesso, oggi, scheda, settimana, schedaSettimana: d.schedaSettimana(settimana, scheda),
      fuori: '', daSeduta: inCorso.id, rev: d.rev,
    };
  }
  const scheda = d.cat.schedaPerData(oggi);
  // 21/12: le settimane saltate non fanno avanzare il programma
  const settimana = settimanaEffettiva(oggi, scheda, d.sessioni(), d.cat);
  return {
    adesso, oggi, scheda, settimana, schedaSettimana: d.schedaSettimana(settimana, scheda),
    // niente «periodo concluso» in anticipo: le settimane saltate spostano la fine
    fuori: fuoriProgramma(oggi, scheda, d.sessioni(), d.cat), daSeduta: null, rev: d.rev,
  };
}
