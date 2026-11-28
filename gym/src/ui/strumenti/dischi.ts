/* Calcolatore dischi: disegno SVG e foglio (contratto §3.11, bp-3 §10.4–§10.5, C-38). Si apre dal tasto 🧮 del
   tastierino, sopra il cassetto (.sheet.alto = --z-foglio-alto). Il foglio non scrive MAI la serie: «Usa …» passa il
   valore al tastierino (usa), che lo salva. Scrive solo le preferenze (pref.dischi), con
   s.esegui('dischi.inventario' | 'dischi.attrezzo', () => archivio.modifica('pref', …)); aprirlo non scrive nulla.
   Colori solo dalle classi (token --d25 …, test di P07): nessun colore nel markup. */
import type { EsercizioPiatto, IdAttrezzoDischi, PrefDischi, Servizi } from '../../types.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { $, delega, esc, grezzo } from '../dom.ts';
import { fmtNum } from '../formato.ts';
import { testo } from '../testi.ts';
import {
  ATTREZZI, INVENTARIO_INIZIALE, TAGLI, calcolaDischi, latoDaValore, notazioneDi, pesoDaDischi, totaleSollevato,
  valoreDaLato, attrezzoPredefinito, type ColoreDisco, type Notazione,
} from './dischi-logica.ts';

const CLASSE: Readonly<Record<ColoreDisco, string>> = {
  rosso: 'd25', blu: 'd20', giallo: 'd15', verde: 'd10', bianco: 'd5', nero: 'd2-5', cromo: 'dcromo',
};
const taglio = (kg: number): (typeof TAGLI)[number] | undefined => TAGLI.find((t) => t.kg === kg);
const classeDi = (kg: number): string => CLASSE[taglio(kg)?.colore ?? 'cromo'];

/** Un solo lato, come StrongLifts (bp-3 §10.4): asta interna, collare, manicotto; dischi dal più pesante verso
 *  l'esterno, altezza = diametro × 0,28, larghezza = max(9, spessore × 0,62), 2 px fra i dischi, scalati se non
 *  entrano. Etichetta ruotata solo se il disco è largo ≥ 11 e alto ≥ 40 (25, 20, 15, 10). */
export function disegnoBilanciere(dischi: readonly number[], opz?: { larghezza?: number }): string {
  const W = 320, H = 150, CY = 72, X0 = 46, SPAZIO = W - X0 - 14, K = 0.28, GAP = 2;
  let ws = dischi.map((kg) => Math.max(9, (taglio(kg)?.spessore ?? 10) * 0.62));
  const tot = ws.reduce((a, b) => a + b + GAP, 0);
  if (tot > SPAZIO) ws = ws.map((w) => (w * SPAZIO) / tot);
  let s = '<rect class="b-asta" x="0" y="' + String(CY - 4) + '" width="' + String(X0 - 8) + '" height="8" rx="2"/>' +
    '<rect class="b-collare" x="' + String(X0 - 8) + '" y="' + String(CY - 16) + '" width="6" height="32" rx="2"/>' +
    '<rect class="b-manicotto" x="' + String(X0 - 2) + '" y="' + String(CY - 7) + '" width="' + String(W - X0) + '" height="14" rx="3"/>';
  let x = X0;
  dischi.forEach((kg, i) => {
    const h = (taglio(kg)?.diametro ?? 100) * K, w = ws[i] ?? 9, cl = classeDi(kg);
    s += '<rect class="disco ' + cl + '" x="' + x.toFixed(1) + '" y="' + (CY - h / 2).toFixed(1) + '" width="' + w.toFixed(1) +
      '" height="' + h.toFixed(1) + '" rx="3"/>';
    if (w >= 11 && h >= 40) {
      const cx = (x + w / 2).toFixed(1);
      s += '<text class="et ' + cl + '" x="' + cx + '" y="' + String(CY) + '" text-anchor="middle" dominant-baseline="central" ' +
        'transform="rotate(-90 ' + cx + ' ' + String(CY) + ')">' + esc(fmtNum(kg)) + '</text>';
    }
    x += w + GAP;
  });
  const etichetta = dischi.length ? 'Per lato: ' + dischi.map((kg) => fmtNum(kg)).join(' più ') + ' chili' : 'Per lato: nessun disco';
  const larghezza = opz?.larghezza === undefined ? '' : ' width="' + String(opz.larghezza) + '"';
  return '<svg class="bilanciere" viewBox="0 0 ' + String(W) + ' ' + String(H) + '"' + larghezza + ' role="img" aria-label="' +
    esc(etichetta) + '">' + s + '</svg>';
}

