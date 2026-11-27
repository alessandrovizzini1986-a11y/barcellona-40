/* Migrazioni v1 → v3 → v4 e v2 → v3 (bp-1 §5.2–5.5). Pure, deterministiche, idempotenti: niente orari né casualità,
   l'input non si tocca, ogni campo sconosciuto sopravvive. Le sole trasformazioni ammesse sono quelle di bp-1 §5.4:
   tutto il resto è vietato. Il risultato va poi validato (valida.ts) e bonificato (bonifica.ts). */
import type { CatalogoMinimo, DatoRT, Serie, SessioneLike, TipoFormato } from '../types.ts';
import { schedaDiSessione, settimanaDi } from '../catalogo/calendario.ts';
import { eBooleano, eDataISO, eIntero, eRecord, eTestoNonVuoto, uguali } from './guardie.ts';
import { aggiungiScartato } from './valida.ts';

export interface EsitoMigrazione { stato: Record<string, unknown>; daVersione: 1 | 2 | 3 | 4; registro: string[] }

function versioneDi(tipo: TipoFormato): 1 | 2 | 3 | 4 {
  switch (tipo) {
    case 'bozza-v1': return 1;
    case 'stato-v2': case 'archivio-v2': return 2;
    case 'stato-v3': return 3;
    case 'stato-v4': case 'backup-v4': case 'archivio-v4': return 4;
    case 'busta': case 'salvagente':
      throw new Error('migraAV4: «' + tipo + '» va aperto prima (busta da decifrare, salvagente da scegliere)');
  }
}

/** Mette `v` in out.legacy[k] senza sovrascrivere nulla (k~2, k~3…). */
function aggiungiLegacy(out: Record<string, unknown>, k: string, v: unknown): void {
  const l: Record<string, unknown> = eRecord(out.legacy) ? { ...out.legacy } : out.legacy === undefined ? {} : { legacy: out.legacy };
  let kk = k;
  for (let n = 2; Object.hasOwn(l, kk); n++) kk = k + '~' + String(n);
  l[kk] = v;
  out.legacy = l;
}

/** Default di radice di r.1607–1611; i valori non validi vanno in legacy invece di sparire. */
function normalizzaRadiceV3(out: Record<string, unknown>, reg: string[]): void {
  if (!Array.isArray(out.luoghi)) {
    if (out.luoghi !== undefined) {
      aggiungiLegacy(out, 'luoghi', out.luoghi);
      reg.push('Elenco delle palestre illeggibile: spostato in legacy.');
    }
    out.luoghi = [];
  }
  if (!eRecord(out.pref)) {
    if (out.pref !== undefined && out.pref !== null) aggiungiLegacy(out, 'pref', out.pref);
    out.pref = { geo: null };
  }
  if (!eRecord(out.note)) {
    if (out.note !== undefined && out.note !== null) aggiungiLegacy(out, 'note', out.note);
    out.note = {};
  }
  if (typeof out.resoconto !== 'string') {
    if (out.resoconto !== undefined && out.resoconto !== null) aggiungiLegacy(out, 'resoconto', out.resoconto);
    out.resoconto = '';
  }
}

/** `resoconto` (v3) dentro `resoconti['1']` come resocontoDi (r.2023), o in legacy.resocontoV3 se in conflitto. */
function unificaResoconto(out: Record<string, unknown>, resoconto: unknown): void {
  let resoconti: Record<string, unknown> = {};
  if (eRecord(out.resoconti)) resoconti = { ...out.resoconti };
  else if (out.resoconti !== undefined) aggiungiLegacy(out, 'resoconti', out.resoconti);
  if (typeof resoconto === 'string' && resoconto !== '') {
    if (resoconti['1'] == null) resoconti['1'] = resoconto;
    else if (resoconti['1'] !== resoconto) aggiungiLegacy(out, 'resocontoV3', resoconto);
  }
  out.resoconti = resoconti;
}

