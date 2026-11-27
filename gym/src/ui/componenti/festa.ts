/* Celebrazioni (D-13, INV-115…117, 119, 237): festa (coriandoli + medaglia, r.1753–1769), «VAI CAVALLO!» (r.1737–1751),
   precaricamento del cavallo (r.1733–1736). Con «riduci movimento» resta solo la vibrazione. I 7 colori dei coriandoli
   sono scritti a mano come nella 1.0 (r.1757): l'unica eccezione alla regola «colori solo in token.css» (§5.1).
   Il caso (posizioni, durate, ritardi) è solo estetico, come nella 1.0 (r.1744, r.1758–1762): arriva iniettato con
   `caso`, e Math.random è solo il suo valore predefinito (§5.1: default delle factory DOM). `caso` è un campo opzionale
   in più rispetto alla firma di §3.9, quindi chi chiama come da contratto non cambia. */
import type { Aptica, Celebrazioni, FirmaAptica } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { tentaAsync } from '../../errori/diagnostica.ts';
import { esc, riduciMovimento } from '../dom.ts';
import { testo } from '../testi.ts';

const CORIANDOLI = ['#C6F24D', '#4DD9F2', '#F24DA7', '#FF8A3D', '#A66DF2', '#4ECB94', '#F2C94D'] as const;
const CAVALLO_IMG = 'cavallo.webp';

export function creaCelebrazioni(d: { doc: Document; win: Window; aptica: Aptica; trainer: boolean; caso?: () => number }): Celebrazioni {
  const { doc, win, aptica, caso = Math.random } = d;
  let cavalloPronto: HTMLImageElement | null = null;

  return {
    festa(icona: string, testoMedaglia: string, firma: FirmaAptica | null, n: number) {
      if (firma) aptica.vibra(firma, 'tocco');
      if (riduciMovimento(win)) return;
      const f = COSTANTI.festa;
      const host = doc.createElement('div');
      host.id = 'party';
      let h = '';
      for (let i = 0; i < (n || f.coriandoli); i++) {
        h += '<i style="left:' + (caso() * 100).toFixed(1) + '%;background:' + (CORIANDOLI[i % CORIANDOLI.length] ?? '') +
          ';--dur:' + (f.cadutaMinS + caso() * (f.cadutaMaxS - f.cadutaMinS)).toFixed(2) + 's;--rot:' +
          String((360 + caso() * 720) | 0) + 'deg;animation-delay:' + (caso() * f.ritardoMaxS).toFixed(2) + 's"></i>';
      }
      host.innerHTML = h;
      doc.body.appendChild(host);
      const med = doc.createElement('div');
      med.className = 'medal';
      med.innerHTML = '<div class="ic">' + esc(icona) + '</div><div class="tx">' + esc(testoMedaglia) + '</div>';
      doc.body.appendChild(med);
      setTimeout(() => { host.remove(); med.remove(); }, f.rimozioneMs);
    },

    cavallata() {
      aptica.vibra('galoppo', 'sistema');
      if (riduciMovimento(win)) return;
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
      el.innerHTML = schegge + '<div class="horse"><img src="' + CAVALLO_IMG + '" alt="" width="725" height="760"></div>' +
        '<div class="grido">' + esc(testo('cavallo.grido')) + '</div>';
      doc.body.appendChild(el);
      setTimeout(() => { el.remove(); }, c.rimozioneMs);
    },

    precaricaCavallo() {
      if (cavalloPronto || d.trainer) return;
      const img = doc.createElement('img');
      img.src = CAVALLO_IMG;
      cavalloPronto = img;
      // decodificata prima dello scadere: a tempo scaduto il cavallo dev'essere già pronto (INV-119)
      if (typeof img.decode === 'function') void tentaAsync('cavallo', img.decode());
    },
  };
}