/** Riga di chip sotto il disegno, sempre (i colori non bastano, bp-3 §10.4): «▪20 · ▪2,5». */
function chipDischi(dischi: readonly number[]): string {
  if (!dischi.length) return '';
  return '<p class="dischi-chip">' + dischi.map((kg) => '<span><i class="q ' + classeDi(kg) + '"></i>' + esc(fmtNum(kg)) + '</span>')
    .join('') + '</p>';
}

/* ───────────── modello del foglio (puro) ───────────── */

export type ModoDischi = 'calcola' | 'componi' | 'inventario';
export interface ModelloDischi {
  ex: EsercizioPiatto;
  notazione: Notazione;
  attrezzo: IdAttrezzoDischi;
  base: number;
  modo: ModoDischi;
  /** valore del display del tastierino, nella notazione dell'esercizio */
  valore: number | null;
  /** pezzi singoli per taglio ('2.5' → 4) */
  inventario: Readonly<Record<string, number>>;
  verificato: boolean;
  /** Componi: coppie scelte per taglio */
  composti: Readonly<Record<string, number>>;
}

const SEG_ATTREZZI: readonly [IdAttrezzoDischi, string][] = [
  ['bilanciere-20', 'Bil. 20'], ['bilanciere-15', 'Bil. 15'], ['asta-ez', 'Asta EZ'], ['macchina', 'Macchina'],
];
const kgTxt = (n: number): string => fmtNum(n) + ' kg';
const coppieDi = (inv: Readonly<Record<string, number>>, kg: number): number => Math.floor(Math.max(0, inv[String(kg)] ?? 0) / 2);

/** Inventario completo (i tagli mancanti dal valore iniziale) e attrezzo scelto per l'esercizio (bp-3 §10.2). */
export function prefDischi(pref: { dischi?: PrefDischi }, ex: EsercizioPiatto): {
  inventario: Record<string, number>; verificato: boolean; attrezzo: IdAttrezzoDischi; base: number;
} {
  const d = pref.dischi;
  const scelto = d?.attrezzi[ex.id];
  const attrezzo = scelto && scelto.tipo in ATTREZZI ? scelto.tipo : attrezzoPredefinito(ex);
  const base = scelto && scelto.tipo === attrezzo && ATTREZZI[attrezzo].baseModificabile ? scelto.base : ATTREZZI[attrezzo].base;
  return { inventario: { ...INVENTARIO_INIZIALE, ...d?.inventario }, verificato: d?.verificato ?? false, attrezzo, base };
}

/** Dischi della modalità Componi, dal più pesante, mai più coppie di quelle possedute. */
export function dischiComposti(m: Pick<ModelloDischi, 'composti' | 'inventario'>): number[] {
  return TAGLI.flatMap((t) => new Array<number>(Math.min(m.composti[String(t.kg)] ?? 0, coppieDi(m.inventario, t.kg))).fill(t.kg));
}

function rigaNotazione(m: ModelloDischi): string {
  const t = m.notazione === 'per-lato' ? testo('dischi.perLato')
    : m.base === 20 ? testo('dischi.totale') : testo('dischi.totale').replace('20', fmtNum(m.base));
  return '<p class="dischi-nota">' + esc(t) + '</p>';
}

function segmentato(azione: string, voci: readonly (readonly [string, string])[], scelto: string, etichetta: string): string {
  return '<div class="dischi-seg" role="radiogroup" aria-label="' + esc(etichetta) + '">' + voci.map(([v, nome]) =>
    '<button role="radio" aria-checked="' + String(v === scelto) + '" class="' + (v === scelto ? 'on' : '') + '" data-a="' + azione +
    '" data-v="' + esc(v) + '">' + esc(nome) + '</button>').join('') + '</div>';
}

