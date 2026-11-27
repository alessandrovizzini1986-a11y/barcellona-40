// Aiuti dei test del dominio (P03): lettura degli oro, universo della 1.0, dominio su sedute date, Contesto a una
// settimana qualsiasi. Solo dati SINTETICI (tests/fabbrica/sintetico.ts e la fixture salvata negli oro).
import { readFileSync } from 'node:fs';
import type { Catalogo, Contesto, Dominio, InfoProg, SchedaDef, SegnaleFatica, Sessione } from '../../src/types.ts';
import { FIG, GUIDA, catalogo, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { ordina } from '../fabbrica/sintetico.ts';

export function leggiOro<T>(nome: string): T {
  return JSON.parse(readFileSync(new URL('./oro/' + nome + '.json', import.meta.url), 'utf8')) as T;
}

/** Le schede della 1.0 (S1, S2), come le legge scripts/oracolo/oro-dominio.mjs. */
export function schedeV1(cat: Catalogo = catalogo): SchedaDef[] {
  return [1, 2].map((id) => {
    const sc = cat.schedaPerId(id);
    if (!sc) throw new Error('manca la scheda ' + String(id));
    return sc;
  });
}

/** L'universo della 1.0: solo S1 e S2. Gli oro e i casi scritti sulla 1.0 (anche quelli dopo il 22/11/2026, quando
 *  il calendario è «dopo») restano veri quando arriva una Scheda 3 (C-12, §7.6 passo 4). */
export const catalogoV1: Catalogo = creaCatalogo(schedeV1(), FIG, GUIDA);

/** Dominio sulle sedute ordinate come r.1617 (ordinamento stabile, C-31); per default sull'universo della 1.0. */
export function dominioSu(sessioni: readonly Sessione[], cat: Catalogo = catalogoV1): Dominio {
  const ordinate = ordina(sessioni);
  return creaDominio(cat, () => ordinate);
}

export const ms = (ora: string): number => new Date(ora).getTime();

/** Contesto del calendario a quell'ora; con `w` la settimana è forzata (come assegnare SETT nella 1.0). */
export function contestoA(d: Dominio, ora: string, w?: number): Contesto {
  const c = calcolaContesto(d, ms(ora), null);
  return w === undefined ? c : { ...c, settimana: w, schedaSettimana: d.schedaSettimana(w, c.scheda) };
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** statoProgTxt della 1.0 (r.1539–1545) ricostruito da infoProg, per il confronto con l'oro. */
export function htmlDaInfo(i: InfoProg | null): string {
  if (!i) return '';
  if (i.tipo === 'base') return '<br>Settimana ' + String(i.settimana) + ': si parte dal carico base.';
  return '<br>Settimana ' + String(i.w) + ': max ' + String(i.max) + ' rip a ' + i.kgTxt + ' kg → '
    + (i.su ? '<b>' + esc(i.su) + '</b>' : 'target invariato') + '.';
}

/** Il testo HTML che la 1.0 restituiva per un segnale (r.2990). */
export const htmlDaSegnale = (x: SegnaleFatica): string => (x.nome !== null ? '<b>' + esc(x.nome) + '</b>' + x.testo : x.testo);
