/* IronHorse 2 · sentinella d'avvio (bp-5 §8.4, C-22). Script CLASSICO ES5 nel <head>, prima del modulo: deve girare
   anche quando il bundle non si carica o non si analizza.
   1. Raccoglie gli errori precoci in window.__ihErroriPrecoci (al massimo 20): main.ts li passa alla diagnostica.
   2. Browser minimi (contratto §5.6): senza indexedDB, crypto.subtle, structuredClone o color-mix() mostra SUBITO il
      testo browser.vecchio di ui/testi.ts, copiato qui alla lettera perché qui non ci sono import.
   3. Dopo 10 s, se documentElement non ha data-ih-avvio, un riquadro minimo con «Ricarica» e «Scarica i dati» (le sole
      chiavi gym_* di CHIAVI_SALVAGENTE, mai l'intero localStorage: l'origine è condivisa con altre app).
   Il riquadro va in #ih-sentinella (index.html); avviaProtetto lo toglie se l'avvio finisce dopo.
   Stile in linea (qui il CSS del bundle può non esserci): colori dai token di token.css con lo stesso valore come
   ripiego (§5.1), z-index 200 sopra tutta la pila dei token (eccezione dichiarata nel rapporto P06). */
(function () {
  'use strict';
  var BROWSER_VECCHIO = 'Questo browser è troppo vecchio per IronHorse 2: serve iOS 16.4 o Chrome 111.';
  var TITOLO = 'IronHorse non riesce a partire';
  var RICARICA = 'Ricarica';
  var SCARICA = 'Scarica i dati';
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

  function scaricaDati() {
    var ls = {}, i, k, oggi = new Date();
    for (i = 0; i < CHIAVI.length; i++) {
      k = CHIAVI[i];
      try { ls[k] = w.localStorage.getItem(k); } catch (e) { ls[k] = null; raccogli(e && e.name, e && e.message, ''); }
    }
    var dati = { formato: 'ironhorse-salvagente', v: 1, creatoIl: oggi.toISOString(), app: 'sentinella', motivo: 'avvio non riuscito',
      localStorage: ls, idb: { errore: 'non letto dalla sentinella' } };
    var url = URL.createObjectURL(new Blob([JSON.stringify(dati, null, 1)], { type: 'application/json' }));
    var a = d.createElement('a');
    a.href = url;
    a.download = 'ironhorse-salvagente-' + oggi.getFullYear() + '-' + due(oggi.getMonth() + 1) + '-' + due(oggi.getDate()) + '.json';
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
      else scaricaDati();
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
    quandoPronto(function () { riquadro(BROWSER_VECCHIO, '', false); });
    return;
  }
  setTimeout(function () {
    if (!avviato()) quandoPronto(function () { if (!avviato()) riquadro(TITOLO, '', true); });
  }, ATTESA_MS);
})();