function badge(m: ModelloDischi): string {
  return m.verificato ? '' : ' <span class="adpill mid">' + esc(testo('badge.daVerificare')) + '</span>';
}

/** Il nome comune della base nella riga del totale (bp-3 §10.5): «+ asta da 10 kg», mai «asta ez» né «bilanciere 15 kg da 15 kg». */
const NOME_BASE: Readonly<Record<IdAttrezzoDischi, string>> = {
  'bilanciere-20': 'bilanciere', 'bilanciere-15': 'bilanciere', 'asta-ez': 'asta', 'macchina': 'slitta',
};

/** «Totale sollevato: 45 kg + slitta» · «Totale sollevato: 17,5 kg + asta da 10 kg = 27,5 kg» · «Per lato: 22,5 kg». */
function testoTotale(m: ModelloDischi, lato: number): string {
  if (m.notazione === 'totale') return 'Per lato: ' + kgTxt(lato);
  const dischi = 2 * lato;
  if (m.attrezzo === 'macchina' && m.base === 0) return 'Totale sollevato: ' + kgTxt(dischi) + ' + slitta';
  return 'Totale sollevato: ' + kgTxt(dischi) + ' + ' + NOME_BASE[m.attrezzo] + ' da ' + kgTxt(m.base) +
    ' = ' + kgTxt(totaleSollevato(lato, m.base));
}

/** «20 + 2,5 = 22,5 kg per lato» · totale: «20 + 2 × (20 + 2,5) = 65 kg». */
function testoSoluzione(m: ModelloDischi, dischi: readonly number[], lato: number): string {
  const somma = dischi.length ? dischi.map((kg) => fmtNum(kg)).join(' + ') : '0';
  if (m.notazione === 'per-lato') return somma + ' = ' + kgTxt(lato) + ' per lato';
  return fmtNum(m.base) + ' + 2 × (' + somma + ') = ' + kgTxt(valoreDaLato(lato, m.base, m.notazione));
}

const bottoneUsa = (v: number, etichetta: string, pri: boolean): string =>
  '<button class="btn ' + (pri ? 'pri ' : '') + 'dischi-usa" data-a="dischi-usa" data-v="' + String(v) + '">' + esc(etichetta) + '</button>';

function corpoCalcola(m: ModelloDischi): string {
  const lato = latoDaValore(m.valore ?? 0, m.base, m.notazione);
  if (lato < 0) {
    return disegnoBilanciere([]) + '<p class="dischi-avviso" role="status">' +
      esc(testo('dischi.bilancierePesante', { base: fmtNum(m.base) })) + '</p>';
  }
  const r = calcolaDischi(lato, m.inventario);
  if (r.esatto) {
    const l = r.lato ?? 0;
    return disegnoBilanciere(r.dischi) + chipDischi(r.dischi) +
      '<p class="dischi-testo tnum" data-testid="dischi-testo">' + esc(testoSoluzione(m, r.dischi, l)) + '</p>' +
      '<p class="dischi-piccolo">' + esc(testoTotale(m, l)) + '</p>' +
      (r.scartoArrotondamento ? '<p class="dischi-piccolo">Arrotondato al quarto di kg: ' + esc(kgTxt(l)) + ' per lato</p>' : '') +
      bottoneUsa(valoreDaLato(l, m.base, m.notazione), testo('dischi.usa'), true);
  }
  const alt = r.sotto ?? r.sopra;
  return disegnoBilanciere(alt?.dischi ?? []) + chipDischi(alt?.dischi ?? []) +
    '<div class="dischi-avviso" role="status"><p>' + esc(testo('dischi.impossibile', { kg: fmtNum(m.valore ?? 0) })) + '</p>' +
    (alt ? '<p class="dischi-testo tnum" data-testid="dischi-testo">' + esc(testoSoluzione(m, alt.dischi, alt.lato)) + '</p>' : '') +
    '<div class="dischi-alternative">' +
      [r.sotto, r.sopra].map((x) => {
        if (!x) return '';
        const v = valoreDaLato(x.lato, m.base, m.notazione);
        return bottoneUsa(v, 'Usa ' + fmtNum(v), false);
      }).join('') +
    '</div></div>';
}

