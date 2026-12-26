/* Azioni della vista Allenamento (contratto §3.10, §4.3; inventario §8–§12; bp-3 §7.6–7.7): l'UNICO punto da cui la
   vista chiama archivio.modifica. Sequenza di ogni azione che scrive (bp-2 §7.3, C-03):
     calcoli dal modello → const p = archivio.modifica(…) (sincrona in memoria) → effetti → avvisoPerso.chiudi() quando
     serve (C-14) → schermo.tocco(); schermo.aggiorna() → return p
   NESSUN await prima di schermo.aggiorna(): il wake lock su iOS va chiesto dentro il gesto. La vista le chiama solo
   dentro s.esegui(nome, () => azioni.x(…)), che intercetta eccezioni sincrone e promesse rifiutate.
   La seduta nasce SOLO qui (assicuraSessione dentro modifica, INV-015, C-30), col luogo riconosciuto (C-35). */
import type {
  AnnuncioTimer, AzioniSerie, BersaglioCassetto, DatoRT, EpochMs, GiornoPiatto, InfoCella, LivelloVoce, ModalitaSchermo, MotivoModifica,
  Rir, Servizi, Sessione, Stato, ValoreCella,
} from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { assicuraSessione, uidSeduta } from '../../persistenza/bonifica.ts';
import { esitoChiusura } from '../../dominio/chiusura.ts';
import { esercizioAttivo, giornoCompleto, partnerDi, saltato, togliSalto } from '../../dominio/giorno.ts';
import { statSessione } from '../../dominio/metriche.ts';
import { nomeLato, numVoce, valoreMostrato } from '../../dominio/prossima.ts';
import { RAMPA_REC_TRA_PASSI_S } from '../../dominio/rampa.ts';
import { ultimaSerie } from '../../dominio/record.ts';
import { esitoMaxSenzaReps, esitoSpunta } from '../../dominio/spunta.ts';
import { fmtNum, fmtOra } from '../formato.ts';
import { testo } from '../testi.ts';
import { applicaEffetti } from './effetti.ts';
import { apriFocus, chiudiFocus } from './focus.ts';
import { corrente, modelloRampa, prossimoPlank, rampeManuali, type Corrente } from './modello.ts';

const nulla = (): Promise<void> => Promise.resolve();

/** Evento sul documento a seduta chiusa: lo ascolta la sezione Dati per proporre il backup di fine seduta. */
export const EVENTO_SEDUTA_CHIUSA = 'ih:seduta-chiusa';

/** Ultimo passo di ogni gesto: azzera l'inattività e rivaluta il wake lock, in modo sincrono (bp-2 §7.3). */
function gesto(s: Servizi): void {
  s.schermo.tocco();
  s.schermo.aggiorna();
}

/** modifica() con la seduta del giorno mostrato trovata o creata dentro fn (INV-063…065), col Contesto fresco. */
function suSeduta(s: Servizi, c: Corrente, g: GiornoPiatto, motivo: MotivoModifica, fn: (x: Sessione, st: Stato) => void): Promise<void> {
  const ctx = { ...c.ctx, adesso: c.adesso };
  const luogo = s.ui.luogoAttuale;
  return s.archivio.modifica(motivo, (st) => { fn(assicuraSessione(st, g, ctx, luogo, uidSeduta), st); });
}

const esercizio = (g: GiornoPiatto | null, exId: string) => g?.esercizi.find((e) => e.id === exId) ?? null;

/** Righe allineate fino all'indice i (assicuraSessione allinea alla scheda; le righe in più restano, INV-065). */
function riga(x: Sessione, exId: string, i: number): { kg: number | null; reps: number | null; fatta: boolean } {
  const arr = x.esercizi[exId] ?? (x.esercizi[exId] = []);
  while (arr.length <= i) arr.push({ kg: null, reps: null, fatta: false });
  return arr[i] ?? { kg: null, reps: null, fatta: false };
}

/** Spunta (INV-088…098): valori dal modello (scritto, altrimenti proposto), MAX senza ripetizioni non vale (INV-089),
 *  inizio automatico (INV-090), effetti di esitoSpunta in ordine. Una serie già fatta non si rifà (il ✓ della riga la
 *  toglie con togliSpunta; dal cassetto «Salva modifiche» non passa di qui). */
