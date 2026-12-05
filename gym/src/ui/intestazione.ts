/* Intestazione (#testata): saluto, data/ora con «N′ in corso», 📍 del luogo, «?», striscia degli ultimi 7 giorni
   (r.899–910, r.1878–1919; INV-191, 193, 212, 217–219, 221).
   disegna() scrive la struttura una volta (avvio.ts e trainer.ts collegano il tour a #btnHelp); aggiorna() cambia solo
   i testi, ogni 30 s e dopo ogni evento dei dati, senza ridisegnare il resto. In vista trainer: saluto fisso «Allenamenti
   di Ale» anche dopo i 30 s (INV-191, la 1.0 lo sovrascriveva) e niente 📍 (INV-193). */
import type { DataISO, Dominio, EpochMs, Servizi } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { aggiungiGiorni, dataLocale } from '../catalogo/calendario.ts';
import { $, delega, esc } from './dom.ts';
import { inFeste, salutoFeste } from './feste.ts';
import { testo } from './testi.ts';

/** r.1878–1884: prima delle 6, delle 12, delle 18, poi sera. */
export function saluto(ora: Date): string {
  const h = ora.getHours();
  if (h < 6) return testo('saluto.notte');
  if (h < 12) return testo('saluto.mattina');
  if (h < 18) return testo('saluto.pomeriggio');
  return testo('saluto.sera');
}

/** r.1898–1908: «Ven 20 nov · 18:00»; i minuti «in corso» solo se la seduta è iniziata. */
export function rigaQuando(adesso: EpochMs, inizio: EpochMs | null): { data: string; inCorsoMin: number | null } {
  const d = new Date(adesso);
  const giorno = d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return {
    data: giorno.charAt(0).toUpperCase() + giorno.slice(1) + ' · ' + ora,
    inCorsoMin: inizio ? Math.max(0, Math.round((adesso - inizio) / 60000)) : null,
  };
}

const INIZIALI = ['D', 'L', 'M', 'M', 'G', 'V', 'S'] as const;

/** r.1886–1897: da 6 giorni fa a oggi; acceso se quel giorno c'è una seduta chiusa con almeno una serie fatta. */
export function striscia7(d: Dominio, oggi: DataISO): { iniziale: string; data: DataISO; acceso: boolean; oggi: boolean }[] {
  const fatti = new Set<DataISO>();
  for (const s of d.sessioni()) {
    if (s.chiusa && Object.values(s.esercizi).some((serie) => serie.some((x) => x.fatta))) fatti.add(s.data);
  }
  const out: { iniziale: string; data: DataISO; acceso: boolean; oggi: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const data = aggiungiGiorni(oggi, -i);
    out.push({ iniziale: INIZIALI[new Date(data + 'T12:00').getDay()] ?? '', data, acceso: fatti.has(data), oggi: i === 0 });
  }
  return out;
}

export function creaIntestazione(host: HTMLElement, s: Servizi): { disegna(): void; aggiorna(): void } {
  const trainer = s.modo === 'trainer';
  const doc = host.ownerDocument;
  const win = doc.defaultView;

  delega(host, 'click', (azione) => {
    if (azione === 'luogo' && !trainer) {
      s.aptica.vibra('tap', 'tocco');
      s.luogo.rileva(true);
    }
  });
  // scorrendo oltre 60 px l'header si compatta (r.3473, INV-221)
  win?.addEventListener('scroll', () => {
    doc.body.classList.toggle('scrolled', win.scrollY > COSTANTI.headerCompattoPx);
  }, { passive: true });

  const aggiorna = (): void => {
    const adesso = s.adesso();
    const hi = $('#hiText', host);
    const oggi = dataLocale(adesso);
    if (hi) hi.textContent = trainer ? testo('intestazione.trainer') : salutoFeste(oggi, saluto(new Date(adesso)));
    // addobbi delle feste (luci, neve, cappello: stile/feste.css), dal 1/12 al 6/1
    doc.body.classList.toggle('feste', inFeste(oggi));

    const when = $('#whenText', host);
    if (when) {
      const q = rigaQuando(adesso, trainer ? null : s.allenamento.sedutaInCorso()?.inizio ?? null);
      when.innerHTML = esc(q.data) +
        (q.inCorsoMin === null ? '' : ' · <b>' + esc(testo('intestazione.inCorso', { min: q.inCorsoMin })) + '</b>');
    }

    const week = $('#week', host);
    if (week) {
      week.innerHTML = striscia7(s.dominio, dataLocale(adesso)).map((g) =>
        '<div class="d' + (g.acceso ? ' did' : '') + (g.oggi ? ' today' : '') + '"><span>' + esc(g.iniziale) +
        '</span><i></i></div>').join('');
    }

    const posto = $('#placeBtn', host);
    const nome = $('#placeName', host);
    if (posto && nome) {
      const l = s.ui.luogoAttuale;
      posto.classList.toggle('on', l !== null);
      nome.textContent = l ? l.nome : testo(s.archivio.stato.pref.geo === false ? 'luogo.off' : 'luogo.rileva');
    }
  };

  return {
    disegna() {
      host.innerHTML = '<div class="r1">' +
        '<img class="avatar" src="ale.jpg" alt="" width="46" height="46">' +
        '<div class="grow"><div class="hi" id="hiText">' + esc(testo('intestazione.ciao')) + '</div>' +
        '<div class="when tnum" id="whenText"></div></div>' +
        (trainer ? '' : '<button class="place" id="placeBtn" data-a="luogo" aria-label="' + esc(testo('luogo.etichetta')) +
          '">📍 <b id="placeName">' + esc(testo('luogo.rileva')) + '</b></button>') +
        '<button class="helpbtn noshare" id="btnHelp" data-a="aiuto" aria-label="' + esc(testo('intestazione.aiuto')) +
        '">?</button></div>' +
        '<div class="week" id="week" role="group" aria-label="' + esc(testo('intestazione.settimana')) + '"></div>';
      aggiorna();
    },
    aggiorna,
  };
}
