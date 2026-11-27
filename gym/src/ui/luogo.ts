/* Luogo via GPS (rilevaLuogo r.1920–1950; INV-212, 213, 215, 216; contratto §3.9, C-35, D-50).
   - Silenzioso (avvio, partenza della seduta): solo se pref.geo === true e NON scrive mai nulla, nemmeno pref.geo a
     permesso negato: aggiorna soltanto ui.luogoAttuale (azzerato se non c'è una palestra vicina, INV-216 [Q]).
   - Interattivo (tocco su 📍): toast, e le scritture con s.esegui: modifica('luogo') per pref.geo = true, media mobile
     delle coordinate, luogo nuovo e luogoId/luogoNome della seduta in corso; modifica('pref') per pref.geo = false.
   Nessun servizio esterno: tutto in locale. */
import type { ApiLuogo, EpochMs, Luogo, Servizi } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { testo } from './testi.ts';

/* Le tre funzioni pure qui sotto ripetono distanzaM/luogoVicino/mediaCoordinate di dominio/luogo.ts (P03), che P07
   non può importare perché il pacchetto parallelo non è nel suo worktree (§0.4): stessa semantica della 1.0. */
function distanzaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number): number => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return COSTANTI.raggioTerraM * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Il luogo salvato più vicino entro 150 m; quelli senza coordinate non si riconoscono (INV-003). */
function vicino(luoghi: readonly Luogo[], lat: number, lng: number): { luogo: Luogo; d: number } | null {
  let migliore: Luogo | null = null, best = 1e9;
  for (const l of luoghi) {
    if (l.lat === undefined || l.lng === undefined) continue;
    const d = distanzaM({ lat, lng }, { lat: l.lat, lng: l.lng });
    if (d < best) { best = d; migliore = l; }
  }
  return migliore && best <= COSTANTI.raggioPalestraM ? { luogo: migliore, d: best } : null;
}

/** r.1932: (vecchia·3 + nuova)/4. */
function media(vecchia: number, nuova: number): number {
  const p = COSTANTI.pesoMediaCoordinate;
  return (vecchia * p + nuova) / (p + 1);
}

/** Id di un luogo nuovo dall'ora iniettata (niente Math.random fuori dai posti ammessi, §5.1), unico fra quelli salvati. */
function nuovoId(luoghi: readonly Luogo[], adesso: EpochMs): string {
  const base = 'l' + adesso.toString(36);
  let id = base;
  for (let n = 1; luoghi.some((l) => l.id === id); n++) id = base + '-' + String(n);
  return id;
}

export function creaApiLuogo(d: { servizi: () => Servizi; geo: Geolocation | null; dopo: () => void }): ApiLuogo {
  const trovato = (interattivo: boolean, lat: number, lng: number): void => {
    const s = d.servizi();
    const v = vicino(s.archivio.stato.luoghi, lat, lng);
    if (!interattivo) {
      s.ui.luogoAttuale = v ? { ...v.luogo } : null;
      d.dopo();
      return;
    }
    // il nome si chiede prima della modifica: fn resta sincrona e senza dialoghi
    const nome = v ? '' : (s.chiedi(testo('luogo.chiediNome'), testo('luogo.nomePredefinito')) ?? '').trim();
    let riuscito = false;
    s.esegui('luogo', () => s.archivio.modifica('luogo', (st) => {
      st.pref.geo = true;
      let attuale: Luogo | null = null;
      if (v) {
        const l = st.luoghi.find((x) => x.id === v.luogo.id);
        if (l && l.lat !== undefined && l.lng !== undefined) {
          l.lat = media(l.lat, lat);
          l.lng = media(l.lng, lng);
          attuale = l;
        }
      } else if (nome) {
        attuale = { id: nuovoId(st.luoghi, s.adesso()), nome, lat, lng };
        st.luoghi.push(attuale);
      }
      const inCorso = s.allenamento.sedutaInCorso();
      const ses = inCorso ? st.sessioni.find((x) => x.id === inCorso.id) : undefined;
      if (ses && attuale) {
        ses.luogoId = attuale.id;
        ses.luogoNome = attuale.nome;
      }
      s.ui.luogoAttuale = attuale ? { ...attuale } : null;
      riuscito = true;
    }));
    if (riuscito) {
      if (v) s.toast(testo('luogo.trovato', { nome: v.luogo.nome, d: Math.round(v.d) }), 'good');
      else if (nome) s.toast(testo('luogo.salvato', { nome }), 'good');
      else s.toast(testo('luogo.senzaNome'));
    }
    d.dopo();
  };

  const fallito = (interattivo: boolean, codice: number): void => {
    const s = d.servizi();
    if (interattivo) {
      if (codice === 1) {           // PERMISSION_DENIED
        if (s.archivio.stato.pref.geo !== false) {
          s.esegui('luogo', () => s.archivio.modifica('pref', (st) => { st.pref.geo = false; }));
        }
        s.toast(testo('luogo.negato'), 'warn');
      } else {
        s.toast(testo('luogo.nonDisponibile'), 'warn');
      }
    }
    d.dopo();
  };

  return {
    rileva(interattivo) {
      const s = d.servizi();
      const geo = d.geo;
      if (!geo) {
        if (interattivo) s.toast(testo('luogo.senzaGps'), 'warn');
        return;
      }
      if (!interattivo && s.archivio.stato.pref.geo !== true) return;      // silenzioso solo se già acconsentito
      if (interattivo) s.toast(testo('luogo.cerco'));
      geo.getCurrentPosition(
        (pos) => { trovato(interattivo, pos.coords.latitude, pos.coords.longitude); },
        (err) => { fallito(interattivo, err.code); },
        { ...COSTANTI.geolocalizzazione },
      );
    },
  };
}