export function spuntaSerie(s: Servizi, exId: string, i: number): Promise<void> {
  const c = corrente(s), g = c.giorno, ex = esercizio(g, exId);
  if (!g || !ex || ex.tipo === 'rt' || i < 0) return nulla();
  const serie = c.sessione?.esercizi[exId]?.[i];
  if (serie?.fatta) return nulla();
  const tg = ex.target[i], ultima = ultimaSerie(s.dominio, exId, i);
  const kg = ex.corpo ? null : valoreMostrato(serie, tg, ultima, 'kg').valore;
  const reps = valoreMostrato(serie, tg, ultima, 'reps').valore;
  if (tg && !('rt' in tg) && tg.max && reps === null) {
    applicaEffetti(s, esitoMaxSenzaReps(s.dominio, exId, i));
    gesto(s);
    return nulla();
  }
  s.voce.sblocca();
  const inizioEraVuoto = c.sessione?.inizio == null;
  const ref: { x: Sessione | null } = { x: null };
  const p = suSeduta(s, c, g, 'serie-fatta', (x) => {
    const r = riga(x, exId, i);
    r.kg = kg;
    r.reps = reps;
    r.fatta = true;
    togliSalto(x, exId);
    if (x.inizio == null) x.inizio = c.adesso;
    ref.x = x;
  });
  const x = ref.x;
  if (x) {
    applicaEffetti(s, esitoSpunta(s.dominio, s.contesto(), {
      giorno: g, ex, i, sessione: x, kg, reps, inizioEraVuoto, geoConsenso: s.archivio.stato.pref.geo === true,
      luogoNoto: !!x.luogoNome, focusAperto: s.ui.focus.aperto, origine: 'tocco', adesso: c.adesso,
    }));
  }
  s.avvisoPerso.chiudi();
  gesto(s);
  return p;
}

/** Cronometro dei blocchi (EMOM/AMRAP, dominio/blocco.ts): segna fatta la serie i di exId nel giorno `giorno`, con i valori
 *  che la spunta proporrebbe (scritto, altrimenti target, altrimenti l'ultima volta) o con le ripetizioni contate
 *  dall'AMRAP. Niente effetti della spunta: niente recupero (il ritmo lo dà il cronometro), niente toast; voce e
 *  vibrazione le dà il cronometro. Una serie già fatta resta com'è. La seduta nasce qui, come per ogni scrittura. */
export function segnaDaBlocco(s: Servizi, giorno: string, exId: string, i: number, reps: number | null): Promise<void> {
  const c = corrente(s), g = c.ctx.schedaSettimana.giorni.find((x) => x.id === giorno) ?? null, ex = esercizio(g, exId);
  if (!g || !ex || ex.tipo === 'rt' || i < 0) return nulla();
  const prima = c.giorno?.id === giorno ? c.sessione : null;
  const serie = prima?.esercizi[exId]?.[i];
  if (serie?.fatta) return nulla();
  const tg = ex.target[i], ultima = ultimaSerie(s.dominio, exId, i);
  const kg = ex.corpo ? null : valoreMostrato(serie, tg, ultima, 'kg').valore;
  const rip = reps ?? valoreMostrato(serie, tg, ultima, 'reps').valore;
  const p = suSeduta(s, { ...c, giorno: g }, g, 'serie-fatta', (x) => {
    const r = riga(x, exId, i);
    if (r.fatta) return;
    r.kg = kg;
    r.reps = rip;
    r.fatta = true;
    togliSalto(x, exId);
    if (x.inizio == null) x.inizio = c.adesso;
  });
  s.avvisoPerso.chiudi();
  gesto(s);
  return p;
}

/** Scrittura continua dal cassetto (INV-086, bp-3 §7.6): null svuota; valore uguale a quello salvato → niente.
 *  i = -1 è il campo «RT fatte» (modifica('rt')). La seduta nasce qui, mai all'apertura del cassetto. */
