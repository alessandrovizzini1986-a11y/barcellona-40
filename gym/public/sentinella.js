/* IronHorse 2 · sentinella d'avvio (bp-5 §8.4, C-22). Script CLASSICO ES5 nel <head>, prima del modulo: deve girare
   anche quando il bundle non si carica o non si analizza.
   1. Raccoglie gli errori precoci in window.__ihErroriPrecoci (al massimo 20): main.ts li passa alla diagnostica.
   2. Browser minimi (contratto §5.6): senza indexedDB, crypto.subtle, structuredClone o color-mix() mostra SUBITO il
      testo browser.vecchio di ui/testi.ts, copiato qui alla lettera perché qui non ci sono import. Dentro l'app
      Android (window.IronHorseNativo) il browser è la WebView di sistema, che si aggiorna per conto suo: il testo dice
      quello (da Android 10 è il pacchetto «Android System WebView»; su Android 8 e 9 la WebView è Chrome).
   3. Dopo 10 s, se documentElement non ha data-ih-avvio, un riquadro minimo con «Ricarica» e «Scarica i dati» (le sole
      chiavi gym_* di CHIAVI_SALVAGENTE, mai l'intero localStorage: l'origine è condivisa con altre app). Nell'app
      Android, dove <a download> non fa nulla, il file va al guscio con «file-salva» (contratto del ponte, come
      src/nativo/ponte.ts: qui non ci sono import) e finisce nei Download del telefono; se il guscio non ce la fa il
      bottone lo dice, senza <a download>.
   Il riquadro va in #ih-sentinella (index.html); avviaProtetto lo toglie se l'avvio finisce dopo.
   Stile in linea (qui il CSS del bundle può non esserci): colori dai token di token.css con lo stesso valore come
   ripiego (§5.1), z-index 200 sopra tutta la pila dei token (eccezione dichiarata nel rapporto P06). */
