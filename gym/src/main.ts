/* Punto d'ingresso (contratto §3.14, §4.2 punto 1, §4.5; bp-5 §8.2–§8.3). La sentinella (public/sentinella.js) è già
   attiva dal <head>. Qui: CSS, gestore globale degli errori (toast generico, al massimo uno ogni 10 s), versione,
   modo dall'URL (INV-010) e avvio protetto: un'eccezione prima del primo disegno → schermata «IronHorse non è partito»
   con «Riprova», «Scarica i dati grezzi» e «Copia dettagli». */
import './ui/stile/indice.css';
import { modoDaUrl } from './condivisione/trainer.ts';
import { avviaProtetto } from './errori/confine.ts';
import { impostaVersione, ripulisci, tenta, tentaAsync, testoDiagnostica } from './errori/diagnostica.ts';
import { installaGestoreGlobale } from './errori/globale.ts';
import { raccogliSalvagente, scaricaSalvagente } from './errori/salvagente.ts';
import { creaToast } from './ui/componenti/toast.ts';
import { esc } from './ui/dom.ts';
import { testo } from './ui/testi.ts';
import { avviaProprietario } from './app/avvio.ts';
import { VERSIONE_APP } from './app/servizi.ts';
import { avviaTrainer } from './app/trainer.ts';

const host = document.getElementById('toasts');
const avvisa = host ? creaToast(host) : (): void => undefined;
installaGestoreGlobale({ avvisa: (t) => { avvisa(t, 'warn'); } });
impostaVersione(VERSIONE_APP);
const { modo, vista } = modoDaUrl(location);

/** bp-5 §8.3: a tutto schermo, testo semplice; il messaggio passa da ripulisci (niente chiavi #k=) ed esc. */
function schermataErrore(e: unknown): void {
  const messaggio = ripulisci(e instanceof Error ? e.message : String(e));
  const el = document.createElement('div');
  el.className = 'riquadro-errore avvio-errore';
  el.setAttribute('role', 'alert');
  el.innerHTML = '<h3>' + esc(testo('errore.avvioTitolo')) + '</h3><p>' + esc(testo('errore.vista')) + '</p>' +
    '<div class="riquadro-errore__azioni">' +
    '<button type="button" class="btn" data-a="avvio-riprova">' + esc(testo('errore.riprova')) + '</button>' +
    (modo === 'trainer' ? '' : '<button type="button" class="btn" data-a="avvio-dati">' + esc(testo('errore.datiGrezzi')) + '</button>') +
    '<button type="button" class="btn" data-a="avvio-copia">' + esc(testo('errore.copiaDettagli')) + '</button></div>' +
    '<details><summary>' + esc(testo('errore.dettagli')) + '</summary><pre>' + esc(messaggio) + '</pre></details>';
  el.addEventListener('click', (ev) => {
    const a = ev.target instanceof Element ? ev.target.closest<HTMLElement>('[data-a]')?.dataset['a'] : undefined;
    if (a === 'avvio-riprova') location.reload();
    else if (a === 'avvio-dati') {
      const idb = tenta('avvio', () => indexedDB) ?? null, ls = tenta('avvio', () => localStorage) ?? null;
      void tentaAsync('avvio.salvagente', raccogliSalvagente('avvio non riuscito', idb, ls).then((x) => { scaricaSalvagente(x); }), 'errore');
    } else if (a === 'avvio-copia') {
      const dettagli = messaggio + '\n\n' + testoDiagnostica({ ua: navigator.userAgent, standalone: false, modalita: 'avvio' });
      // senza Clipboard API (contesto non sicuro, WebView vecchie): i dettagli nel <pre>, aperto e selezionato
      if ('clipboard' in navigator) void tentaAsync('avvio.copia', navigator.clipboard.writeText(dettagli), 'avviso');
      else tenta('avvio.copia', () => {
        const det = el.querySelector('details'), pre = el.querySelector('pre');
        if (!det || !pre) return;
        pre.textContent = dettagli;
        det.open = true;
        getSelection()?.selectAllChildren(pre);
      }, 'avviso');
    }
  });
  document.body.prepend(el);
}

void avviaProtetto(() => (modo === 'trainer' ? avviaTrainer(vista) : avviaProprietario()), { schermataErrore });
