/* Foglio «Briefing per coach AI» (contratto §3.12, bp-4 §10.4, C-34): anteprima del Markdown anonimo (dominio/briefing.ts,
   lista bianca), scelta dell'ambito e tre azioni. «📋 Copia» è la via principale (C-34: su Android un .md finisce nei
   Download, non nel foglio di condivisione); «Condividi» solo dove navigator.share esiste; «Scarica .md» con salvaFile
   (revoca dopo 60 s, INV-197) e, se su Android ha scaricato, la riga condividi.android. Il file non si cifra: è anonimo,
   e il foglio lo dice. Solo proprietario: in vista trainer il bottone non c'è. Nessuna scrittura dei dati. */
import type { Servizi } from '../../types.ts';
import { annota } from '../../errori/diagnostica.ts';
import { creaBriefing, nomeFileBriefing, proietta, type Ambito } from '../../dominio/briefing.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { $, delega, esc, grezzo } from '../dom.ts';
import { testo } from '../testi.ts';

/** Testi nuovi di P10 (bp-4 §10.4), non nel catalogo di ui/testi.ts (P07). */
export const T = {
  bottone: '🤖 Briefing per coach AI',
  spiega: 'Riepilogo anonimo da incollare nella chat di un\'AI: contiene i tuoi allenamenti, non chi sei.',
  titolo: 'Briefing per coach AI',
  ambito: 'Sedute da includere',
  anonimo: 'Anonimo: niente nome, note, resoconti, palestre, date e orari. Il file non è cifrato perché contiene i tuoi allenamenti, non chi sei.',
  copia: '📋 Copia',
  condividi: '📤 Condividi',
  scarica: '⬇️ Scarica .md',
  chiudi: 'Chiudi',
  copiato: 'Briefing copiato ✔',
  copiaNo: 'Non riesco a copiare: tieni premuto sul testo e copialo a mano.',
  anteprima: 'Anteprima del briefing',
} as const;

export const AMBITI: readonly (readonly [Ambito, string])[] = [
  ['scheda-corrente', 'Scheda corrente'], ['ultime-8-settimane', 'Ultime 8 settimane'], ['tutto', 'Tutto lo storico'],
];

const eAndroid = (): boolean => /Android/i.test(globalThis.navigator.userAgent);
const eAnnullato = (e: unknown): boolean => e instanceof Error && e.name === 'AbortError';

/** Il Markdown dell'ambito scelto, dal Contesto vivo (puro, deterministico). */
export function testoBriefing(s: Pick<Servizi, 'dominio' | 'contesto'>, ambito: Ambito): string {
  return creaBriefing(proietta(s.dominio, s.contesto(), ambito));
}

function corpo(ambito: Ambito, md: string, condividi: boolean): string {
  return '<div class="body briefing">' +
    '<div class="storico-seg" role="radiogroup" aria-label="' + T.ambito + '">' + AMBITI.map(([v, t]) => '<button type="button" role="radio" aria-checked="' +
      String(v === ambito) + '" class="' + (v === ambito ? 'on' : '') + '" data-a="briefing-ambito" data-v="' + v + '">' + esc(t) + '</button>').join('') +
    '</div>' +
    '<textarea class="briefing-testo" readonly rows="12" aria-label="' + T.anteprima + '">' + esc(md) + '</textarea>' +
    '<p class="muted">' + esc(T.anonimo) + '</p>' +
    '<div class="briefing-azioni"><button type="button" class="btn pri" data-a="briefing-copia">' + T.copia + '</button>' +
      (condividi ? '<button type="button" class="btn" data-a="briefing-condividi">' + T.condividi + '</button>' : '') +
      '<button type="button" class="btn" data-a="briefing-scarica">' + T.scarica + '</button></div>' +
    '<p class="muted briefing-android" hidden>' + esc(testo('condividi.android')) + '</p>' +
    '</div><button type="button" class="btn ghost briefing-chiudi" data-close>' + T.chiudi + '</button>';
}

/** Apre il foglio su `host` (#sheetHost). Ogni tocco passa da s.esegui; nessuno scrive lo stato. */
export function apriBriefing(s: Servizi, host: HTMLElement): { chiudi(): void } {
  const nav = globalThis.navigator;
  const condividi = typeof nav.share === 'function';
  let ambito: Ambito = 'scheda-corrente';
  let md = testoBriefing(s, ambito);
  const f = apriFoglio(host, { titolo: T.titolo, classe: 'alto briefing-foglio', corpo: grezzo(corpo(ambito, md, condividi)) });
  const area = (): HTMLTextAreaElement | null => $<HTMLTextAreaElement>('.briefing-testo', f.el);

  const copia = (): Promise<void> | undefined => {
    const c = nav.clipboard as Clipboard | undefined;
    const ko = (e: unknown): void => {
      annota('info', 'briefing.appunti', e);
      area()?.select();
      s.toast(T.copiaNo, 'warn');
    };
    if (!c) { ko(new Error('appunti assenti')); return undefined; }
    return c.writeText(md).then(() => { s.toast(T.copiato, 'good'); }, ko);
  };

  delega(f.el, 'click', (azione, el) => {
    switch (azione) {
      case 'briefing-ambito': {
        const v = AMBITI.find(([a]) => a === el.dataset['v'])?.[0];
        if (!v || v === ambito) return;
        ambito = v;
        md = testoBriefing(s, ambito);
        const a = area();
        if (a) a.value = md;
        for (const b of Array.from(f.el.querySelectorAll<HTMLElement>('[data-a="briefing-ambito"]'))) {
          const on = b.dataset['v'] === ambito;
          b.setAttribute('aria-checked', String(on));
          b.classList.toggle('on', on);
        }
        return;
      }
      case 'briefing-copia': s.esegui('briefing-copia', copia); return;
      case 'briefing-condividi':
        // D-25 (INV-201): chi chiude il foglio di condivisione non è un errore
        s.esegui('briefing-condividi', () => nav.share({ title: T.titolo, text: md }).then(() => undefined, (e: unknown) => {
          if (!eAnnullato(e)) throw e;
        }));
        return;
      case 'briefing-scarica':
        s.esegui('briefing-scarica', () => s.salvaFile(nomeFileBriefing(s.contesto()), new Blob([md], { type: 'text/markdown' }), 'text/markdown')
          .then((esito) => {
            const riga = $('.briefing-android', f.el);
            if (riga) riga.hidden = !(esito === 'scaricato' && eAndroid());
          }));
        return;
    }
  });
  return { chiudi: () => { f.chiudi(); } };
}
