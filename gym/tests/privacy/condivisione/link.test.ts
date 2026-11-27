// «Link per Stefano» (bp-5 §6.2, §9.7; INV-200, INV-201): AbortError → niente; share assente → appunti + toast; appunti
// negati → mostraLink; l'URL è la cartella dell'app senza query né frammento della pagina, più #k=.
import { describe, expect, it, vi } from 'vitest';
import type { StileToast } from '../../../src/types.ts';
import { condividiLink } from '../../../src/condivisione/link.ts';

const K = 'ProvaIronHorse2026xyzQ';
const BASE = new URL('https://esempio.test/barcellona-40/gym/index.html?x=1#k=vecchia');
const URL_ATTESO = 'https://esempio.test/barcellona-40/gym/trainer.html#k=' + K;
const err = (name: string): DOMException => new DOMException('prova', name);

function finti(o: { share?: () => Promise<void>; scrivi?: () => Promise<void> } = {}) {
  const share = o.share ? vi.fn<Navigator['share']>(o.share) : undefined;
  const writeText = vi.fn(o.scrivi ?? (() => Promise.resolve()));
  const mostraLink = vi.fn<(u: string) => void>();
  const toast = vi.fn<(t: string, s?: StileToast) => void>();
  return { share, writeText, mostraLink, toast };
}

describe('condividiLink', () => {
  it('Web Share con titolo e testo verbatim di INV-200 e l\'URL con #k=', async () => {
    const f = finti({ share: () => Promise.resolve() });
    await condividiLink({ base: BASE, chiave: K, ...(f.share ? { share: f.share } : {}), clipboard: { writeText: f.writeText }, mostraLink: f.mostraLink, toast: f.toast });
    expect(f.share).toHaveBeenCalledWith({
      title: 'Alessandro Vizzini · report allenamenti',
      text: 'Ciao! Qui trovi i miei allenamenti sempre aggiornati: storico, target vs eseguito e report da salvare in PDF.',
      url: URL_ATTESO,
    });
    expect(f.writeText).not.toHaveBeenCalled();
    expect(f.toast).not.toHaveBeenCalled();
  });

  it('INV-201: AbortError → niente prompt, niente toast, niente appunti', async () => {
    const f = finti({ share: () => Promise.reject(err('AbortError')) });
    await condividiLink({ base: BASE, chiave: K, ...(f.share ? { share: f.share } : {}), clipboard: { writeText: f.writeText }, mostraLink: f.mostraLink, toast: f.toast });
    expect(f.writeText).not.toHaveBeenCalled();
    expect(f.mostraLink).not.toHaveBeenCalled();
    expect(f.toast).not.toHaveBeenCalled();
  });

  it('share assente o NotAllowedError → appunti + toast «Link copiato: mandalo a Stefano»', async () => {
    for (const share of [undefined, () => Promise.reject(err('NotAllowedError'))]) {
      const f = finti(share ? { share } : {});
      await condividiLink({ base: BASE, chiave: K, ...(f.share ? { share: f.share } : {}), clipboard: { writeText: f.writeText }, mostraLink: f.mostraLink, toast: f.toast });
      expect(f.writeText).toHaveBeenCalledWith(URL_ATTESO);
      expect(f.toast).toHaveBeenCalledWith('Link copiato: mandalo a Stefano', 'good');
      expect(f.mostraLink).not.toHaveBeenCalled();
    }
  });

  it('appunti negati o assenti → mostraLink (foglio selezionabile, mai prompt())', async () => {
    const f = finti({ scrivi: () => Promise.reject(err('NotAllowedError')) });
    await condividiLink({ base: BASE, chiave: K, clipboard: { writeText: f.writeText }, mostraLink: f.mostraLink, toast: f.toast });
    expect(f.mostraLink).toHaveBeenCalledWith(URL_ATTESO);
    expect(f.toast).not.toHaveBeenCalled();
    const g = finti();
    await condividiLink({ base: BASE, chiave: K, mostraLink: g.mostraLink, toast: g.toast });
    expect(g.mostraLink).toHaveBeenCalledWith(URL_ATTESO);
  });

  it('vista report → &v=report nel frammento', async () => {
    const f = finti();
    await condividiLink({ base: BASE, chiave: K, vista: 'report', clipboard: { writeText: f.writeText }, mostraLink: f.mostraLink, toast: f.toast });
    expect(f.writeText).toHaveBeenCalledWith(URL_ATTESO + '&v=report');
  });
});
