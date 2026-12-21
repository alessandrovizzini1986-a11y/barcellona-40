/* Pipeline di import unica (bp-1 §13, N-07): file in chiaro, file cifrato, archivio del sito, snapshot, copie legacy,
   mirror, salvagente. prepara (lettura, formato, busta, migrazione, validazione, bonifica) → pianifica → descrivi →
   (conferma della UI) → archivio.sostituisci(applicaPiano(…)). Tutto puro tranne la decifratura, iniettata (P06). */
import type {
  BustaCifrataV1, CatalogoMinimo, CodiceRifiuto, ContenutoBusta, DescrizionePiano, EpochMs, EsitoPrepara, Luogo, ModoImport,
  Piano, Preparato, Sessione, Sorgente, Stato, TipoFormato, VoceQuarantena,
} from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { contaChiuse } from './anello.ts';
import { ricalcolaSettimane } from '../catalogo/calendario.ts';
import { bonifica, ordinaSessioni, segnali, sessioneInCorso } from './bonifica.ts';
import { fnv1a } from './firma.ts';
import { riconosciFormato } from './formati.ts';
import { eRecord, uguali } from './guardie.ts';
import { migraAV4 } from './migrazioni.ts';
import { CAMPI_PUBBLICI, proiettaSeduta } from './proiezione.ts';
import { formattaProblemi, validaStato } from './valida.ts';

export interface DipImport {
  cat: CatalogoMinimo; adesso: EpochMs; passphrase?: string;
  /** Fornita da condivisione/ (P06): leggiBusta + decifra; lancia un Error con proprietà `codice: CodiceErroreCifratura`. */
  decifra: (busta: unknown, passphrase: string) => Promise<string>;
}

const TITOLI: Readonly<Record<CodiceRifiuto, string>> = {
  'troppo-grande': 'File troppo grande',
  json: 'File non leggibile',
  'non-oggetto': 'File non valido',
  futuro: 'Versione più nuova',
  sconosciuto: 'Non è un backup di IronHorse',
  'busta-annidata': 'File cifrato non valido',
  'busta-non-valida': 'File cifrato danneggiato',
  parametri: 'File cifrato anomalo',
  'crypto-assente': 'Decifratura non disponibile',
  fatale: 'Dati non leggibili',
};

const rifiuto = (codice: CodiceRifiuto, righe: string[]): EsitoPrepara => ({ esito: 'rifiutato', codice, titolo: TITOLI[codice], righe });
const messaggio = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Etichetta della sorgente per la quarantena e il registro. */
function etichetta(src: Sorgente): string {
  switch (src.tipo) {
    case 'file': return 'file ' + src.nome;
    case 'sito': return 'sito';
    case 'snapshot': return 'copia di sicurezza ' + String(src.slot);
    case 'legacy': return src.chiave;
    case 'mirror': return 'gym_v1';
  }
}

const ARCHIVI: readonly TipoFormato[] = ['archivio-v2', 'archivio-v4'];
const RADICE_V4: readonly string[] = ['v', 'sessioni', 'luoghi', 'pref', 'note', 'resoconti', 'quarantena', 'legacy'];

/** Archivi (v2/v4), salvagente e sorgenti 'sito', 'legacy', 'mirror' sono sempre 'unisci' (bp-1 §13.1). */
export function modoAmmesso(tipo: TipoFormato, sorgente: Sorgente['tipo'], richiesto: ModoImport): ModoImport {
  if (ARCHIVI.includes(tipo) || tipo === 'salvagente') return 'unisci';
  if (sorgente === 'sito' || sorgente === 'legacy' || sorgente === 'mirror') return 'unisci';
  return richiesto;
}

interface OpzPronto { tipoRiportato?: TipoFormato; contenutoBusta?: ContenutoBusta; righe?: string[] }

