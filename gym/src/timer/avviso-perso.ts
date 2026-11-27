/* Avviso «recupero perso» (contratto §3.7, bp-2 §8.6, N-02): al rientro dopo lo scadere niente segnali in ritardo,
   ma un banner neutro (niente lime, niente lampeggio) con l'orario. Host #avviso-perso, stile in ui/stile/pwa.css. */
import type { EpochMs, TipoTimer } from '../types.ts';

/** prossima = annuncio?.testo ?? allenamento().testoProssima() (C-14). */
export interface DatiAvvisoPerso {
  tipo: TipoTimer; fineAlle: EpochMs; label: string; plankSerie?: number; fineRecuperoAlle?: EpochMs; prossima: string | null;
}
export interface AvvisoPerso { mostra(d: DatiAvvisoPerso, ora: EpochMs): void; chiudi(): void; aperto(): boolean }

/** Si chiude da solo dopo 30 minuti (bp-2 §8.6). */
export const CHIUSURA_AVVISO_MS = 30 * 60_000;

/** Come fmtOra della 1.0 (r.1059). */
const hhmm = (t: EpochMs): string => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

export function testoAvvisoPerso(d: DatiAvvisoPerso, ora: EpochMs): { titolo: string; dettaglio: string } {
  let titolo: string;
  if (d.tipo === 'plank') {
    titolo = '⏱ Plank finito alle ' + hhmm(d.fineAlle);
    if (d.plankSerie !== undefined) titolo += ' · serie ' + d.plankSerie + ' segnata';
    if (d.fineRecuperoAlle !== undefined) titolo += ' · recupero finito alle ' + hhmm(d.fineRecuperoAlle);
  } else if (d.tipo === 'recupero') {
    titolo = '⏱ Recupero finito alle ' + hhmm(d.fineAlle);
  } else {
    titolo = '⏱ Timer ' + d.label + ' finito alle ' + hhmm(d.fineAlle);
  }
  const minuti = Math.floor((ora - (d.fineRecuperoAlle ?? d.fineAlle)) / 60_000);
  const parti: string[] = [];
  if (minuti < 1) parti.push('poco fa');
  else if (minuti <= 60) parti.push(minuti + ' min fa');
  if (d.prossima !== null && d.prossima !== '') parti.push('Prossima: ' + d.prossima);
  return { titolo, dettaglio: parti.join(' · ') };
}

export function creaAvvisoPerso(host: HTMLElement, d: { vaiAllaSerie: () => void; ora: () => EpochMs }): AvvisoPerso {
  const doc = host.ownerDocument;
  let apertoIl: EpochMs | null = null;
  let h: ReturnType<typeof setTimeout> | null = null;
  let pDettaglio: HTMLParagraphElement | null = null;
  let hMinuto: ReturnType<typeof setTimeout> | null = null;
  host.setAttribute('role', 'status');
  host.hidden = true;

  const scriviDettaglio = (p: HTMLParagraphElement, dettaglio: string): void => {
    p.textContent = dettaglio;
    p.hidden = dettaglio === '';
  };
  /** Il dettaglio («poco fa», «N min fa») segue l'orologio finché l'avviso resta aperto: un giro a ogni cambio di minuto. */
  const seguiMinuti = (dati: DatiAvvisoPerso): void => {
    const trascorso = d.ora() - (dati.fineRecuperoAlle ?? dati.fineAlle);
    hMinuto = setTimeout(() => {
      if (!avviso.aperto() || !pDettaglio) return;
      scriviDettaglio(pDettaglio, testoAvvisoPerso(dati, d.ora()).dettaglio);
      seguiMinuti(dati);
    }, trascorso >= 0 ? 60_000 - (trascorso % 60_000) : 60_000);
  };

  const avviso: AvvisoPerso = {
    mostra(dati: DatiAvvisoPerso, ora: EpochMs): void {
      const { titolo, dettaglio } = testoAvvisoPerso(dati, ora);
      const corpo = doc.createElement('div');
      corpo.className = 'ap-corpo';
      const t = doc.createElement('p');
      t.className = 'ap-titolo';
      t.dataset.testid = 'avviso-perso-titolo';
      t.textContent = titolo;
      pDettaglio = doc.createElement('p');
      pDettaglio.className = 'ap-dettaglio';
      scriviDettaglio(pDettaglio, dettaglio);
      corpo.append(t, pDettaglio);
      const ok = doc.createElement('button');
      ok.type = 'button';
      ok.className = 'ap-ok';
      ok.dataset.a = 'avviso-ok';
      ok.textContent = 'OK';
      host.replaceChildren(corpo, ok);
      host.hidden = false;
      apertoIl = d.ora();
      if (h !== null) clearTimeout(h);
      if (hMinuto !== null) clearTimeout(hMinuto);
      h = setTimeout(() => { avviso.chiudi(); }, CHIUSURA_AVVISO_MS);
      seguiMinuti(dati);
    },
    chiudi(): void {
      if (h !== null) clearTimeout(h);
      if (hMinuto !== null) clearTimeout(hMinuto);
      h = null;
      hMinuto = null;
      apertoIl = null;
      pDettaglio = null;
      host.hidden = true;
      host.replaceChildren();
    },
    aperto(): boolean {
      if (apertoIl === null) return false;
      if (d.ora() - apertoIl >= CHIUSURA_AVVISO_MS) {      // il timeout può non scattare da nascosta
        avviso.chiudi();
        return false;
      }
      return true;
    },
  };

  host.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (el?.closest('[data-a="avviso-ok"]')) avviso.chiudi();
    else d.vaiAllaSerie();
  });
  return avviso;
}
