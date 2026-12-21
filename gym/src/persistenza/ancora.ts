/* Settimana ancorata alla prima serie completata (bp-1 §7, revisione 2: C-06, D-17).
   - aggiornaAncora: la chiama SOLO normalizza() dentro archivio.modifica(), e solo sulle sedute aperte nuove o il cui
     «ha lavoro» è cambiato dentro fn. Fissa data e settimana ad «adesso», cioè all'istante del primo lavoro vero.
   - completaAncora: per tutto ciò che entra da fuori (avvio, migrazione, mirror, import, sito, snapshot, legacy), via
     bonifica(). Pura e senza orologio: ancora = inizio ?? mezzogiorno della data; data e settimana restano intatte.
   Le sedute chiuse non si toccano mai. */
import type { CatalogoMinimo, EpochMs, Sessione } from '../types.ts';
import { dataLocale, mezzogiornoDi, settimanaEffettiva } from '../catalogo/calendario.ts';

export type EsitoAncora = 'ancorata' | 'rilasciata' | 'invariata';

/** «Lavoro» = una serie fatta (spunta r.2443, plank r.2825) o un RT chiuso con sec > 0 (r.2392). */
export function haLavoro(s: Readonly<Sessione>): boolean {
  for (const serie of Object.values(s.esercizi)) if (serie.some((x) => x.fatta)) return true;
  return Object.values(s.rt ?? {}).some((r) => (r.sec ?? 0) > 0);
}

/** bp-1 §7.2. Idempotente. La scheda non segue l'ancora: resta quella degli esercizi. */
export function aggiornaAncora(s: Sessione, adesso: EpochMs, cat: CatalogoMinimo, sedute: readonly Sessione[] = []): EsitoAncora {
  if (s.chiusa) return 'invariata';
  const lavoro = haLavoro(s);
  if (lavoro && s.ancora == null) {
    s.ancora = adesso;
    s.data = dataLocale(adesso);
    const sc = cat.schedaPerId(s.scheda);
    // 21/12: settimana del programma, non del calendario (le settimane saltate non contano)
    if (sc) s.settimana = settimanaEffettiva(s.data, sc, sedute, cat);
    if (s.inizio == null) s.inizio = adesso;          // come r.2445
    return 'ancorata';
  }
  if (!lavoro && s.ancora != null) {                  // tolte tutte le spunte: si rifissa alla prossima
    delete s.ancora;
    return 'rilasciata';
  }
  return 'invariata';
}

/** C-06, pura: seduta aperta con lavoro e senza ancora → ancora = inizio ?? mezzogiornoDi(data). Mai l'ora attuale.
 *  true se ha cambiato qualcosa. */
export function completaAncora(s: Sessione): boolean {
  if (s.chiusa || s.ancora != null || !haLavoro(s)) return false;
  s.ancora = s.inizio ?? mezzogiornoDi(s.data);
  return true;
}