/** Passi 5–8 di bp-1 §13.2: migrazione, validazione, bonifica, ordine. */
function pronto(src: Sorgente, tipo: TipoFormato, grezzo: Record<string, unknown>, d: DipImport, o: OpzPronto = {}): EsitoPrepara {
  const registro: string[] = [...(o.righe ?? [])], avvisi: string[] = [];
  const m = migraAV4(grezzo, tipo, d.cat);
  registro.push(...m.registro);
  const v = validaStato(m.stato, etichetta(src));
  if (!v.stato) return rifiuto('fatale', formattaProblemi(v.fatali).split('\n'));
  if (v.quarantenate) {
    const nuove = v.stato.quarantena.slice(-v.quarantenate);
    const sedute = nuove.filter((q) => q.tipo === 'sessione').length, luoghi = nuove.length - sedute;
    if (sedute) avvisi.push(sedute === 1 ? '1 seduta non leggibile messa da parte.' : String(sedute) + ' sedute non leggibili messe da parte.');
    if (luoghi) avvisi.push(luoghi === 1 ? '1 palestra non leggibile messa da parte.' : String(luoghi) + ' palestre non leggibili messe da parte.');
  }
  for (const a of v.avvisi) registro.push(a.percorso ? a.percorso + ': ' + a.messaggio : a.messaggio);
  const b = bonifica(v.stato, d.adesso);
  // 21/12: le sedute dalla Scheda 3 prendono la settimana del programma (le settimane saltate non contano)
  const riallineate = ricalcolaSettimane(b.stato.sessioni, d.cat);
  if (riallineate) registro.push(String(riallineate) + (riallineate === 1 ? ' seduta riportata' : ' sedute riportate') + ' alla settimana del programma (settimane saltate).');
  if (b.rimosse.length) registro.push('Tolte ' + String(b.rimosse.length) + ' sedute vuote mai usate: ' + b.rimosse.map((r) => r.id).join(', ') + '.');
  if (b.bozze.length) registro.push(String(b.bozze.length) + ' bozze con valori scritti ma non spuntati: restano da sistemare.');
  if (b.dimenticate.length) registro.push(String(b.dimenticate.length) + ' sedute con serie fatte mai chiuse: restano da sistemare.');
  // bp-1 §13.2 punto 9: in 'unisci' i campi sconosciuti in radice (metadati del file, es. aggiornato) non si copiano
  const ignoti = Object.keys(b.stato).filter((k) => !RADICE_V4.includes(k));
  if (ignoti.length) registro.push('Campi in radice del file che un\'unione non porta: ' + ignoti.join(', ') + '.');
  const tipoFinale = o.tipoRiportato ?? tipo;
  const archivio = ARCHIVI.includes(tipo);
  const contenuto: Preparato['contenuto'] = src.tipo === 'snapshot' || src.tipo === 'mirror' || src.tipo === 'legacy'
    ? 'stato' : archivio ? 'archivio' : 'backup';
  if (o.contenutoBusta && o.contenutoBusta !== (archivio ? 'archivio' : 'backup')) {
    avvisi.push('Il file cifrato dichiarava «' + o.contenutoBusta + '» ma contiene ' + (archivio ? 'un archivio pubblicato' : 'un backup') + '.');
  }
  if (archivio) avvisi.push('È un archivio pubblicato (solo sedute chiuse): lo unisco ai dati del telefono, non li sostituisce.');
  const aggiornato = archivio && typeof grezzo.aggiornato === 'string' ? grezzo.aggiornato : null;
  const stato: Stato = { ...b.stato, sessioni: ordinaSessioni(b.stato.sessioni) };
  return { esito: 'pronto', preparato: { sorgente: src, tipo: tipoFinale, contenuto, stato, aggiornato, avvisi, registro } };
}

function codiceDi(e: unknown): string {
  return typeof e === 'object' && e !== null && typeof (e as { codice?: unknown }).codice === 'string' ? (e as { codice: string }).codice : '';
}

/** Passo 4 di bp-1 §13.2: senza passphrase → serve-passphrase; errata → serve-passphrase con errata; il resto rifiuta. */
async function apriBusta(src: Sorgente, busta: BustaCifrataV1, d: DipImport, pass: string | undefined): Promise<EsitoPrepara> {
  const ritenta = (p: string): Promise<EsitoPrepara> => apriBusta(src, busta, d, p);
  if (pass === undefined) return { esito: 'serve-passphrase', busta, errata: false, ritenta };
  let testo: string;
  try {
    testo = await d.decifra(busta, pass);
  } catch (e) {
    const codice = codiceDi(e);
    if (codice === 'passphrase-errata') return { esito: 'serve-passphrase', busta, errata: true, ritenta };
    if (codice === 'passphrase-vuota') return { esito: 'serve-passphrase', busta, errata: false, ritenta };
    if (codice === 'versione-futura') return rifiuto('futuro', [messaggio(e)]);
    if (codice === 'parametri-fuori-limite') return rifiuto('parametri', [messaggio(e)]);
    if (codice === 'crypto-assente') return rifiuto('crypto-assente', [messaggio(e)]);
    return rifiuto('busta-non-valida', [messaggio(e)]);
  }
  const contenuto: ContenutoBusta | undefined = busta.contenuto === 'archivio' || busta.contenuto === 'backup' ? busta.contenuto : undefined;
  return daTesto(src, testo, d, true, contenuto);
}

