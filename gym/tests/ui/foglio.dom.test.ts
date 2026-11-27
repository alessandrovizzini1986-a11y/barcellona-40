// Fogli (INV-223): apriFoglio generico e «Come si fa» con il contenuto della 1.0.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIG, catalogo } from '../../src/catalogo/catalogo.ts';
import type { EsercizioPiatto, Servizi } from '../../src/types.ts';
import { grezzo } from '../../src/ui/dom.ts';
import { apriComeSiFa, corpoComeSiFa } from '../../src/ui/componenti/come-si-fa.ts';
import { figuraSVG } from '../../src/ui/componenti/figure.ts';
import { apriFoglio } from '../../src/ui/componenti/foglio.ts';

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  host.id = 'sheetHost';
  document.body.appendChild(host);
});
afterEach(() => { document.body.innerHTML = ''; });

describe('apriFoglio', () => {
  it('titolo e corpo-testo con l\'escape, corpo Grezzo così com\'è, classe in più', () => {
    const f = apriFoglio(host, { titolo: '<b>Titolo</b>', corpo: 'riga <i>1</i>' });
    expect(f.el.className).toBe('sheet');
    expect(f.el.querySelector('h3')?.textContent).toBe('<b>Titolo</b>');
    expect(f.el.querySelector('.pan')?.textContent).toContain('riga <i>1</i>');
    expect(f.el.querySelector('i')).toBeNull();
    expect(f.el.querySelector('.pan')?.getAttribute('role')).toBe('dialog');
    expect(f.el.querySelector('.pan')?.getAttribute('aria-label')).toBe('<b>Titolo</b>');
    const g = apriFoglio(host, { titolo: 'x', corpo: grezzo('<p class="y">ok</p>'), classe: 'alto' });
    expect(g.el.className).toBe('sheet alto');
    expect(g.el.querySelector('p.y')?.textContent).toBe('ok');
  });

  it('si chiude con [data-close] o col tocco sullo sfondo, non con un tocco dentro; onChiudi una volta', () => {
    const onChiudi = vi.fn();
    const f = apriFoglio(host, { titolo: 'x', corpo: grezzo('<p>dentro</p><button data-close>Ho capito</button>'), onChiudi });
    f.el.querySelector<HTMLElement>('p')!.click();
    expect(host.contains(f.el)).toBe(true);
    f.el.querySelector<HTMLElement>('[data-close]')!.click();
    expect(host.contains(f.el)).toBe(false);
    f.chiudi();
    expect(onChiudi).toHaveBeenCalledTimes(1);
    const g = apriFoglio(host, { titolo: 'y', corpo: '' });
    g.el.click();
    expect(host.contains(g.el)).toBe(false);
  });

  it('chiudiSfondo: false tiene aperto col tocco fuori; Esc chiude', () => {
    const f = apriFoglio(host, { titolo: 'x', corpo: '', chiudiSfondo: false });
    f.el.click();
    expect(host.contains(f.el)).toBe(true);
    f.el.querySelector('.pan')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.contains(f.el)).toBe(false);
  });

  it('un foglio per host: aprirne un altro chiude il precedente', () => {
    const primo = vi.fn();
    const a = apriFoglio(host, { titolo: 'a', corpo: '', onChiudi: primo });
    const b = apriFoglio(host, { titolo: 'b', corpo: '' });
    expect(primo).toHaveBeenCalledTimes(1);
    expect(host.contains(a.el)).toBe(false);
    expect(host.querySelectorAll('.sheet').length).toBe(1);
    expect(host.contains(b.el)).toBe(true);
  });
});

function esercizio(o: Partial<EsercizioPiatto> = {}): EsercizioPiatto {
  return {
    id: 'hack-squat', nome: 'Hack squat', gruppo: 'gambe', rec: 90, recTxt: "1'30\"", note: 'Schiena appoggiata',
    desc: '', tipo: 'carico', perMano: false, assist: false, attrezzo: 'Hack squat machine', modo: '3" in discesa',
    regola: 'Se fai 8 rip, +2,5', doppio: 'lato', uni: '', fig: true, come: ['Piedi alla larghezza delle spalle', 'Scendi'],
    occhio: ['Talloni giù'], corpo: '', corpoBreve: '', passo: 2.5, ss: '', ssPos: 0, giri: 0, ssRec: 0, ssRecTxt: '',
    serie: 4, target: [], repMin: 6, repMax: 6, ...o,
  };
}
const s = { cat: catalogo } as unknown as Servizi;

describe('Come si fa (r.3439–3459)', () => {
  it('etichette, pittogramma con Partenza/Arrivo, modo, passi, occhio, regola, nota e «Ho capito» nell\'ordine della 1.0', () => {
    const h = corpoComeSiFa(s, esercizio());
    expect(h).toBe(
      '<div class="shtag"><span>🏋️ Hack squat machine</span><span>kg per lato</span><span>rec 1&#39;30&quot;</span></div>' +
      '<div class="figbig">' + figuraSVG('hack-squat', FIG) + '<div class="figcap"><span>Partenza</span><span>Arrivo</span></div></div>' +
      '<div class="modo">⏱ 3&quot; in discesa</div>' +
      '<ol class="passi"><li>Piedi alla larghezza delle spalle</li><li>Scendi</li></ol>' +
      '<div class="occhio"><b>Occhio a</b><ul><li>Talloni giù</li></ul></div>' +
      '<div class="regola" style="margin:0 0 16px"><b>📈 Regola del trainer</b> · Se fai 8 rip, +2,5</div>' +
      '<p class="muted" style="margin-bottom:14px">Schiena appoggiata</p>' +
      '<button class="btn pri" style="width:100%" data-close>Ho capito</button>');
  });

  it('superset, una gamba alla volta, senza passi: la descrizione o la nota', () => {
    const h = corpoComeSiFa(s, esercizio({ id: 'leg-press', fig: false, come: [], occhio: [], regola: '', modo: '', attrezzo: '',
      doppio: '', uni: 'gamba', ss: 'A', ssPos: 1, giri: 3, recTxt: '', desc: '', note: 'Spingi coi talloni' }));
    expect(h).toBe('<div class="shtag"><span>una gamba alla volta</span><span>⇄ superset · 3 giri</span></div>' +
      '<div class="body">Spingi coi talloni</div><button class="btn pri" style="width:100%" data-close>Ho capito</button>');
    expect(corpoComeSiFa(s, esercizio({ ssPos: 1 }))).toContain('<span>→ 1&#39;30&quot;</span>');
  });

  it('ogni testo passa da esc (INV-225)', () => {
    const h = corpoComeSiFa(s, esercizio({ note: '<img src=x onerror=alert(1)>', come: [] }));
    expect(h).toContain('<div class="body">&lt;img src=x onerror=alert(1)&gt;</div>');
  });

  it('apriComeSiFa apre il foglio su #sheetHost col nome come titolo; senza host non fa nulla', () => {
    apriComeSiFa(s, esercizio({ nome: 'Hack <squat>' }));
    expect(host.querySelector('.sheet h3')?.textContent).toBe('Hack <squat>');
    expect(host.querySelector('.sheet .fig')).not.toBeNull();
    host.querySelector<HTMLElement>('[data-close]')!.click();
    expect(host.querySelector('.sheet')).toBeNull();
    host.remove();
    expect(() => { apriComeSiFa(s, esercizio()); }).not.toThrow();
  });
});
