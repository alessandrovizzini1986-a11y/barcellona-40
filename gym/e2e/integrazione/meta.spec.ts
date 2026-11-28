/* Identità e meta (P12; INV-232, INV-233; D-32, C-27; bp-5 §8.7) sulla build reale: lingua, meta della 1.0 con
   theme-color = COLORI_META.tema, anteprime OG e Twitter, manifest e icone raggiungibili, CSP e referrer messi dalla
   build, sentinella nel <head> prima del modulo, gradiente dell'anello coi colori pieni della 1.0.
   serviArchivio sempre attivo; dati sintetici. */
import { expect, test, type Page } from '@playwright/test';
import { COLORI_META } from '../../src/costanti.ts';
import { apri } from './aiuti.ts';

const URL_SITO = 'https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/';
const contenuto = (page: Page, sel: string): Promise<string | null> => page.locator('head ' + sel).first().getAttribute('content');
/** '#D6FF3E' → 'rgb(214, 255, 62)', come lo restituisce getComputedStyle. */
const rgb = (hex: string): string => 'rgb(' + [1, 3, 5].map((i) => String(parseInt(hex.slice(i, i + 2), 16))).join(', ') + ')';

test('INV-233: meta della 1.0, theme-color dai COLORI_META (D-32)', async ({ page }) => {
  await apri(page);
  expect(await page.locator('html').getAttribute('lang')).toBe('it');
  await expect(page).toHaveTitle('IronHorse');
  expect(await contenuto(page, 'meta[name="robots"]')).toBe('noindex, nofollow, noarchive');
  expect(await contenuto(page, 'meta[name="viewport"]')).toBe('width=device-width,initial-scale=1,viewport-fit=cover');
  expect(await contenuto(page, 'meta[name="color-scheme"]')).toBe('dark');
  expect(await contenuto(page, 'meta[name="theme-color"]')).toBe(COLORI_META.tema);
  expect(await contenuto(page, 'meta[name="mobile-web-app-capable"]')).toBe('yes');
  expect(await contenuto(page, 'meta[name="apple-mobile-web-app-capable"]')).toBe('yes');
  expect(await contenuto(page, 'meta[name="apple-mobile-web-app-status-bar-style"]')).toBe('black-translucent');
  expect(await contenuto(page, 'meta[property="og:type"]')).toBe('website');
  expect(await contenuto(page, 'meta[property="og:url"]')).toBe(URL_SITO);
  expect(await contenuto(page, 'meta[property="og:site_name"]')).toBe('IronHorse · Allenamenti di Ale');
  expect(await contenuto(page, 'meta[property="og:image"]')).toBe(URL_SITO + 'og-palestra.jpg?v=7');
  expect(await contenuto(page, 'meta[property="og:image:width"]')).toBe('1200');
  expect(await contenuto(page, 'meta[property="og:image:height"]')).toBe('630');
  expect(await contenuto(page, 'meta[property="og:image:alt"]')).not.toBe('');
  expect(await contenuto(page, 'meta[property="og:locale"]')).toBe('it_IT');
  expect(await contenuto(page, 'meta[name="twitter:card"]')).toBe('summary_large_image');
});

test('INV-232: nome e claim IronHorse; manifest, favicon 48, icona 192, apple-touch-icon 180 raggiungibili', async ({ page, request }) => {
  await apri(page);
  expect(await contenuto(page, 'meta[name="application-name"]')).toBe('IronHorse');
  expect(await contenuto(page, 'meta[name="apple-mobile-web-app-title"]')).toBe('IronHorse');
  expect(await contenuto(page, 'meta[property="og:title"]')).toBe('IronHorse · Lift like a horse.');
  expect(await contenuto(page, 'meta[name="description"]')).toMatch(/^Lift like a horse\./);
  const link = (rel: string, sizes?: string): Promise<string | null> =>
    page.locator('head link[rel="' + rel + '"]' + (sizes ? '[sizes="' + sizes + '"]' : '')).first().evaluate((l) => (l as HTMLLinkElement).href);
  for (const href of [await link('manifest'), await link('icon', '48x48'), await link('icon', '192x192'), await link('apple-touch-icon', '180x180')]) {
    expect(href).not.toBeNull();
    expect((await request.get(href ?? '')).status(), href ?? '').toBe(200);
  }
  const manifest = await (await request.get((await link('manifest')) ?? '')).json() as { name: string; theme_color: string; background_color: string };
  expect(manifest).toMatchObject({ name: 'IronHorse', theme_color: COLORI_META.tema, background_color: COLORI_META.tema });
  expect(await page.locator('header.top img.avatar').getAttribute('src')).toBe('ale.jpg');
});

test('bp-5 §8.7, §8.4: CSP e referrer dalla build; sentinella classica nel <head> prima del modulo, spenta all\'avvio', async ({ page }) => {
  await apri(page);
  const csp = await page.locator('head meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self'");
  expect(await contenuto(page, 'meta[name="referrer"]')).toBe('no-referrer');
  const script = await page.locator('head script').evaluateAll((ss) => ss.map((s) => ({ src: (s as HTMLScriptElement).src, tipo: s.getAttribute('type') })));
  const sentinella = script.findIndex((s) => s.src.endsWith('/gym/sentinella.js') && s.tipo === null);
  const modulo = script.findIndex((s) => s.tipo === 'module');
  expect(sentinella).toBeGreaterThanOrEqual(0);
  expect(modulo).toBeGreaterThan(sentinella);
  await expect(page.locator('#ih-sentinella')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.dataset.ihAvvio)).toBe('ok');
});

test('C-27: l\'anello usa il gradiente #rg con l\'ambra e lo smeraldo pieni dei token d\'identità', async ({ page }) => {
  await apri(page);
  const stop = await page.locator('svg defs #rg stop').evaluateAll((ss) => ss.map((s) => getComputedStyle(s).stopColor));
  expect(stop).toEqual([rgb(COLORI_META.limeIdentita), rgb('#10B981')]);
});