function corpoComponi(m: ModelloDischi): string {
  const dischi = dischiComposti(m);
  const peso = pesoDaDischi(dischi, m.base, m.notazione);
  const lato = pesoDaDischi(dischi, 0, 'per-lato').valore;
  const righe = TAGLI.filter((t) => coppieDi(m.inventario, t.kg) > 0).map((t) => {
    const n = Math.min(m.composti[String(t.kg)] ?? 0, coppieDi(m.inventario, t.kg)), kg = fmtNum(t.kg);
    return '<div class="dischi-riga"><span class="dischi-taglio"><i class="q ' + CLASSE[t.colore] + '"></i>' + esc(kg) + ' kg</span>' +
      '<button class="btn sm icon" data-a="dischi-coppia" data-kg="' + String(t.kg) + '" data-d="-1" aria-label="Una coppia da ' +
      esc(kg) + ' in meno"' + (n > 0 ? '' : ' disabled') + '>−</button>' +
      '<span class="dischi-n tnum">' + String(n) + (n === 1 ? ' coppia' : ' coppie') + '</span>' +
      '<button class="btn sm icon" data-a="dischi-coppia" data-kg="' + String(t.kg) + '" data-d="1" aria-label="Una coppia da ' +
      esc(kg) + ' in più"' + (n < coppieDi(m.inventario, t.kg) ? '' : ' disabled') + '>+</button></div>';
  }).join('');
  const riepilogo = m.notazione === 'per-lato'
    ? '= ' + kgTxt(lato) + ' per lato · ' + kgTxt(peso.totale) + ' totali'
    : '= ' + kgTxt(peso.valore) + ' · ' + kgTxt(lato) + ' per lato';
  return disegnoBilanciere(dischi) + chipDischi(dischi) +
    '<p class="dischi-testo tnum" data-testid="dischi-testo">' + esc(riepilogo) + '</p>' +
    '<div class="dischi-righe">' + righe + '</div>' + bottoneUsa(peso.valore, testo('dischi.usa'), true);
}

function corpoInventario(m: ModelloDischi): string {
  const righe = TAGLI.map((t) => {
    const n = m.inventario[String(t.kg)] ?? 0, kg = fmtNum(t.kg);
    return '<div class="dischi-riga"><svg class="disco-mini" viewBox="0 0 40 40" aria-hidden="true">' +
      '<circle class="disco ' + CLASSE[t.colore] + '" cx="20" cy="20" r="17"/></svg>' +
      '<span class="dischi-taglio">' + esc(kg) + ' kg</span>' +
      '<button class="btn sm icon" data-a="dischi-pezzi" data-kg="' + String(t.kg) + '" data-d="-1" aria-label="Un disco da ' + esc(kg) +
      ' in meno"' + (n > 0 ? '' : ' disabled') + '>−</button><span class="dischi-n tnum">' + String(n) + '</span>' +
      '<button class="btn sm icon" data-a="dischi-pezzi" data-kg="' + String(t.kg) + '" data-d="1" aria-label="Un disco da ' + esc(kg) +
      ' in più"' + (n < 40 ? '' : ' disabled') + '>+</button></div>';
  }).join('');
  return '<h4 class="dischi-sezione">Inventario dischi' + badge(m) + '</h4>' +
    '<p class="dischi-nota">' + esc(testo('dischi.inventarioNota')) + '</p>' +
    '<div class="dischi-righe">' + righe + '</div>' +
    '<button class="btn pri dischi-usa" data-a="dischi-verificato"' + (m.verificato ? ' disabled' : '') + '>Inventario corretto</button>' +
    '<button class="btn ghost dischi-usa" data-a="dischi-indietro">‹ Torna ai dischi</button>';
}