/** bp-5 §7.3: sorgente legacy multipla; si sceglie lo stato con più sedute chiuse fra idb.stato, snapshot, gym_v1,
 *  gym_v1_bak, palestra_dati_v1 (a parità, il primo di quest'ordine). */
function daSalvagente(src: Sorgente, s: Record<string, unknown>, d: DipImport): EsitoPrepara {
  const candidati: { nome: string; x: unknown }[] = [];
  if (eRecord(s.idb)) {
    if (s.idb.stato !== undefined) candidati.push({ nome: 'IndexedDB', x: s.idb.stato });
    if (Array.isArray(s.idb.snapshot)) {
      s.idb.snapshot.forEach((sn: unknown, i) => {
        if (eRecord(sn)) candidati.push({ nome: 'copia di sicurezza ' + String(eRecord(sn) && typeof sn.slot === 'number' ? sn.slot : i), x: sn.stato });
      });
    }
  }
  if (eRecord(s.localStorage)) {
    for (const k of ['gym_v1', 'gym_v1_bak', 'palestra_dati_v1']) {
      const t = s.localStorage[k];
      if (typeof t !== 'string') continue;
      try {
        candidati.push({ nome: k, x: JSON.parse(t) as unknown });
      } catch (e) {
        candidati.push({ nome: k + ' (illeggibile: ' + messaggio(e) + ')', x: null });
      }
    }
  }
  let scelto: { nome: string; tipo: TipoFormato; grezzo: Record<string, unknown>; chiuse: number } | null = null;
  const righe: string[] = [];
  for (const c of candidati) {
    const r = riconosciFormato(c.x);
    if (!r.ok || r.tipo === 'busta' || r.tipo === 'salvagente') { righe.push('Salvagente: ' + c.nome + ' scartato.'); continue; }
    const v = validaStato(migraAV4(r.grezzo, r.tipo, d.cat).stato, 'salvagente');
    if (!v.stato) { righe.push('Salvagente: ' + c.nome + ' scartato (' + (v.fatali[0]?.messaggio ?? 'illeggibile') + ').'); continue; }
    const chiuse = contaChiuse(v.stato).chiuse;
    if (!scelto || chiuse > scelto.chiuse) scelto = { nome: c.nome, tipo: r.tipo, grezzo: r.grezzo, chiuse };
  }
  if (!scelto) return rifiuto('fatale', ['Il salvagente non contiene dati leggibili.', ...righe]);
  righe.push('Salvagente: uso ' + scelto.nome + ' (' + String(scelto.chiuse) + ' sedute chiuse).');
  return pronto(src, scelto.tipo, scelto.grezzo, d, { tipoRiportato: 'salvagente', righe });
}

async function daOggetto(src: Sorgente, x: unknown, d: DipImport, dentroBusta: boolean, contenutoBusta?: ContenutoBusta): Promise<EsitoPrepara> {
  const r = riconosciFormato(x);
  if (!r.ok) return rifiuto(r.motivo, [r.messaggio]);
  if (r.tipo === 'busta') {
    if (dentroBusta) return rifiuto('busta-annidata', ['Il file cifrato ne contiene un altro: non lo apro.']);
    return apriBusta(src, r.grezzo as unknown as BustaCifrataV1, d, d.passphrase);
  }
  if (r.tipo === 'salvagente') return daSalvagente(src, r.grezzo, d);
  return pronto(src, r.tipo, r.grezzo, d, contenutoBusta ? { contenutoBusta } : {});
}

function daTesto(src: Sorgente, testo: string, d: DipImport, dentroBusta: boolean, contenutoBusta?: ContenutoBusta): Promise<EsitoPrepara> {
  if (testo.length > COSTANTI.limiteFileByte) {
    return Promise.resolve(rifiuto('troppo-grande', ['Il file è troppo grande per essere un backup di IronHorse.']));
  }
  let x: unknown;
  try {
    x = JSON.parse(testo) as unknown;
  } catch (e) {
    return Promise.resolve(rifiuto('json', ['Il file non è un JSON valido: ' + messaggio(e) + '.']));
  }
  return daOggetto(src, x, d, dentroBusta, contenutoBusta);
}