export function impostaValore(s: Servizi, b: BersaglioCassetto, valore: number | null): Promise<void> {
  const c = corrente(s), g = c.giorno, ex = esercizio(g, b.exId);
  if (!g || !ex) return nulla();
  let p: Promise<void>;
  if (b.i === -1) {
    if (ex.tipo !== 'rt' || (c.sessione?.rt?.[ex.id]?.reps ?? null) === valore) return nulla();
    p = suSeduta(s, c, g, 'rt', (x) => {
      const rt = x.rt ?? (x.rt = {});
      const d = rt[ex.id] ?? (rt[ex.id] = { reps: null, sec: 0, start: null });
      d.reps = valore;
    });
  } else {
    const n = Math.max(ex.serie, c.sessione?.esercizi[ex.id]?.length ?? 0);
    if (ex.tipo === 'rt' || b.i < 0 || b.i >= n) return nulla();
    if (b.campo === 'kg' && (ex.corpo || ex.tipo === 'tempo')) return nulla();     // niente colonna kg (INV-083)
    if ((c.sessione?.esercizi[ex.id]?.[b.i]?.[b.campo] ?? null) === valore) return nulla();
    p = suSeduta(s, c, g, 'serie-valore', (x) => { riga(x, ex.id, b.i)[b.campo] = valore; });
  }
  s.avvisoPerso.chiudi();
  gesto(s);
  return p;
}

/** La seduta come sarebbe con la serie i fatta: per «fine allenamento» nel cassetto (bp-3 §7.7). */
function conSerieFatta(c: Corrente, g: GiornoPiatto, exId: string, i: number): Sessione {
  const base: Sessione = c.sessione ?? {
    id: '', data: c.ctx.oggi, giorno: g.id, scheda: c.ctx.scheda.id, settimana: c.ctx.settimana, chiusa: false,
    inizio: null, fine: null, esercizi: {},
  };
  const arr = (base.esercizi[exId] ?? []).map((x) => ({ ...x }));
  while (arr.length <= i) arr.push({ kg: null, reps: null, fatta: false });
  const r = arr[i];
  if (r) r.fatta = true;
  const dopo: Sessione = { ...base, esercizi: { ...base.esercizi, [exId]: arr } };
  if (dopo.saltati) { dopo.saltati = { ...dopo.saltati }; togliSalto(dopo, exId); }
  return dopo;
}

/** Ciò che la riga mostra per una cella più il contesto del cassetto (InfoCella, bp-3 §7). null se fuori scheda. */
export function cellaDi(s: Servizi, b: BersaglioCassetto): InfoCella | null {
  const c = corrente(s), g = c.giorno, ex = esercizio(g, b.exId);
  if (!g || !ex) return null;
  const ses = c.sessione;
  const vuoto: ValoreCella = { valore: null, origine: 'vuoto' };
  if (b.i === -1) {
    if (ex.tipo !== 'rt') return null;
    const r = ses?.rt?.[ex.id]?.reps ?? null;
    return {
      ex, giorno: g, i: -1, campo: 'reps', kg: vuoto, reps: r === null ? vuoto : { valore: r, origine: 'scritto' },
      fatta: false, max: false, ultimaReps: null, chiudeIlGiorno: false, partner: null,
    };
  }
  if (ex.tipo === 'rt' || b.i < 0 || b.i >= Math.max(ex.serie, ses?.esercizi[ex.id]?.length ?? 0)) return null;
  const serie = ses?.esercizi[ex.id]?.[b.i], tg = ex.target[b.i], ultima = ultimaSerie(s.dominio, ex.id, b.i);
  const fatta = !!serie?.fatta, partner = partnerDi(g, ex);
  return {
    ex, giorno: g, i: b.i, campo: b.campo,
    kg: ex.corpo ? vuoto : valoreMostrato(serie, tg, ultima, 'kg'),
    reps: valoreMostrato(serie, tg, ultima, 'reps'),
    fatta, max: !!tg && !('rt' in tg) && tg.max, ultimaReps: ultima?.reps ?? null,
    chiudeIlGiorno: !fatta && giornoCompleto(g, conSerieFatta(c, g, ex.id, b.i)),
    partner: partner && !saltato(ses, partner.id) ? partner : null,
    ...(s.cat.defById(ex.id)?.lati ? { lato: nomeLato(b.i) } : {}),
  };
}

/** AzioniSerie per il cassetto (P09): imposta e spunta restituiscono la promessa del commit (C-03). */
export function creaAzioniSerie(s: () => Servizi): AzioniSerie {
  return {
    imposta: (b, valore) => impostaValore(s(), b, valore),
    spunta: (exId, i) => spuntaSerie(s(), exId, i),
    cella: (b) => cellaDi(s(), b),
  };
}

