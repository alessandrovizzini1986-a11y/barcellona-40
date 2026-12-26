/* Icone dell'app Android: primo piano adattivo, livello monocromatico per le icone a tema, immagine dello splash.
   Il soggetto è il cavallo di IronHorse (gym/public/cavallo.webp, già trasparente) sul fondo pieno #0B0E13 dell'app,
   dentro la zona sicura. Con --anello il soggetto è quello dell'icona della PWA (gym/public/icon-512.png: anello e
   bilanciere), staccato dal suo fondo scuro.
   Uso, dalla radice del repo:  node gym/android/icone.mjs [--anello] [cartella-per-le-anteprime]
   sharp arriva dai node_modules del repo. */
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const SORGENTE = path.join(QUI, '../public/icon-512.png');
const CAVALLO = path.join(QUI, '../public/cavallo.webp');
const argomenti = process.argv.slice(2);
const RES = path.join(QUI, 'app/src/main/res');
const FONDO = [0x0b, 0x0e, 0x13];            // --e0, uguale a @color/fondo
const FONDO_ICONA = [14, 18, 24];            // il fondo dell'icona sorgente è appena più chiaro di --e0
const LATO = 512, CENTRO = 255.5;
const RAGGIO_ANELLO = 188;                   // bordo esterno dell'anello nella sorgente (px)
// Il cavallo entra nella tela alto 470 px, spostato perché il cerchio più piccolo che lo contiene (raggio 262 px)
// cada al centro. 218 px valgono i 27 dp di «mezzo anello»: quel cerchio misura 32,5 dp, dentro i 33 della zona sicura.
const CAVALLO_ALTO = 470, CAVALLO_DA = { left: 15, top: 19 }, RAGGIO_CAVALLO = 218;
const RAGGIO_ALONE = 204, RAGGIO_FINE = 226; // l'alone sfuma a zero tra questi due raggi

// Densità: fattore rispetto a mdpi. Il livello adattivo è 108 dp, di cui il launcher mostra i 72 centrali;
// la zona sicura è il cerchio di 66 dp. L'anello sta a 54 dp (alone compreso: 59 dp), come la PWA installata;
// il cavallo usa la stessa scala (vedi RAGGIO_CAVALLO).
const DENSITA = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const LIVELLO_DP = 108, ANELLO_DP = 54;
// Splash: tela di 288 dp, il sistema ne mostra il cerchio centrale di 192 dp. Anello a 144 dp.
const SPLASH_DP = 288, SPLASH_ANELLO_DP = 144, SPLASH_DENSITA = 3;

const sorgente = await sharp(SORGENTE).removeAlpha().raw().toBuffer();

/** Stacca il soggetto dal fondo («colore in alfa»): RGBA non premoltiplicato che, rimesso sul fondo, ridà l'originale. */
function soggetto() {
  const out = Buffer.alloc(LATO * LATO * 4);
  for (let i = 0; i < LATO * LATO; i++) {
    let a = 0;
    for (let c = 0; c < 3; c++) {
      const v = sorgente[i * 3 + c] / 255, b = FONDO_ICONA[c] / 255;
      a = Math.max(a, v > b ? (v - b) / (1 - b) : (b - v) / b);
    }
    for (let c = 0; c < 3; c++) {
      const v = sorgente[i * 3 + c] / 255, b = FONDO_ICONA[c] / 255;
      out[i * 4 + c] = a > 0 ? Math.round(255 * Math.min(1, Math.max(0, (v - b) / a + b))) : 0;
    }
    // via la foschia del fondo (3%) e tutto ciò che sta oltre l'alone: niente bordo quadrato dentro l'icona
    const r = Math.hypot((i % LATO) - CENTRO, Math.floor(i / LATO) - CENTRO);
    const sfuma = Math.min(1, Math.max(0, (RAGGIO_FINE - r) / (RAGGIO_FINE - RAGGIO_ALONE)));
    out[i * 4 + 3] = Math.round(255 * Math.max(0, (a - 0.03) / 0.97) * sfuma);
  }
  return out;
}