export function preparaImport(src: Sorgente, d: DipImport): Promise<EsitoPrepara> {
  if (src.tipo === 'snapshot') return daOggetto(src, src.stato, d, false);
  return daTesto(src, src.testo, d, false);
}

const serieFatte = (s: Readonly<Sessione>): number => segnali(s).fatte;
const PUBBLICI: readonly string[] = CAMPI_PUBBLICI;

/** Uguale al file anche quando il file è un archivio pubblicato (D-49, C-26): se l'entrante ha solo campi pubblici,
 *  conta la proiezione della locale (ancora, chiusaIl, rampa, warmOpen, scartati non si pubblicano mai). */
const invariata = (l: Readonly<Sessione>, e: Readonly<Sessione>): boolean =>
  uguali(l, e) || (Object.keys(e).every((k) => PUBBLICI.includes(k)) && uguali(proiettaSeduta(l), e));

/** bp-1 §13.2 punto 9: una chiusa contro una aperta → la chiusa; altrimenti più serie fatte, poi (fine ?? inizio) più
 *  recente, poi la locale. */
function scegliVersione(locale: Readonly<Sessione>, entrante: Readonly<Sessione>): 'locale' | 'entrante' {
  if (locale.chiusa !== entrante.chiusa) return locale.chiusa ? 'locale' : 'entrante';
  const fl = serieFatte(locale), fe = serieFatte(entrante);
  if (fl !== fe) return fl > fe ? 'locale' : 'entrante';
  const tl = locale.fine ?? locale.inizio ?? -Infinity, te = entrante.fine ?? entrante.inizio ?? -Infinity;
  return te > tl ? 'entrante' : 'locale';
}

export function pianificaImport(corrente: Readonly<Stato>, entrante: Readonly<Stato>, modo: ModoImport, adesso: EpochMs): Piano {
  const inCorso = sessioneInCorso(corrente, adesso);
  const tutelata = inCorso?.id ?? null;
  const loc = new Map(corrente.sessioni.map((s) => [s.id, s]));
  const ids = new Set(entrante.sessioni.map((s) => s.id));
  const aggiunte: string[] = [], sostituite: string[] = [], tenuteLocali: string[] = [], invariate: string[] = [], rimosse: string[] = [];
  for (const e of entrante.sessioni) {
    const l = loc.get(e.id);
    if (!l) aggiunte.push(e.id);
    else if (invariata(l, e)) invariate.push(e.id);
    else if (e.id === tutelata) tenuteLocali.push(e.id);           // la seduta in corso non si sostituisce mai
    else if (modo === 'sostituisci') sostituite.push(e.id);
    else (scegliVersione(l, e) === 'locale' ? tenuteLocali : sostituite).push(e.id);
  }
  if (modo === 'sostituisci') for (const l of corrente.sessioni) if (!ids.has(l.id) && l.id !== tutelata) rimosse.push(l.id);
  const avvisi: string[] = [];
  if (inCorso) avvisi.push(`La seduta in corso (Giorno ${inCorso.giorno}, ${String(serieFatte(inCorso))} serie) resta com'è.`);
  const piano: Piano = {
    modo, aggiunte, sostituite, tenuteLocali, invariate, rimosse, tutelata,
    chiusePrima: contaChiuse(corrente).chiuse, chiuseDopo: 0, calo: false, haModifiche: false, avvisi,
  };
  const dopo = applicaPiano(corrente, entrante, piano);
  piano.chiuseDopo = contaChiuse(dopo).chiuse;
  piano.calo = piano.chiuseDopo < piano.chiusePrima;
  piano.haModifiche = !uguali(dopo, corrente);
  return piano;
}

const firmaQuarantena = (q: VoceQuarantena): string => fnv1a(JSON.stringify(q));

/** Pura. Luoghi uniti per id (il locale vince, completato con le coordinate dell'entrante); pref del telefono;
 *  resoconti: vince il testo locale non vuoto; note: unione, vince il locale; quarantena: unione senza doppioni; campi
 *  sconosciuti della radice entrante tenuti solo in 'sostituisci'. */