/** Il timer di un esercizio a tempo in corso, se c'è (INV-127). */
function plankInCorso(s: Servizi, exId: string): boolean {
  const t = s.motore.stato();
  return !!t && (t.tipo === 'plank' || t.modo === 'plank') && t.exId === exId;
}

/** RT: il dato del cronometro, creato come nella 1.0 (r.2383). */
function datoRT(x: Sessione, exId: string): DatoRT {
  const rt = x.rt ?? (x.rt = {});
  return rt[exId] ?? (rt[exId] = { reps: null, sec: 0, start: null });
}

const accumula = (d: DatoRT, adesso: EpochMs): void => {
  if (!d.start) return;
  d.sec = (d.sec || 0) + Math.floor((adesso - d.start) / 1000);
  d.start = null;
};

/** C-18: ciò che un timer annuncia quando dopo viene il passo k della rampa (Focus Bar e voce). */
const annuncioRampa = (k: number, n: number, passo: { kg: number; rip: number }): AnnuncioTimer => ({
  testo: 'Rampa · passo ' + String(k + 1) + '/' + String(n) + ' · ' + fmtNum(passo.kg) + ' kg × ' + String(passo.rip),
  frase: 'Passo di rampa: ' + numVoce(passo.kg) + ' per ' + String(passo.rip),
});

/** Dalla Scheda 3 (prima la voce dice sempre la prima serie, come la 1.0): ciò che il timer del passo i del riscaldamento
 *  annuncia quando dopo non viene la prima serie ma un altro passo ancora da fare o l'avvicinamento, gli stessi che la
 *  guida mostra a tempo scaduto. null = la prossima serie, come sempre. */
function dopoRiscaldamento(s: Servizi, c: Corrente, i: number): AnnuncioTimer | null {
  const g = c.giorno, ses = c.sessione;
  if (c.ctx.scheda.id < 3 || !g || (ses && statSessione(ses).serie > 0)) return null;
  const dopo = c.ctx.scheda.riscaldamento.find((_, j) => j !== i && !ses?.warm?.[`w${j}`]);
  if (dopo) return { testo: 'Riscaldamento · ' + dopo.n + ' · ' + String(dopo.min) + '′', frase: dopo.n + ', ' + String(dopo.min) + ' minuti' };
  const ex = esercizio(g, esercizioAttivo(g, ses) ?? '');
  const r = ex ? modelloRampa(s, g, ex, ses, rampeManuali(s.ui).get(ex.id)) : null;
  const k = r?.aperta ? r.passi.findIndex((x) => !x.fatta) : -1, passo = r?.passi[k];
  return r && passo ? annuncioRampa(k, r.passi.length, passo) : null;
}

