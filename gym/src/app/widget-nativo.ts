/* Il widget della schermata Home (app Android, capacità «widget» del ponte). Dice le stesse cose di «Oggi»
   (ui/allenamento/oggi.ts), in tre righe: `oggi` vale finché la data del telefono è `data`, da lì in poi il widget
   mostra `poi` da solo, anche ad app chiusa. `poi` è ciò che «Oggi» direbbe domani con i dati di adesso.
   Il giorno è quello che l'app mostrerebbe aprendola (la seduta in corso, altrimenti il consigliato), non quello scelto
   a mano coi chip, che vive solo in memoria: il widget resta sulla Home anche quando l'app non c'è più.
   aggiorna() si può chiamare a ogni cambio dei dati: il messaggio parte solo se è diverso dall'ultimo mandato. */
import type { DataISO, EpochMs, Servizi } from '../types.ts';
import { dataLocale, prossimaMezzanotte } from '../catalogo/calendario.ts';
import { calcolaContesto } from '../dominio/contesto.ts';
import { giornoAlBoot } from '../dominio/giorno.ts';
import type { MessaggioNativo, Ponte, RigaWidget } from '../nativo/ponte.ts';
import { sessioneInCorso } from '../persistenza/bonifica.ts';
import { costruisciModelloAllenamento } from '../ui/allenamento/modello.ts';
import { modelloOggi, type ModelloOggi } from '../ui/allenamento/oggi.ts';
import { modelloSfida, type ModelloSfida } from '../ui/feste.ts';
import { creaStatoUi } from '../ui/stato-ui.ts';

export type MessaggioWidget = Extract<MessaggioNativo, { tipo: 'widget' }>;

/** Fuori dal periodo della scheda, o con un giorno senza esercizi: «Oggi» non c'è. */
const NIENTE: RigaWidget = { sopra: 'IronHorse', titolo: 'Nessuna seduta in programma', riga: '' };
const giorno = (o: ModelloOggi): string => 'Giorno ' + o.giorno;
const dove = (o: ModelloOggi): string => 'Settimana ' + String(o.settimana) + ' di ' + String(o.settimane) + ' · ' + String(o.serie) + ' serie';

export function rigaOggi(o: ModelloOggi | null): RigaWidget {
  if (!o) return NIENTE;
  if (o.stato === 'fatto') return { sopra: 'Oggi', titolo: 'Per oggi hai finito', riga: 'La prossima volta: giorno ' + o.giorno };
  return { sopra: o.stato === 'in-corso' ? 'In corso' : o.consigliato ? 'Oggi tocca a' : 'Oggi fai', titolo: giorno(o), riga: dove(o) };
}

/** `domani`: «Oggi» calcolato per domani. Una seduta ancora in corso a quel punto è una seduta rimasta aperta. */
export function rigaPoi(domani: ModelloOggi | null): RigaWidget {
  if (!domani) return NIENTE;
  if (domani.stato === 'in-corso') return { sopra: 'Da chiudere', titolo: giorno(domani), riga: 'La seduta è rimasta aperta' };
  return { sopra: 'Tocca a', titolo: giorno(domani), riga: dove(domani) };
}

/** `sfida`: la sfida delle feste, finché dura (ui/feste.ts); la stella porta «6/8». */
export function datiWidget(data: DataISO, oggi: ModelloOggi | null, domani: ModelloOggi | null, sfida: ModelloSfida | null): MessaggioWidget {
  return {
    tipo: 'widget', data, oggi: rigaOggi(oggi), poi: rigaPoi(domani),
    ...(sfida ? { stella: String(Math.min(sfida.fatte, sfida.obiettivo)) + '/' + String(sfida.obiettivo) } : {}),
  };
}

type Dati = Pick<Servizi, 'dominio' | 'archivio' | 'modo' | 'adesso'>;

/** «Oggi» come lo si troverebbe aprendo l'app in quel momento. Puro: non tocca il Contesto vivo né lo stato della UI. */
export function oggiIl(s: Dati, quando: EpochMs): ModelloOggi | null {
  const ctx = calcolaContesto(s.dominio, quando, sessioneInCorso(s.archivio.stato, quando));
  const ui = creaStatoUi(s.modo, 'allenamento');
  ui.giorno = giornoAlBoot(s.dominio, ctx);
  const m = costruisciModelloAllenamento({ dominio: s.dominio, archivio: s.archivio, modo: s.modo, ui, contesto: () => ctx, adesso: () => quando });
  return modelloOggi(s.dominio, ctx, m, null);
}

const MEZZA_GIORNATA_MS = 12 * 3_600_000;

export function creaWidgetNativo(ponte: Ponte, s: Dati): { aggiorna(): void } {
  let ultimo = '';
  return {
    aggiorna(): void {
      const adesso = s.adesso(), data = dataLocale(adesso);
      // domani a mezzogiorno: a mezzanotte e un minuto una seduta cominciata alle 23 sarebbe ancora «in corso»
      const m = datiWidget(data, oggiIl(s, adesso), oggiIl(s, prossimaMezzanotte(adesso) + MEZZA_GIORNATA_MS), modelloSfida(s.dominio, data));
      const k = JSON.stringify(m);
      if (k === ultimo) return;
      ultimo = k;
      ponte.invia(m);
    },
  };
}