/** Sagoma piena per le icone a tema: bianco dove il soggetto è acceso (anello colorato e bilanciere), niente alone. */
function sagoma() {
  const out = Buffer.alloc(LATO * LATO * 4, 255);
  for (let i = 0; i < LATO * LATO; i++) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(sorgente[i * 3 + c] - FONDO_ICONA[c]));
    out[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, (d - 96) / 48)));
  }
  return out;
}

/** Il cavallo: il disegno com'è, e per le icone a tema le sue parti chiare (l'inchiostro nero resta vuoto). */
async function cavallo() {
  const figura = await sharp(CAVALLO).ensureAlpha().resize({ height: CAVALLO_ALTO }).png().toBuffer();
  const disegno = await sharp({ create: { width: LATO, height: LATO, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: figura, ...CAVALLO_DA }]).raw().toBuffer();
  const chiaro = Buffer.alloc(LATO * LATO * 4, 255);
  for (let i = 0; i < LATO * LATO; i++) {
    const luce = Math.max(disegno[i * 4], disegno[i * 4 + 1], disegno[i * 4 + 2]);
    chiaro[i * 4 + 3] = Math.round(disegno[i * 4 + 3] * Math.min(1, Math.max(0, (luce - 70) / 60)));
  }
  return { primoPiano: disegno, mono: chiaro, raggio: RAGGIO_CAVALLO };
}

const { primoPiano, mono, raggio } = argomenti.includes('--anello')
  ? { primoPiano: soggetto(), mono: sagoma(), raggio: RAGGIO_ANELLO }
  : await cavallo();

const grezzo = (dati) => sharp(dati, { raw: { width: LATO, height: LATO, channels: 4 } });