export function applicaPiano(corrente: Readonly<Stato>, entrante: Readonly<Stato>, piano: Piano): Stato {
  const ent = new Map(entrante.sessioni.map((s) => [s.id, s]));
  const loc = new Map(corrente.sessioni.map((s) => [s.id, s]));
  const sostituite = new Set(piano.sostituite), aggiunte = new Set(piano.aggiunte), rimosse = new Set(piano.rimosse);
  const tenute = new Set([...piano.tenuteLocali, ...piano.invariate]);
  let sessioni: Sessione[];
  if (piano.modo === 'unisci') {
    sessioni = corrente.sessioni.filter((s) => !rimosse.has(s.id)).map((s) => (sostituite.has(s.id) ? ent.get(s.id) ?? s : s));
    for (const s of entrante.sessioni) if (aggiunte.has(s.id) && !loc.has(s.id)) sessioni.push(s);
  } else {
    sessioni = entrante.sessioni.map((s) => (tenute.has(s.id) ? loc.get(s.id) ?? s : s));
    if (piano.tutelata !== null && !ent.has(piano.tutelata)) {
      const t = loc.get(piano.tutelata);
      if (t) sessioni.push(t);
    }
  }

  const perId = new Map(entrante.luoghi.map((l) => [l.id, l]));
  const luoghi: Luogo[] = corrente.luoghi.map((l) => {
    const e = perId.get(l.id);
    if (e && (l.lat === undefined || l.lng === undefined) && e.lat !== undefined && e.lng !== undefined) return { ...l, lat: e.lat, lng: e.lng };
    return l;
  });
  const idLuoghi = new Set(corrente.luoghi.map((l) => l.id));
  for (const l of entrante.luoghi) if (!idLuoghi.has(l.id)) { luoghi.push(l); idLuoghi.add(l.id); }

  const resoconti: Record<string, string> = { ...entrante.resoconti };
  for (const [k, v] of Object.entries(corrente.resoconti)) if (v.trim() !== '' || !Object.hasOwn(resoconti, k)) resoconti[k] = v;

  const quarantena = [...corrente.quarantena];
  const firme = new Set(quarantena.map(firmaQuarantena));
  for (const q of entrante.quarantena) {
    const f = firmaQuarantena(q);
    if (!firme.has(f)) { quarantena.push(q); firme.add(f); }
  }

  const base: Record<string, unknown> = piano.modo === 'unisci' ? { ...corrente } : { ...entrante };
  const out: Record<string, unknown> = {
    ...base, v: 4, sessioni: ordinaSessioni(sessioni), luoghi, pref: corrente.pref,
    note: { ...entrante.note, ...corrente.note }, resoconti, quarantena,
  };
  if (corrente.legacy !== undefined || entrante.legacy !== undefined) out.legacy = { ...entrante.legacy, ...corrente.legacy };
  return out as unknown as Stato;
}

const conta = (n: number, uno: string, molti: string): string => (n === 1 ? '1 ' + uno : String(n) + ' ' + molti);

/** Conferma obbligatoria per sostituisci, calo, sedute tenute o rimosse; un piano che non cambia nulla non chiede niente. */
export function descriviPiano(p: Piano): DescrizionePiano {
  const tenute = p.tenuteLocali.filter((id) => id !== p.tutelata).length;
  const rigaTenute = conta(tenute, 'seduta diversa dal file: tengo quella del telefono.', 'sedute diverse dal file: tengo quelle del telefono.');
  if (!p.haModifiche) {
    const righe = ['I dati del telefono contengono già tutto quello che c\'è nel file.'];
    if (tenute) righe.push(rigaTenute);
    return { titolo: 'Niente di nuovo', righe: [...righe, ...p.avvisi], serveConferma: false, pericoloso: false };
  }
  const righe = [`Dal file: ${conta(p.aggiunte.length, 'seduta nuova', 'sedute nuove')}, ${conta(p.sostituite.length, 'aggiornata', 'aggiornate')}, ${conta(p.invariate.length, 'già presente', 'già presenti')}.`];
  if (tenute) righe.push(rigaTenute);
  if (p.rimosse.length) righe.push(conta(p.rimosse.length, 'seduta del telefono non è nel file: verrà tolta.', 'sedute del telefono non sono nel file: verranno tolte.'));
  righe.push(...p.avvisi);
  if (p.calo) righe.push(`Attenzione: dopo l'import avresti ${String(p.chiuseDopo)} sedute chiuse invece di ${String(p.chiusePrima)}. Prima faccio una copia di sicurezza.`);
  return {
    titolo: p.modo === 'sostituisci' ? 'Sostituisco i dati del telefono' : 'Unisco ai dati del telefono',
    righe,
    serveConferma: p.modo === 'sostituisci' || p.calo || p.tenuteLocali.length > 0 || p.rimosse.length > 0,
    pericoloso: p.calo || p.rimosse.length > 0,
  };
}
