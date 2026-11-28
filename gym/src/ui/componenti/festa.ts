/* Celebrazioni (D-13, INV-115…117, 119, 237): festa (coriandoli + medaglia, r.1753–1769), «VAI CAVALLO!» (r.1737–1751),
   precaricamento del cavallo (r.1733–1736). Con «riduci movimento» resta solo la vibrazione. Il caso (posizioni, durate,
   ritardi) è solo estetico, come nella 1.0 (r.1744, r.1758–1762): arriva iniettato con `caso`, e Math.random è solo il
   suo valore predefinito (§5.1: default delle factory DOM). `caso` è un campo opzionale in più rispetto alla firma di
   §3.9, quindi chi chiama come da contratto non cambia.
   «Tactical Dark Forge» (SPEC §4.10): il cavallo è l'SVG di cavallo.ts, clonato da un <template> preparato una volta (niente
   immagine da decodificare al rientro dal background); fine seduta e record (FIRME_CAVALLO) lo mettono nella medaglia,
   con il velo .scena su #party. I coriandoli prendono i colori dai token: nessun colore nei .ts di ui/. A pagina
   nascosta nessun nodo (leggere visibilityState non è ascoltare eventi: C-15 resta di pwa/ciclo-vita.ts). */
import type { Aptica, Celebrazioni, FirmaAptica } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { tentaAsync } from '../../errori/diagnostica.ts';
import { esc, riduciMovimento } from '../dom.ts';
import { testo } from '../testi.ts';
import { CAVALLO_DEFS, CAVALLO_SVG } from './cavallo.ts';

const CORIANDOLI = ['var(--ambra)', 'var(--ambra-chiaro)', 'var(--smeraldo)', 'var(--smeraldo-chiaro)', 'var(--ciano-el-chiaro)',
  'var(--corallo-chiaro)', 'var(--testo)'] as const;
/** Fine seduta e nuovi record: il cavallo entra nella medaglia (missione: «celebrazioni di fine seduta e nuovi PR»). */
export const FIRME_CAVALLO: readonly FirmaAptica[] = ['sessione', 'pr', 'volume', 'obiettivo'];
/** Resta nel precache e viene ancora chiesto da precaricaCavallo: INV-119 lo verifica dalla rete (E-TM-01) e la 1.0
 *  installata lo tiene nel suo SHELL (decisione 8). Il cavallo che si vede è l'SVG. */
const CAVALLO_IMG = 'cavallo.webp';

export function creaCelebrazioni(d: { doc: Document; win: Window; aptica: Aptica; trainer: boolean; caso?: () => number }): Celebrazioni {
  const { doc, win, aptica, caso = Math.random } = d;
  let modello: HTMLTemplateElement | null = null;
  let precaricato = false;

  /** Un clone del cavallo; la prima volta prepara il <template> e mette i gradienti una sola volta nel documento. */
  const cavallo = (): DocumentFragment => {
    if (!modello) {
      modello = doc.createElement('template');
      modello.innerHTML = CAVALLO_SVG;
      if (!doc.getElementById('cv-oro')) {
        const defs = doc.createElement('template');
        defs.innerHTML = CAVALLO_DEFS;
        doc.body.appendChild(defs.content);
      }
    }
    return modello.content.cloneNode(true) as DocumentFragment;
  };
  const nascosta = (): boolean => riduciMovimento(win) || doc.visibilityState !== 'visible';

  return {
    festa(icona: string, testoMedaglia: string, firma: FirmaAptica | null, n: number) {
      if (firma) aptica.vibra(firma, 'tocco');
      if (nascosta()) return;
      const f = COSTANTI.festa;
      const conCavallo = firma !== null && FIRME_CAVALLO.includes(firma);
      const host = doc.createElement('div');
      host.id = 'party';
      if (conCavallo) host.className = 'scena';
      let h = '';
      for (let i = 0; i < (n || f.coriandoli); i++) {
        h += '<i style="left:' + (caso() * 100).toFixed(1) + '%;background:' + (CORIANDOLI[i % CORIANDOLI.length] ?? '') +
          ';--dur:' + (f.cadutaMinS + caso() * (f.cadutaMaxS - f.cadutaMinS)).toFixed(2) + 's;--rot:' +
          String((360 + caso() * 720) | 0) + 'deg;animation-delay:' + (caso() * f.ritardoMaxS).toFixed(2) + 's"></i>';
      }
      host.innerHTML = h;
      doc.body.appendChild(host);
      const med = doc.createElement('div');
      med.className = conCavallo ? 'medal con-cavallo' : 'medal';
      med.innerHTML = (conCavallo ? '<div class="cv-medaglia" aria-hidden="true"></div>' : '') +
        '<div class="ic">' + esc(icona) + '</div><div class="tx">' + esc(testoMedaglia) + '</div>';
      med.querySelector('.cv-medaglia')?.appendChild(cavallo());
      doc.body.appendChild(med);
      setTimeout(() => { host.remove(); med.remove(); }, f.rimozioneMs);
    },

    cavallata() {
      aptica.vibra('galoppo', 'sistema');
      if (nascosta()) return;
      const c = COSTANTI.cavallo;
      doc.getElementById('cavallata')?.remove();
      const el = doc.createElement('div');
      el.id = 'cavallata';
      let schegge = '';
      for (let i = 0; i < c.schegge; i++) {
        const a = (i / c.schegge) * 360 + (caso() * 18 - 9), dist = c.distanzaMin + caso() * (c.distanzaMax - c.distanzaMin);
        schegge += '<b style="--a:' + a.toFixed(0) + 'deg;--d:' + dist.toFixed(0) + 'px;animation-delay:' +
          (caso() * 0.12).toFixed(2) + 's"></b>';
      }
      el.innerHTML = schegge + '<div class="horse"></div><div class="grido">' + esc(testo('cavallo.grido')) + '</div>';
      el.querySelector('.horse')?.appendChild(cavallo());
      doc.body.appendChild(el);
      setTimeout(() => { el.remove(); }, c.rimozioneMs);
    },

    precaricaCavallo() {
      if (precaricato || d.trainer) return;
      precaricato = true;
      cavallo();
      const img = doc.createElement('img');
      img.src = CAVALLO_IMG;
      if (typeof img.decode === 'function') void tentaAsync('cavallo', img.decode());
    },
  };
}
