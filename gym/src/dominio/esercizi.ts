/* Esercizi della scheda corrente e giorni (contratto §3.5, INV-043, INV-044, INV-060, r.1771–1786, r.2148). */
import type { Contesto, Dominio, EsercizioPiatto, GiornoPiatto } from '../types.ts';

/** INV-043: dalla scheda «piatta» del Contesto; un esercizio di una scheda archiviata alla settimana 1. */
export function exById(d: Dominio, ctx: Contesto, id: string): EsercizioPiatto | null {
  for (const g of ctx.schedaSettimana.giorni) {
    const e = g.esercizi.find((x) => x.id === id);
    if (e) return e;
  }
  const v = d.cat.voce(id);
  return v ? d.appiattisci(v.e, 1) : null;
}

/** INV-044: prima la scheda del Contesto, poi le schede precedenti (dalla più recente) solo se hanno almeno una serie
 *  fatta in una seduta chiusa, alla settimana 1. */
export function tuttiEs(d: Dominio, ctx: Contesto): EsercizioPiatto[] {
  const visti = new Set<string>(), out: EsercizioPiatto[] = [];
  for (const g of ctx.schedaSettimana.giorni) for (const e of g.esercizi) if (!visti.has(e.id)) { visti.add(e.id); out.push(e); }
  for (const sc of [...d.cat.schede].reverse()) {
    for (const g of sc.giorni) {
      for (const e of g.esercizi) {
        if (visti.has(e.id)) continue;
        if (d.sessioni().some((s) => s.chiusa && (s.esercizi[e.id] ?? []).some((x) => x.fatta))) {
          visti.add(e.id);
          out.push(d.appiattisci(e, 1));
        }
      }
    }
  }
  return out;
}

/** r.1771 sul giorno del Contesto con quell'id: «Giorno A» o «Giorno A · nome»; '' se il giorno non c'è. */
export function nomeGiorno(ctx: Contesto, giorno: string): string {
  const g = ctx.schedaSettimana.giorni.find((x) => x.id === giorno);
  if (!g) return '';
  return g.nome === 'Giorno ' + g.id ? g.nome : 'Giorno ' + g.id + ' · ' + g.nome;
}

/** INV-060 (r.2148): il giorno con quell'id, altrimenti il primo. */
export function giornoCorrente(ctx: Contesto, giorno: string | null): GiornoPiatto | null {
  const gs = ctx.schedaSettimana.giorni;
  return gs.find((g) => g.id === giorno) ?? gs[0] ?? null;
}