/** Sostituisce la migrazione con perdita di r.1603: id deterministico, giorno 'A' solo dove manca, il resto resta. */
function passoV1aV3(x: Record<string, unknown>, reg: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...x, v: 3 };
  delete out.sessioni;
  delete out.scheda;
  normalizzaRadiceV3(out, reg);
  if (x.scheda !== undefined) aggiungiLegacy(out, 'schedaV1', x.scheda);   // era un dato dell'utente
  if (!Array.isArray(x.sessioni)) return out;
  out.sessioni = (x.sessioni as unknown[]).map((s, i) => {
    if (!eRecord(s)) return s;                                          // finirà in quarantena
    const id = eTestoNonVuoto(s.id) ? s.id : 'v1-' + (typeof s.data === 'string' ? s.data : 'senzadata') + '-' + String(i);
    if (!eTestoNonVuoto(s.id)) reg.push(`Seduta senza id in posizione ${String(i)}: assegnato ${id}.`);
    const giorno = eTestoNonVuoto(s.giorno) ? s.giorno : 'A';
    if (!eTestoNonVuoto(s.giorno)) reg.push(`Seduta ${id}: giorno mancante, assegnato A come faceva la 1.0.`);
    const r: Record<string, unknown> = { ...s, id, giorno, chiusa: Boolean(s.chiusa) };   // !!s.chiusa come r.1603 e bp-1 §5.3
    if (s.chiusa !== undefined && !eBooleano(s.chiusa)) aggiungiScartato(r, 'chiusa', s.chiusa);
    if (!eRecord(s.esercizi)) {
      r.esercizi = {};
      if (s.esercizi !== undefined) aggiungiScartato(r, 'esercizi', s.esercizi);
    }
    if (s.id !== undefined && !eTestoNonVuoto(s.id)) aggiungiScartato(r, 'id', s.id);
    if (s.giorno !== undefined && !eTestoNonVuoto(s.giorno)) aggiungiScartato(r, 'giorno', s.giorno);
    return r;
  });
  return out;
}

/** stato-v2: la scheda era un dato modificabile (r.2258) → legacy.schedaV2; archivio-v2: calcolata (r.1801) → via. */
function passoV2aV3(x: Record<string, unknown>, tipo: TipoFormato, reg: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...x, v: 3 };
  delete out.scheda;
  normalizzaRadiceV3(out, reg);
  if (x.scheda !== undefined) {
    if (tipo === 'stato-v2') aggiungiLegacy(out, 'schedaV2', x.scheda);
    else reg.push('Tolta la scheda calcolata dell\'archivio: si ricalcola dal codice.');
  }
  return out;
}

/** Forma minima per schedaDiSessione: tollera una seduta ancora da validare. */
function perCalendario(s: Record<string, unknown>): SessioneLike {
  const esercizi: Record<string, Serie[]> = {};
  if (eRecord(s.esercizi)) {
    for (const [k, v] of Object.entries(s.esercizi)) if (Array.isArray(v)) esercizi[k] = v.filter(eRecord) as unknown as Serie[];
  }
  const out: { data: string; esercizi: Record<string, Serie[]>; rt?: Record<string, DatoRT> } = {
    data: typeof s.data === 'string' ? s.data : '', esercizi,
  };
  if (eRecord(s.rt)) out.rt = s.rt as Record<string, DatoRT>;
  return out;
}

function completaSessioneV4(s: Record<string, unknown>, cat: CatalogoMinimo, reg: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...s };
  const nome = typeof s.id === 'string' ? s.id : '(senza id)';
  if (!eIntero(out.scheda) || !cat.schedaPerId(out.scheda)) {
    const prima = out.scheda;
    const dedotta = schedaDiSessione(perCalendario(out), cat);
    out.scheda = dedotta;
    if (prima !== undefined) aggiungiScartato(out, 'scheda', prima);
    reg.push(`Seduta ${nome}: scheda ${String(dedotta)} dedotta dagli esercizi.`);
  }
  const sc = cat.schedaPerId(out.scheda as number);
  if (!eIntero(out.settimana)) {
    const prima = out.settimana;
    const w = eDataISO(out.data) && sc ? settimanaDi(out.data, sc) : 1;
    out.settimana = w;
    if (prima !== undefined && prima !== null) aggiungiScartato(out, 'settimana', prima);
    reg.push(`Seduta ${nome}: settimana ${String(w)} calcolata dalla data.`);
  } else if (eDataISO(out.data) && sc) {
    // bp-1 §5.3: la settimana registrata non si ricalcola mai (è quella che il trainer ha già visto)
    const w = settimanaDi(out.data, sc);
    if (w !== out.settimana) reg.push(`Seduta ${nome}: settimana ${String(out.settimana)} diversa da quella della data (${String(w)}): lasciata com'è.`);
  }
  if (out.inizio === undefined) out.inizio = null;
  if (out.fine === undefined) out.fine = null;
  return out;
}

