// DOM sicuro (INV-225, contratto §3.9): esc, html, grezzo, $, $$, delega, riduciMovimento.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { $, $$, delega, esc, grezzo, html, riduciMovimento } from '../../src/ui/dom.ts';

afterEach(() => { document.body.innerHTML = ''; });

describe('esc (r.1055)', () => {
  it('sostituisce & < > " \' e basta', () => {
    expect(esc('<img src=x onerror="alert(\'1\')">&')).toBe('&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;');
    expect(esc('Hack squat · 22,5 kg → ✓')).toBe('Hack squat · 22,5 kg → ✓');
  });
  it('null e undefined diventano stringa vuota, i numeri testo', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
    expect(esc(0)).toBe('0');
    expect(esc(12.5)).toBe('12.5');
    expect(esc(false)).toBe('false');
  });
  it('un testo con l\'escape resta testo nel DOM', () => {
    document.body.innerHTML = '<p>' + esc('<img src=x onerror=alert(1)>') + '</p>';
    expect($('img')).toBeNull();
    expect($('p')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('html e grezzo', () => {
  it('ogni valore passa da esc, i Grezzo no', () => {
    const nome = '<b>Panca</b>';
    expect(html`<h3>${nome}</h3>${grezzo('<i>ok</i>')}`.grezzo).toBe('<h3>&lt;b&gt;Panca&lt;/b&gt;</h3><i>ok</i>');
  });
  it('array di Grezzo uniti senza separatore; array di testi con l\'escape', () => {
    const righe = ['a', 'b<'].map((x) => html`<li>${x}</li>`);
    expect(html`<ul>${righe}</ul>`.grezzo).toBe('<ul><li>a</li><li>b&lt;</li></ul>');
    expect(html`${['<', '>']}`.grezzo).toBe('&lt;&gt;');
  });
  it('null, undefined e numeri', () => {
    expect(html`${null}|${undefined}|${3}|${-0.5}`.grezzo).toBe('||3|-0.5');
  });
  it('un oggetto qualsiasi non passa per Grezzo', () => {
    expect(html`${{ grezzo: 1 }}`.grezzo).toBe('[object Object]');
  });
});

describe('$ e $$', () => {
  it('cercano nel documento o in una radice', () => {
    document.body.innerHTML = '<div id="a"><span class="x">1</span><span class="x">2</span></div><span class="x">3</span>';
    expect($('#a')?.id).toBe('a');
    expect($$('.x').map((e) => e.textContent)).toEqual(['1', '2', '3']);
    const a = $('#a')!;
    expect($$('.x', a).length).toBe(2);
    expect($('.nessuno')).toBeNull();
  });
});

describe('delega su [data-a]', () => {
  it('un solo ascoltatore sull\'host: azione, elemento, evento; fuori dall\'host niente', () => {
    document.body.innerHTML = '<div id="h"><button data-a="ck" data-i="2"><span>✓</span></button><p>niente</p></div>' +
      '<button id="fuori" data-a="ck">x</button>';
    const host = $('#h')!;
    const g = vi.fn();
    const togli = delega(host, 'click', g);
    $('span', host)!.click();
    expect(g).toHaveBeenCalledTimes(1);
    const [azione, el, e] = g.mock.calls[0] as [string, HTMLElement, Event];
    expect(azione).toBe('ck');
    expect(el.dataset['i']).toBe('2');
    expect(e.type).toBe('click');
    $('p', host)!.click();
    $('#fuori')!.click();
    expect(g).toHaveBeenCalledTimes(1);
    togli();
    $('span', host)!.click();
    expect(g).toHaveBeenCalledTimes(1);
  });
  it('un [data-a] che contiene l\'host non conta', () => {
    document.body.innerHTML = '<div data-a="esterno"><div id="h"><b>x</b></div></div>';
    const g = vi.fn();
    delega($('#h')!, 'click', g);
    $('b')!.click();
    expect(g).not.toHaveBeenCalled();
  });
  it('toggle di <details> (che non risale) arriva lo stesso', () => {
    document.body.innerHTML = '<div id="h"><details class="sess" data-a="seduta" data-id="s1"><summary>x</summary></details></div>';
    const g = vi.fn();
    delega($('#h')!, 'toggle', g);
    $('details')!.dispatchEvent(new Event('toggle', { bubbles: false }));
    expect(g).toHaveBeenCalledTimes(1);
    expect((g.mock.calls[0] as [string, HTMLElement])[1].dataset['id']).toBe('s1');
  });
  it('input e change', () => {
    document.body.innerHTML = '<div id="h"><textarea data-a="nota"></textarea></div>';
    const g = vi.fn();
    delega($('#h')!, 'input', g);
    $('textarea')!.dispatchEvent(new Event('input', { bubbles: true }));
    expect(g).toHaveBeenCalledWith('nota', $('textarea'), expect.any(Event));
  });
});

describe('riduciMovimento', () => {
  it('legge prefers-reduced-motion; senza matchMedia è false', () => {
    const si = { matchMedia: (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }) } as unknown as Window;
    const no = { matchMedia: () => ({ matches: false }) } as unknown as Window;
    expect(riduciMovimento(si)).toBe(true);
    expect(riduciMovimento(no)).toBe(false);
    expect(riduciMovimento({} as Window)).toBe(false);
    expect(typeof riduciMovimento()).toBe('boolean');
  });
});
