/* Spotlight Tour: le condizioni della partenza automatica (D-T2, D-T4). Tutte in sola lettura, nessuna scrittura. */
import type { Servizi } from '../../types.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { tenta } from '../../errori/diagnostica.ts';
import { sessioneInCorso } from '../../persistenza/bonifica.ts';

/** D-T2: '1' = visto. Storage assente o che lancia → non ricorda: il tour è sempre «da vedere». */
export function tourDaVedere(storage: Pick<Storage, 'getItem'> | null, chiave: string): boolean {
  return (tenta('tour', () => storage?.getItem(chiave) ?? null) ?? null) !== '1';
}

/** D-T4, atleta: proprietario, pagina visibile, nessuna seduta in corso con serie spuntate (lo schema di toastAvvio),
 *  nessun recupero o RT in corsa, nessun foglio, cassetto o modalità trainer aperti. Una seduta avviata con «Inizia» e
 *  senza spunte non blocca. */
export function puoPartireAtleta(s: Servizi, doc: Document): boolean {
  if (s.modo !== 'proprietario' || doc.visibilityState !== 'visible') return false;
  const ap = sessioneInCorso(s.archivio.stato, s.adesso());
  if (ap !== null && statSessione(ap).serie > 0) return false;
  if (s.motore.attivo() || s.allenamento.rtInCorsa()) return false;
  if (s.cassetto.aperto() !== null || s.ui.focus.aperto) return false;
  return doc.querySelector('#sheetHost .sheet') === null;
}
