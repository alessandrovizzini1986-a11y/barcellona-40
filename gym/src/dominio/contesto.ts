/* Contesto (contratto §3.5, C-05, D-40, N-08): «la seduta in corso vince sul calendario». Puro e idempotente.
   `inCorso` = sessioneInCorso dello stato, passata da app/contesto-vivo.ts (il dominio non importa persistenza/). */
import type { Contesto, Dominio, EpochMs, Sessione } from '../types.ts';
import { dataLocale, fuoriPeriodo, settimanaDi } from '../catalogo/calendario.ts';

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
  const settimana = settimanaDi(oggi, scheda);
  return {
    adesso, oggi, scheda, settimana, schedaSettimana: d.schedaSettimana(settimana, scheda),
    fuori: fuoriPeriodo(oggi, scheda), daSeduta: null, rev: d.rev,
  };
}