function passoV3aV4(x: Record<string, unknown>, cat: CatalogoMinimo, reg: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...x };
  normalizzaRadiceV3(out, reg);                     // idempotente: per dati già buoni non fa nulla
  const calcolata = out.scheda, resoconto = out.resoconto;
  delete out.scheda;                                 // calcolata dal codice (r.1612, r.1620)
  delete out.resoconto;
  delete out._ironhorse;                             // marca del mirror, non un dato
  out.v = 4;
  unificaResoconto(out, resoconto);
  if (!Array.isArray(out.quarantena)) {
    if (out.quarantena !== undefined) aggiungiLegacy(out, 'quarantena', out.quarantena);
    out.quarantena = [];
  }
  if (Array.isArray(out.sessioni)) {
    out.sessioni = (out.sessioni as unknown[]).map((s) => (eRecord(s) ? completaSessioneV4(s, cat, reg) : s));
  }
  if (calcolata !== undefined) reg.push('Tolta la scheda calcolata salvata nei dati: si ricalcola dal codice.');
  return out;
}

/** BackupV4 e ArchivioV4: via le chiavi della busta di file (bp-1 §14), il resto è uno stato v4. */
function togliBustaFile(x: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...x };
  const resoconto = out.resoconto;
  for (const k of ['formato', 'esportatoIl', 'app', 'aggiornato', 'scheda', 'resoconto']) delete out[k];
  if (typeof resoconto === 'string' && resoconto !== '') unificaResoconto(out, resoconto);
  out.v = 4;
  return out;
}

/** bp-1 §5.4: id ripetuto → identiche: una sola; diverse: la seconda diventa id~2 con idOriginale. */
function deduplicaId(sessioni: unknown[], reg: string[]): unknown[] {
  const tutti = new Set<string>();
  for (const s of sessioni) if (eRecord(s) && typeof s.id === 'string') tutti.add(s.id);
  const visti = new Map<string, Record<string, unknown>>();
  const out: unknown[] = [];
  for (const s of sessioni) {
    if (!eRecord(s) || typeof s.id !== 'string') { out.push(s); continue; }
    const prima = visti.get(s.id);
    if (!prima) { visti.set(s.id, s); out.push(s); continue; }
    if (uguali(prima, s)) { reg.push(`Seduta ${s.id} ripetuta identica: tenuta una volta sola.`); continue; }
    let n = 2;
    while (tutti.has(s.id + '~' + String(n))) n++;
    const nuovo = s.id + '~' + String(n);
    tutti.add(nuovo);
    const c: Record<string, unknown> = { ...s, id: nuovo, idOriginale: s.id };
    visti.set(nuovo, c);
    out.push(c);
    reg.push(`Seduta ${s.id} ripetuta con contenuto diverso: la seconda diventa ${nuovo}.`);
  }
  return out;
}

/** Pura e deterministica: niente Date.now(), niente Math.random(), non tocca l'input. */
export function migraAV4(grezzo: Record<string, unknown>, tipo: TipoFormato, cat: CatalogoMinimo): EsitoMigrazione {
  const reg: string[] = [];
  const daVersione = versioneDi(tipo);
  let x: Record<string, unknown> = structuredClone(grezzo);
  if (tipo === 'backup-v4' || tipo === 'archivio-v4') x = togliBustaFile(x);
  if (daVersione === 1) x = passoV1aV3(x, reg);
  if (daVersione === 2) x = passoV2aV3(x, tipo, reg);
  if (daVersione <= 3) x = passoV3aV4(x, cat, reg);
  if (Array.isArray(x.sessioni)) x.sessioni = deduplicaId(x.sessioni, reg);
  return { stato: x, daVersione, registro: reg };
}