/** La sorgente scalata perché l'anello misuri `anello` px, al centro di una tela trasparente di `tela` px. */
async function suTela(dati, tela, anello) {
  const lato = Math.round(LATO * anello / (2 * raggio));
  const figura = await grezzo(dati).resize(lato, lato, { kernel: 'lanczos3' }).png().toBuffer();
  const base = sharp({ create: { width: tela, height: tela, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  if (lato <= tela) return base.composite([{ input: figura }]).png().toBuffer();
  const via = Math.floor((lato - tela) / 2);
  return sharp(figura).extract({ left: via, top: via, width: tela, height: tela }).png().toBuffer();
}

for (const [nome, k] of Object.entries(DENSITA)) {
  const cartella = path.join(RES, `mipmap-${nome}`);
  await mkdir(cartella, { recursive: true });
  const tela = Math.round(LIVELLO_DP * k), anello = ANELLO_DP * k;
  await sharp(await suTela(primoPiano, tela, anello)).png({ compressionLevel: 9 }).toFile(path.join(cartella, 'ic_avvio_primo_piano.png'));
  await sharp(await suTela(mono, tela, anello)).png({ compressionLevel: 9 }).toFile(path.join(cartella, 'ic_avvio_mono.png'));
}

const cartellaSplash = path.join(RES, 'drawable-nodpi');   // disegnata sempre dentro i 288 dp: la scala il sistema
await mkdir(cartellaSplash, { recursive: true });
const splash = await suTela(primoPiano, SPLASH_DP * SPLASH_DENSITA, SPLASH_ANELLO_DP * SPLASH_DENSITA);
await sharp(splash).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(cartellaSplash, 'avvio_splash.webp'));

// ---- anteprime (solo se si passa una cartella): come le vede il launcher, da guardare con gli occhi ----
const dove = argomenti.find((a) => !a.startsWith('--'));
if (dove) {
  await mkdir(dove, { recursive: true });
  const K = 4, L = LIVELLO_DP * K, V = 72 * K, margine = (L - V) / 2;
  const fondo = { r: FONDO[0], g: FONDO[1], b: FONDO[2], alpha: 1 };
  const strato = (dati) => suTela(dati, L, ANELLO_DP * K);
  const cerchio = `<circle cx="${V / 2}" cy="${V / 2}" r="${V / 2}"/>`;
  const punti = Array.from({ length: 180 }, (_, i) => {           // superellisse, la «squircle» di molti launcher
    const t = (i / 180) * 2 * Math.PI, e = 2 / 5, c = Math.cos(t), s = Math.sin(t);
    return `${V / 2 + (V / 2) * Math.sign(c) * Math.abs(c) ** e},${V / 2 + (V / 2) * Math.sign(s) * Math.abs(s) ** e}`;
  }).join(' ');
  const quadrotto = `<polygon points="${punti}"/>`;
  const maschera = (forma) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${V}" height="${V}">${forma}</svg>`);
  const zona = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${V}" height="${V}"><circle cx="${V / 2}" cy="${V / 2}" r="${33 * K}" fill="none" stroke="#ff00ff" stroke-width="1" stroke-dasharray="6 6"/></svg>`);

  const intero = await sharp({ create: { width: L, height: L, channels: 4, background: fondo } })
    .composite([{ input: await strato(primoPiano) }]).png().toBuffer();   // sharp ritaglia prima di comporre: due passi
  const colore = await sharp(intero).extract({ left: margine, top: margine, width: V, height: V }).png().toBuffer();
  const icona = (base, forma, guida) => sharp(base)
    .composite([{ input: maschera(forma), blend: 'dest-in' }, ...(guida ? [{ input: zona }] : [])]).png().toBuffer();
  // a tema: il launcher tinge la sagoma con un colore solo su un fondo dello stesso tema
  const tema = async (sfondo, tinta) => {
    const alfa = await sharp(await strato(mono)).extract({ left: margine, top: margine, width: V, height: V }).extractChannel(3).toBuffer();
    const tinto = await sharp({ create: { width: V, height: V, channels: 3, background: tinta } }).joinChannel(alfa).png().toBuffer();
    return sharp({ create: { width: V, height: V, channels: 4, background: sfondo } }).composite([{ input: tinto }]).png().toBuffer();
  };
  const piccola = (img) => sharp(img).resize(48 * 3, 48 * 3).png().toBuffer();   // 48 dp su un telefono xxhdpi

  const grandi = [
    await icona(colore, cerchio, true), await icona(colore, quadrotto, true),
    await icona(await tema('#1f2a3d', '#c3d7ff'), cerchio), await icona(await tema('#dbe6ff', '#1b3a6b'), quadrotto),
  ];
  const passo = V + 40, altezza = V + 40 + 48 * 3 + 40;
  const pezzi = [];
  for (let i = 0; i < grandi.length; i++) {
    pezzi.push({ input: grandi[i], left: 20 + i * passo, top: 20 });
    pezzi.push({ input: await piccola(grandi[i]), left: 20 + i * passo + (V - 144) / 2, top: V + 40 });
  }
  await sharp({ create: { width: 20 + grandi.length * passo, height: altezza, channels: 4, background: '#5b6f8f' } })
    .composite(pezzi).png().toFile(path.join(dove, 'icona-launcher.png'));

  // splash su uno schermo 360×780 dp a 2x, col cerchio di 192 dp che il sistema lascia vedere
  const k = 2, sw = 360 * k, sh = 780 * k, tela = SPLASH_DP * k;
  const figura = await sharp(await suTela(primoPiano, tela, SPLASH_ANELLO_DP * k))
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tela}" height="${tela}"><circle cx="${tela / 2}" cy="${tela / 2}" r="${96 * k}"/></svg>`), blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: sw, height: sh, channels: 4, background: fondo } })
    .composite([{ input: figura, left: (sw - tela) / 2, top: (sh - tela) / 2 }]).png().toFile(path.join(dove, 'splash.png'));
  console.log('anteprime in', dove);
}
console.log('icone scritte in', RES);
