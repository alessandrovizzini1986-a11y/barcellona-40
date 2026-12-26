/* Ciò che l'app Android ha in più del sito, dal lato web (contratto del ponte, versione 1): il tasto Indietro, le
   scorciatoie dell'icona e il tocco sul widget, i dati del widget, il foglio del primo avvio e l'avviso di una versione
   nuova dell'app. Lo collega avvio.ts ad avvio finito, e solo se il ponte c'è: nel browser non parte nulla di tutto
   questo. Il permesso delle notifiche (notifiche-nativo.ts) sta invece in servizi.ts, dove nasce il timer. */
import { tenta, tentaAsync } from '../errori/diagnostica.ts';
import type { Ponte } from '../nativo/ponte.ts';
import { indietro, livelliIndietro } from './indietro.ts';
import type { ServiziApp } from './servizi.ts';
import type { Tour } from './tour/motore.ts';
import { T_VERSIONE, cercaVersioneApp, mostraAvvisoVersione } from './versione-app.ts';
import { creaWidgetNativo } from './widget-nativo.ts';

export function collegaAndroid(s: ServiziApp, d: { ponte: Ponte; doc: Document; win: Window; tour: Tour }): void {
  const { ponte, doc, win } = d;

  // tasto Indietro: sincrono, risponde sempre con un booleano
  const livelli = livelliIndietro(s, { doc, tour: d.tour, guida: s.guida });
  (win as Window & { __ihIndietro?: () => boolean }).__ihIndietro = () => tenta('android.indietro', () => indietro(livelli), 'errore') ?? false;

  // scorciatoie e widget. «storico»: via ciò che lo coprirebbe (fogli, cassetto, guida, modalità trainer; il cronometro
  // si riduce), poi la scheda; «oggi»: l'Allenamento in cima, e la seduta aperta resta com'è
  ponte.ascolta((e) => {
    if (e.tipo !== 'azione') return;
    if (e.azione === 'storico') for (const l of livelli.slice(0, -2)) if (l.aperto()) l.chiudi();
    s.router.mostra(e.azione === 'storico' ? 'storico' : 'allenamento', { scrollTop: true });
  });

  // widget: all'avvio, a ogni cambio dei dati e al rientro (il giorno può essere cambiato a pagina nascosta)
  if (ponte.ha('widget')) {
    const widget = creaWidgetNativo(ponte, s);
    const aggiorna = (): void => { tenta('android.widget', () => { widget.aggiorna(); }, 'errore'); };
    aggiorna();
    s.archivio.ascolta((e) => { if (e.tipo === 'cambiato' || e.tipo === 'ricaricato') aggiorna(); });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') aggiorna(); });
  }

  s.proponiPrimoAvvio();

  const installata = ponte.info()?.app.codice ?? 0;
  if (installata > 0 && win.navigator.onLine !== false) {
    void tentaAsync('android.versione', cercaVersioneApp({ fetch: (i, o) => win.fetch(i, o), base: new URL('.', win.location.href), installata })
      .then((v) => {
        if (v) mostraAvvisoVersione(doc, v, { apri: (url) => ponte.invia({ tipo: 'apri', url }) !== null, nonSiApre: () => { s.toast(T_VERSIONE.nonSiApre, 'warn'); } });
      }), 'info');
  }
}