/** Il corpo del foglio sotto il titolo (puro). */
export function corpoDischi(m: ModelloDischi): string {
  if (m.modo === 'inventario') return corpoInventario(m);
  const att = ATTREZZI[m.attrezzo];
  return rigaNotazione(m) +
    segmentato('dischi-attrezzo', SEG_ATTREZZI, m.attrezzo, 'Attrezzo') +
    (att.baseModificabile
      ? '<div class="dischi-base"><span>Peso di partenza: <b class="tnum">' + esc(kgTxt(m.base)) + '</b></span>' +
        '<button class="btn sm icon" data-a="dischi-base" data-d="-0.5" aria-label="Meno mezzo chilo"' + (m.base > 0 ? '' : ' disabled') + '>−</button>' +
        '<button class="btn sm icon" data-a="dischi-base" data-d="0.5" aria-label="Più mezzo chilo"' + (m.base < 50 ? '' : ' disabled') + '>+</button></div>'
      : '') +
    segmentato('dischi-modo', [['calcola', 'Calcola'], ['componi', 'Componi']], m.modo, 'Modalità') +
    (m.modo === 'calcola' ? corpoCalcola(m) : corpoComponi(m)) +
    '<button class="btn ghost sm dischi-link" data-a="dischi-inventario">Inventario dischi' + badge(m) + '</button>';
}

/* ───────────── foglio ───────────── */

/** Scrive pref.dischi (creandolo dall'inventario iniziale la prima volta). */
function salvaPref(s: Servizi, nome: string, fn: (d: PrefDischi) => void): void {
  s.esegui(nome, () => s.archivio.modifica('pref', (st) => {
    st.pref.dischi ??= { inventario: { ...INVENTARIO_INIZIALE }, verificato: false, attrezzi: {} };
    fn(st.pref.dischi);
  }));
}