(function () {
  'use strict';
  var BROWSER_VECCHIO = 'Questo browser è troppo vecchio per IronHorse 2: serve iOS 16.4 o Chrome 111.';
  var APP_VECCHIA = 'Su questo telefono il componente «Android System WebView» è troppo vecchio per IronHorse: aggiornalo dal Play Store '
    + '(serve la versione 111 o più recente; su Android 8 e 9 aggiorna Chrome) e riapri l\'app.';
  var TITOLO = 'IronHorse non riesce a partire';
  var RICARICA = 'Ricarica';
  var SCARICA = 'Scarica i dati';
  var SALVATI = 'Salvati in Download ✔';
  var NON_SALVATI = 'Non sono riuscito a salvarli';
  var CHIAVI = ['gym_v1', 'gym_v1_bak', 'palestra_dati_v1', 'gym_timer_v1', 'gym_voce', 'gym_noauto', 'gym_tut_v1'];
  var ATTESA_MS = 10000;
  var MAX_PRECOCI = 20;
  var w = window, d = document;
  var precoci = w.__ihErroriPrecoci = w.__ihErroriPrecoci || [];

  function raccogli(nome, messaggio, pila) {
    // ad avvio riuscito gli errori li prende il gestore globale (errori/globale.ts)
    if (d.documentElement.getAttribute('data-ih-avvio') === 'ok') return;
    if (precoci.length < MAX_PRECOCI) precoci.push({ name: String(nome || 'Error'), message: String(messaggio || ''), stack: pila ? String(pila) : '' });
  }
  w.addEventListener('error', function (e) {
    var er = e && e.error;
    raccogli(er && er.name, (er && er.message) || (e && e.message), er && er.stack);
  });
  w.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    raccogli(r && r.name, (r && r.message) || String(r), r && r.stack);
  });

  function avviato() {
    return !!d.documentElement.getAttribute('data-ih-avvio');
  }

  function manca() {
    var css = w.CSS && typeof w.CSS.supports === 'function' && w.CSS.supports('color', 'color-mix(in srgb, red, blue)');
    return !w.indexedDB || !(w.crypto && w.crypto.subtle) || typeof w.structuredClone !== 'function' || !css;
  }

  function due(n) { return (n < 10 ? '0' : '') + n; }

  /* App Android: il file al guscio (window.IronHorseNativo.invia, JSON in e JSON fuori). Risponde dove l'ha messo
     ('Download'; prima di Android 10 apre il foglio di condivisione e lo dice). null SOLO se il ponte non c'è: allora
     resta <a download>. false se il ponte c'è ma lancia, non risponde JSON o risponde di no: nell'app <a download>
     non fa nulla, quindi lo si dice. Mai un'eccezione. */
  function salvaNativo(nome, testo) {
    var n = w.IronHorseNativo;
    if (!n || typeof n.invia !== 'function') return null;
    try {
      // btoa vuole un byte per carattere: il testo passa prima in UTF-8
      var byte = encodeURIComponent(testo).replace(/%([0-9A-F]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
      var r = JSON.parse(n.invia(JSON.stringify({ tipo: 'file-salva', nome: nome, mime: 'application/json', base64: w.btoa(byte) })));
      return r && r.ok === true ? String(r.dove || '') : false;
    } catch (e) {
      raccogli(e && e.name, e && e.message, '');
      return false;
    }
  }

  function scaricaDati(b) {
    var ls = {}, i, k, oggi = new Date();
    for (i = 0; i < CHIAVI.length; i++) {
      k = CHIAVI[i];
      try { ls[k] = w.localStorage.getItem(k); } catch (e) { ls[k] = null; raccogli(e && e.name, e && e.message, ''); }
    }
    var dati = { formato: 'ironhorse-salvagente', v: 1, creatoIl: oggi.toISOString(), app: 'sentinella', motivo: 'avvio non riuscito',
      localStorage: ls, idb: { errore: 'non letto dalla sentinella' } };
    var nome = 'ironhorse-salvagente-' + oggi.getFullYear() + '-' + due(oggi.getMonth() + 1) + '-' + due(oggi.getDate()) + '.json';
    var testo = JSON.stringify(dati, null, 1), dove = salvaNativo(nome, testo);
    if (dove === false) { b.textContent = NON_SALVATI; return; }
    if (dove !== null) {
      if (dove === 'Download') b.textContent = SALVATI;
      return;
    }
    var url = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
    var a = d.createElement('a');
    a.href = url;
    a.download = nome;
    a.style.display = 'none';
    d.body.appendChild(a);
    a.click();
    d.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function bottone(testo, azione) {
    var b = d.createElement('button');
    b.type = 'button';
    b.textContent = testo;
    b.setAttribute('data-sentinella', azione);
    b.style.cssText = 'min-height:48px;padding:0 18px;margin:8px 8px 0 0;border-radius:12px;border:1px solid var(--linea-ui,#6E7B93);'
      + 'background:var(--tasto,#2B3548);color:var(--testo,#F1F5F9);font:inherit;font-weight:800';
    b.addEventListener('click', function () {
      if (azione === 'ricarica') w.location.reload();
      else scaricaDati(b);
    });
    return b;
  }

  function riquadro(titolo, testo, conBottoni) {
    var host = d.getElementById('ih-sentinella');
    if (!host) {
      host = d.createElement('div');
      host.id = 'ih-sentinella';
      d.body.appendChild(host);
    }
    host.hidden = false;
    host.innerHTML = '';
    host.setAttribute('role', 'alert');
    host.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:200;padding:16px;border-radius:16px;'
      + 'background:var(--e1,#141922);color:var(--testo,#F1F5F9);border:1px solid var(--linea-ui,#6E7B93);'
      + 'font:15px/1.5 system-ui,sans-serif';
    var h = d.createElement('strong');
    h.textContent = titolo;
    h.style.display = 'block';
    host.appendChild(h);
    if (testo) {
      var p = d.createElement('p');
      p.textContent = testo;
      p.style.margin = '6px 0 0';
      host.appendChild(p);
    }
    if (conBottoni) {
      host.appendChild(bottone(RICARICA, 'ricarica'));
      host.appendChild(bottone(SCARICA, 'scarica'));
    }
  }

  function quandoPronto(f) {
    if (d.body) f();
    else d.addEventListener('DOMContentLoaded', f);
  }

  if (manca()) {
    quandoPronto(function () { riquadro(w.IronHorseNativo ? APP_VECCHIA : BROWSER_VECCHIO, '', false); });
    return;
  }
  setTimeout(function () {
    if (!avviato()) quandoPronto(function () { if (!avviato()) riquadro(TITOLO, '', true); });
  }, ATTESA_MS);
})();