export const azioni: {
  inizia(s: Servizi, focus: boolean): Promise<void>;
  togliSpunta(s: Servizi, exId: string, i: number): Promise<void>;
  chiudiSeduta(s: Servizi): Promise<void>;
  annullaSeduta(s: Servizi): Promise<void>;
  cambiaGiorno(s: Servizi, giorno: string): void;
  rir(s: Servizi, exId: string, v: Rir): Promise<void>; pt(s: Servizi): Promise<void>; ptEx(s: Servizi, exId: string): Promise<void>;
  /** 11/12: dichiara saltato (o riprende) un esercizio della seduta; la voce e la Focus Bar lo passano. */
  salta(s: Servizi, exId: string): Promise<void>;
  warm(s: Servizi, i: number): Promise<void>; warmGo(s: Servizi, i: number): Promise<void>; warmApri(s: Servizi): Promise<void>;
  stretch(s: Servizi): Promise<void>; stretchGo(s: Servizi): Promise<void>; nota(s: Servizi, testo: string): Promise<void>;
  plank(s: Servizi, exId: string): Promise<void>;
  rtParti(s: Servizi, exId: string): Promise<void>; rtPausa(s: Servizi, exId: string): Promise<void>; rtChiudi(s: Servizi, exId: string): Promise<void>;
  rampaSpunta(s: Servizi, exId: string, k: number): Promise<void>;
  livelloVoce(s: Servizi, l: LivelloVoce): void; provaVoce(s: Servizi): void; modalitaSchermo(s: Servizi, m: ModalitaSchermo): void;
} = {
  /** INV-071 («Inizia»: inizio = adesso, GPS silenzioso, vibrazione, toast) e INV-072 (modalità trainer: inizio solo se
   *  vuoto, niente toast né GPS, apre sul primo esercizio). Lo scorrimento alla prima card lo fa la vista. */
  inizia(s, focus) {
    const c = corrente(s), g = c.giorno;
    if (!g || !g.esercizi.length) return nulla();
    s.voce.sblocca();
    const ref: { inizio: EpochMs | null; luogo: string } = { inizio: null, luogo: '' };
    const p = suSeduta(s, c, g, 'inizio', (x) => {
      if (!focus || x.inizio == null) x.inizio = c.adesso;
      ref.inizio = x.inizio;
      ref.luogo = x.luogoNome ?? '';
    });
    if (focus) apriFocus(s, 0);
    else {
      if (s.archivio.stato.pref.geo === true && !ref.luogo) s.luogo.rileva(false);
      s.aptica.vibra('serie', 'tocco');
      s.toast(testo('seduta.siParte', { ora: fmtOra(ref.inizio) }), 'good');
    }
    gesto(s);
    return p;
  },

  /** INV-099: fatta = false (i valori restano), vibrazione annulla, ferma qualunque timer. */
  togliSpunta(s, exId, i) {
    const c = corrente(s), g = c.giorno;
    if (!g || !c.sessione?.esercizi[exId]?.[i]?.fatta) return nulla();
    const p = suSeduta(s, c, g, 'serie-tolta', (x) => {
      const r = x.esercizi[exId]?.[i];
      if (r) r.fatta = false;
    });
    s.aptica.vibra('annulla', 'tocco');
    s.motore.ferma();
    gesto(s);
    return p;
  },

  /** INV-101 + C-42: volPrec e la seduta prima; dopo modifica('chiusura') il Contesto si rilegge (l'evento struttura
   *  l'ha già ricalcolato) e va a esitoChiusura, che legge scheda e settimana dalla seduta. Nessuna conferma. */
  chiudiSeduta(s) {
    const c = corrente(s), ses = c.sessione;
    if (!ses) {
      s.toast(testo('seduta.nessunaAperta'), 'warn');
      return nulla();
    }
    if (!statSessione(ses).serie) {
      s.toast(testo('seduta.nessunaSerie'), 'warn');
      return nulla();
    }
    const volPrec = s.dominio.record().recordVolume(ses.id);
    const id = ses.id, adesso = c.adesso;
    s.cassetto.chiudi();                                   // prima: un valore in sospeso non va su una seduta chiusa
    const ref: { x: Sessione | null } = { x: null };
    const p = s.archivio.modifica('chiusura', (st) => {
      const x = st.sessioni.find((y) => y.id === id);
      if (!x) return;
      x.chiusa = true;
      x.fine = adesso;
      if (x.inizio == null) x.inizio = adesso;
      ref.x = x;
    });
    const chiusa = ref.x;
    if (chiusa) applicaEffetti(s, esitoChiusura(s.dominio, s.contesto(), { sessione: chiusa, volPrec, adesso }));
    gesto(s);
    // a seduta chiusa la sezione Dati propone il backup di fine seduta (servizi.ts ascolta l'evento)
    if (chiusa) globalThis.document?.dispatchEvent(new CustomEvent(EVENTO_SEDUTA_CHIUSA, { detail: { id } }));
    return p;
  },

  /** INV-103: conferma solo con serie segnate; via la seduta, timer fermo, modalità trainer chiusa. */
  annullaSeduta(s) {
    const c = corrente(s), ses = c.sessione;
    if (!ses) {
      s.toast(testo('seduta.nessunaDaAnnullare'), 'warn');
      return nulla();
    }
    const n = statSessione(ses).serie;
    if (n && !s.conferma(testo('seduta.confermaAnnulla', { n }))) return nulla();
    s.cassetto.chiudi();
    const id = ses.id;
    const p = s.archivio.modifica('annulla-seduta', (st) => {
      const k = st.sessioni.findIndex((x) => x.id === id);
      if (k >= 0) st.sessioni.splice(k, 1);
    });
    s.motore.ferma();
    chiudiFocus(s);
    s.aptica.vibra('annulla', 'tocco');
    s.toast(testo('seduta.annullata'), 'good');
    gesto(s);
    return p;
  },

  /** INV-066: NESSUNA scrittura; vibrazione tap, fisarmonica e rampe manuali azzerate, cassetto chiuso, ridisegno. */
  cambiaGiorno(s, giorno) {
    s.aptica.vibra('tap', 'tocco');
    s.cassetto.chiudi();
    s.ui.giorno = giorno;
    s.ui.attivoPrima = null;
    s.ui.aperti.clear();
    s.ui.chiusi.clear();
    rampeManuali(s.ui).clear();
    s.router.invalida('ui');
  },

  /** INV-110: imposta, e il ri-tocco sullo stesso valore lo toglie. */
  rir(s, exId, v) {
    const c = corrente(s), g = c.giorno;
    if (!g) return nulla();
    const p = suSeduta(s, c, g, 'rir', (x) => {
      const rir = x.rir ?? (x.rir = {});
      if (rir[exId] === v) delete rir[exId];
      else rir[exId] = v;
    });
    s.aptica.vibra('tap', 'tocco');
    gesto(s);
    return p;
  },

  /** INV-108 */
  pt(s) {
    const c = corrente(s), g = c.giorno;
    if (!g) return nulla();
    const ref = { pt: false };
    const p = suSeduta(s, c, g, 'pt', (x) => {
      x.pt = !x.pt;
      ref.pt = x.pt;
    });
    s.aptica.vibra('tap', 'tocco');
    s.toast(testo(ref.pt ? 'pt.si' : 'pt.no'), 'good');
    gesto(s);
    return p;
  },

  /** INV-109: ptEx[id] = true o via la chiave; nessun toast. */
  ptEx(s, exId) {
    const c = corrente(s), g = c.giorno;
    if (!g) return nulla();
    const p = suSeduta(s, c, g, 'pt', (x) => {
      const pe = x.ptEx ?? (x.ptEx = {});
      if (pe[exId]) delete pe[exId];
      else pe[exId] = true;
    });
    s.aptica.vibra('tap', 'tocco');
    gesto(s);
    return p;
  },

  salta(s, exId) {
    const c = corrente(s), g = c.giorno, ex = esercizio(g, exId);
    if (!g || !ex) return nulla();
    let ora = false;
    const p = suSeduta(s, c, g, 'saltati', (x) => {
      const sa = x.saltati ?? (x.saltati = {});
      if (sa[exId]) delete sa[exId];
      else sa[exId] = true;
      ora = sa[exId] === true;
      if (Object.keys(sa).length === 0) delete x.saltati;
    });
    s.aptica.vibra('tap', 'tocco');
    s.toast(ora ? '⏭ ' + ex.nome + ' saltato: si passa al prossimo' : '↩ ' + ex.nome + ' rimesso in lista', 'good');
    gesto(s);
    return p;
  },

  /** INV-105: inverte w{i}; tutte fatte → la card si riduce (warmOpen=false). Non tocca inizio. */
  warm(s, i) {
    const c = corrente(s), g = c.giorno;
    const voci = c.ctx.scheda.riscaldamento;
    if (!g || !voci[i]) return nulla();
    const p = suSeduta(s, c, g, 'warm', (x) => {
      const w = x.warm ?? (x.warm = {});
      w[`w${i}`] = !w[`w${i}`];
      if (voci.every((_, k) => w[`w${k}`])) x.warmOpen = false;
    });
    s.aptica.vibra('serie', 'tocco');
    gesto(s);
    return p;
  },

  /** INV-105: timer di min·60 s con il nome della voce; nessuna scrittura nella seduta. */
  warmGo(s, i) {
    const c = corrente(s), v = c.ctx.scheda.riscaldamento[i];
    if (!v) return nulla();
    const annuncio = dopoRiscaldamento(s, c, i);
    s.motore.avvia({ sec: v.min * 60, label: v.n, tipo: 'riscaldamento', ...(annuncio ? { annuncio } : {}) });
    s.toast(testo('timer.riscaldamento'), 'good');
    s.avvisoPerso.chiudi();
    gesto(s);
    return nulla();
  },

  /** INV-104: il tocco sulla card ridotta la riapre; nessuna vibrazione, come la 1.0 (r.2580). */
  warmApri(s) {
    const c = corrente(s), g = c.giorno;
    if (!g) return nulla();
    const p = suSeduta(s, c, g, 'warm', (x) => { x.warmOpen = true; });
    gesto(s);
    return p;
  },

  /** INV-106 */
  stretch(s) {
    const c = corrente(s), g = c.giorno;
    if (!g) return nulla();
    const p = suSeduta(s, c, g, 'warm', (x) => {
      const w = x.warm ?? (x.warm = {});
      w.stretch = !w.stretch;
    });
    s.aptica.vibra('serie', 'tocco');
    gesto(s);
    return p;
  },

  /** INV-106: timer «Stretching» di min·60 s. */
  stretchGo(s) {
    const st = corrente(s).ctx.scheda.stretching;
    s.motore.avvia({ sec: st.min * 60, label: 'Stretching', tipo: 'stretching' });
    s.toast(testo('timer.stretching'), 'good');
    s.avvisoPerso.chiudi();
    gesto(s);
    return nulla();
  },

  /** INV-107: ogni digitazione salva s.note (rinvio 400 ms del motivo, bp-1 §12); niente seduta per un testo vuoto. */
  nota(s, t) {
    const c = corrente(s), g = c.giorno;
    if (!g || (c.sessione?.note ?? '') === t) return nulla();
    const p = suSeduta(s, c, g, 'nota-seduta', (x) => { x.note = t; });
    gesto(s);
    return p;
  },

  /** INV-126/127, C-13: un plank in corso sullo stesso esercizio si annulla; altrimenti la seduta si assicura e il
   *  timer riceve SEMPRE il suo id (sessId), così segnaPlank non scrive mai su una seduta che non c'è.
   *  Il bottone dipende dal timer: quando non c'è modifica (annullo, seduta già aperta) il ridisegno lo chiede qui,
   *  come renderWorkout() in entrambi i rami della 1.0 (r.2404–2407); il motore non ridisegna la lista. */
  plank(s, exId) {
    if (plankInCorso(s, exId)) {
      s.motore.ferma();
      s.aptica.vibra('annulla', 'tocco');
      s.toast(testo('plank.annullato'));
      s.router.invalida('ui');
      gesto(s);
      return nulla();
    }
    const c = corrente(s), g = c.giorno, ex = esercizio(g, exId);
    const pk = ex ? prossimoPlank(ex, c.sessione) : null;
    if (!g || !ex || !pk) return nulla();
    s.voce.sblocca();
    const ref = { id: c.sessione?.id ?? '' };
    const p = c.sessione ? nulla() : suSeduta(s, c, g, 'inizio', (x) => { ref.id = x.id; });
    s.motore.avvia({ sec: pk.sec, label: ex.nome, tipo: 'plank', plank: { exId, idx: pk.idx }, sessId: ref.id });
    s.aptica.vibra('serie', 'tocco');
    s.toast(testo('plank.via', { sec: pk.sec }), 'good');
    s.avvisoPerso.chiudi();
    if (c.sessione) s.router.invalida('ui');            // con la seduta nuova basta l'invalida dell'evento di modifica
    gesto(s);
    return p;
  },

  /** INV-131 «Parti»/«Riprendi»: start = adesso, inizio della seduta se vuoto, vibrazione serie. N-06: lo schermo segue
   *  la politica (rtInCorsa), nessun lock forzato. */
  rtParti(s, exId) {
    const c = corrente(s), g = c.giorno;
    if (esercizio(g, exId)?.tipo !== 'rt' || !g) return nulla();
    const p = suSeduta(s, c, g, 'rt', (x) => {
      const d = datoRT(x, exId);
      if (d.start) return;
      d.start = c.adesso;
      if (x.inizio == null) x.inizio = c.adesso;
    });
    s.aptica.vibra('serie', 'tocco');
    gesto(s);
    return p;
  },

  /** INV-131 «Pausa»: accumula i secondi, start = null, vibrazione tap. */
  rtPausa(s, exId) {
    const c = corrente(s), g = c.giorno;
    if (esercizio(g, exId)?.tipo !== 'rt' || !g) return nulla();
    const p = suSeduta(s, c, g, 'rt', (x) => { accumula(datoRT(x, exId), c.adesso); });
    s.aptica.vibra('tap', 'tocco');
    gesto(s);
    return p;
  },

  /** INV-131 «Chiudi e salva»: accumula, reps = target se vuote; sotto gli 8′ festa ⚡ (una sola vibrazione, pr),
   *  altrimenti vibrazione esercizio; toast «N RT in M' S"». Nessun recupero, nessun cavallo. */
  rtChiudi(s, exId) {
    const c = corrente(s), g = c.giorno, def = s.dominio.cat.defById(exId);
    if (!g || def?.tipo !== 'rt' || esercizio(g, exId) === null) return nulla();
    const settimana = c.ctx.settimana;
    const ref: { d: DatoRT | null } = { d: null };
    const p = suSeduta(s, c, g, 'rt', (x) => {
      const d = datoRT(x, exId);
      accumula(d, c.adesso);
      if (!d.reps) d.reps = s.dominio.targetRT(settimana, def);
      ref.d = { ...d };
    });
    const d = ref.d;
    if (d) {
      const sec = d.sec || 0;
      if (sec > 0 && sec < def.rtLimite) s.celebra.festa('⚡', 'SOTTO GLI 8 MINUTI', 'pr', COSTANTI.coriandoli.rtVeloce);
      else s.aptica.vibra('esercizio', 'tocco');
      s.toast(testo('rt.fatto', { reps: d.reps ?? 0, m: Math.floor(sec / 60), s: sec % 60 }), 'good');
    }
    gesto(s);
    return p;
  },

  /** bp-4 §7.5, C-18: spunta (o toglie) un passo; vibrazione tap; niente inizio, record, festa né cavallo. Fra un passo
   *  e l'altro timer 'rampa' con l'annuncio del passo dopo; dopo l'ultimo il recupero dell'esercizio, senza annuncio
   *  (alla scadenza si annuncia la prima serie di lavoro). */
  rampaSpunta(s, exId, k) {
    const c = corrente(s), g = c.giorno, ex = esercizio(g, exId);
    if (!g || !ex) return nulla();
    const r = modelloRampa(s, g, ex, c.sessione, true);
    const passo = r?.passi[k];
    if (!r || !passo) return nulla();
    const fare = !passo.fatta;
    const p = suSeduta(s, c, g, 'rampa', (x) => {
      const tutte = x.rampa ?? (x.rampa = {});
      const arr = tutte[exId] ?? (tutte[exId] = []);
      r.passi.forEach((q, j) => { arr[j] ??= { kg: q.kg, rip: q.rip, fatta: false }; });
      arr[k] = { kg: passo.kg, rip: passo.rip, fatta: fare };
    });
    s.aptica.vibra('tap', 'tocco');
    if (fare) {
      const n = r.passi.length, dopo = r.passi[k + 1];
      if (dopo) {
        s.motore.avvia({ sec: RAMPA_REC_TRA_PASSI_S, label: 'Rampa · ' + ex.nome, tipo: 'rampa', cavallo: false, annuncio: annuncioRampa(k + 1, n, dopo) });
      } else if (ex.rec > 0) {
        s.motore.avvia({ sec: ex.rec, label: 'Rampa finita · si parte', tipo: 'rampa', cavallo: false });
      }
      s.avvisoPerso.chiudi();
    }
    gesto(s);
    return p;
  },

  /** INV-139, N-03: scrive solo gym_voce (mai la seduta), conferma parlata, ridisegno del pannello. */
  livelloVoce(s, l) {
    s.voce.sblocca();
    s.voce.impostaLivello(l, s.allenamento.sedutaInCorso()?.id ?? null);
    s.aptica.vibra('tap', 'tocco');
    if (l !== 'off') s.voce.parla(l === 'bassa' ? 'Voce bassa' : 'Voce media', l);
    s.router.invalida('ui');
  },

  /** INV-139: «Vai! {frase prossima}» o la frase d'esempio, al livello corrente (bassa se off). */
  provaVoce(s) {
    s.voce.sblocca();
    s.aptica.vibra('tap', 'tocco');
    const cur = s.voce.livello();
    s.voce.parla('Vai! ' + (s.allenamento.fraseProssima() || 'Hack squat, serie 1, 10 per lato, 6'), cur === 'off' ? 'bassa' : cur);
  },

  /** bp-2 §7.1: Seduta · Timer · Off (gym_schermo_v1); impostaModalita rivaluta il lock nel gesto. */
  modalitaSchermo(s, m) {
    s.aptica.vibra('tap', 'tocco');
    s.schermo.tocco();
    s.schermo.impostaModalita(m);
    s.router.invalida('ui');
  },
};