/** Segmentato [ Calcola | Componi ]; l'inventario si salva con s.esegui('dischi.inventario', () => archivio.modifica('pref', …)). */
export function apriFoglioDischi(s: Servizi, ex: EsercizioPiatto, valore: number | null, usa: (v: number) => void): void {
  const host = $('#sheetHost');
  if (!host) return;
  const notazione = notazioneDi(ex);
  let modo: ModoDischi = 'calcola';
  let tornaA: 'calcola' | 'componi' = 'calcola';
  let composti: Record<string, number> | null = null;
  const pref = (): ReturnType<typeof prefDischi> => prefDischi(s.archivio.stato.pref, ex);
  let attrezzo = pref().attrezzo;
  let base = pref().base;

  const modello = (): ModelloDischi => {
    const p = pref();
    return { ex, notazione, attrezzo, base, modo, valore, inventario: p.inventario, verificato: p.verificato, composti: composti ?? {} };
  };
  /** Componi parte dalla soluzione di Calcola (esatta, o la più vicina sotto). */
  const iniziaComposti = (): Record<string, number> => {
    const m = modello(), lato = latoDaValore(valore ?? 0, base, notazione);
    const r = lato > 0 ? calcolaDischi(lato, m.inventario) : null;
    const dischi = r ? (r.esatto ? r.dischi : r.sotto?.dischi ?? []) : [];
    const c: Record<string, number> = {};
    for (const kg of dischi) c[String(kg)] = (c[String(kg)] ?? 0) + 1;
    return c;
  };

  // alla chiusura (Usa, Esc, sfondo) il fuoco torna a chi l'ha aperto (il 🧮 del cassetto), non a <body> (bp-3 §7.8):
  // il tastierino, ridisegnando dopo «Usa», lo ritrova sul tasto equivalente
  const ritorno = host.ownerDocument.activeElement;
  const f = apriFoglio(host, {
    titolo: testo('dischi.titolo', { esercizio: ex.nome }), corpo: grezzo('<div class="dischi" data-dischi></div>'), classe: 'alto',
    onChiudi: () => { if (ritorno instanceof HTMLElement && ritorno.isConnected) ritorno.focus({ preventScroll: true }); },
  });
  const corpo = f.el.querySelector<HTMLElement>('[data-dischi]');
  /** stesso bottone dopo il ridisegno: stessa azione e stessi data-v / data-kg / data-d */
  const chiaveDi = (el: HTMLElement): string => [el.dataset['a'], el.dataset['v'], el.dataset['kg'], el.dataset['d']].join('|');
  // ridisegnare toglie il bottone che aveva il fuoco (Tab+Invio, Chrome Android): il fuoco torna sul bottone equivalente,
  // se non c'è più o è disattivato sulla .pan, mai su <body>, dove i tasti arriverebbero al cassetto sotto (bp-3 §7.8)
  const disegna = (): void => {
    if (!corpo) return;
    const doc = host.ownerDocument, att = doc.activeElement;
    const chiave = att instanceof HTMLElement && corpo.contains(att) ? chiaveDi(att) : null;
    corpo.innerHTML = corpoDischi(modello());
    if (chiave !== null) {
      Array.from(corpo.querySelectorAll<HTMLElement>('[data-a]'))
        .find((el) => chiaveDi(el) === chiave && !(el instanceof HTMLButtonElement && el.disabled))?.focus({ preventScroll: true });
    }
    if (!f.el.contains(doc.activeElement)) f.el.querySelector<HTMLElement>('.pan')?.focus({ preventScroll: true });
  };

  // il fuoco resta nel foglio (bp-3 §7.8): foglio.ts non lo trattiene, e Tab o Shift+Tab uscirebbero sui tasti del
  // cassetto coperti dal foglio, dove Invio o Spazio scrivono la serie ed Esc non chiude nulla. Dall'ultimo bottone
  // Tab torna al primo; dal primo, o dalla .pan, Shift+Tab va all'ultimo (e la .pan, che scorre, lo porta in vista)
  f.el.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    const bottoni = Array.from(f.el.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const primo = bottoni[0], ultimo = bottoni.at(-1), att = host.ownerDocument.activeElement;
    if (!primo || !ultimo) return;
    const suBottone = bottoni.some((x) => x === att);
    const verso = e.shiftKey ? (att === primo || !suBottone ? ultimo : null) : (att === ultimo || !suBottone ? primo : null);
    if (!verso) return;
    e.preventDefault();
    verso.focus();
  });

  delega(f.el, 'click', (azione, el) => {
    if (el instanceof HTMLButtonElement && el.disabled) return;
    const v = el.dataset['v'] ?? '', kg = el.dataset['kg'] ?? '', d = Number(el.dataset['d'] ?? 0);
    s.aptica.vibra('tap', 'tocco');
    switch (azione) {
      case 'dischi-attrezzo': {
        if (!(v in ATTREZZI) || v === attrezzo) return;
        const tipo = v as IdAttrezzoDischi;
        const salvato = s.archivio.stato.pref.dischi?.attrezzi[ex.id];
        attrezzo = tipo;
        base = salvato && salvato.tipo === tipo && ATTREZZI[tipo].baseModificabile ? salvato.base : ATTREZZI[tipo].base;
        const scelta = { tipo, base };
        salvaPref(s, 'dischi.attrezzo', (p) => { p.attrezzi[ex.id] = scelta; });
        break;
      }
      case 'dischi-base': {
        if (!ATTREZZI[attrezzo].baseModificabile) return;
        base = Math.min(50, Math.max(0, Math.round((base + d) * 2) / 2));
        const scelta = { tipo: attrezzo, base };
        salvaPref(s, 'dischi.attrezzo', (p) => { p.attrezzi[ex.id] = scelta; });
        break;
      }
      case 'dischi-modo':
        if (v !== 'calcola' && v !== 'componi') return;
        modo = v;
        if (modo === 'componi' && composti === null) composti = iniziaComposti();
        break;
      case 'dischi-coppia': {
        const c = composti ?? (composti = iniziaComposti());
        c[kg] = Math.min(coppieDi(pref().inventario, Number(kg)), Math.max(0, (c[kg] ?? 0) + d));
        break;
      }
      case 'dischi-usa': {
        const n = Number(v);
        if (!Number.isFinite(n)) return;
        f.chiudi();
        usa(n);
        return;
      }
      case 'dischi-inventario':
        if (modo !== 'inventario') tornaA = modo;
        modo = 'inventario';
        break;
      case 'dischi-indietro':
        modo = tornaA;
        break;
      case 'dischi-pezzi': {
        if (!(kg in INVENTARIO_INIZIALE)) return;
        const n = Math.min(40, Math.max(0, (pref().inventario[kg] ?? 0) + d));
        salvaPref(s, 'dischi.inventario', (p) => { p.inventario[kg] = n; });
        break;
      }
      case 'dischi-verificato':
        salvaPref(s, 'dischi.inventario', (p) => { p.verificato = true; });
        break;
      default:
        return;
    }
    disegna();
  });
  disegna();
}
