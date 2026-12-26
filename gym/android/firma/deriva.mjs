// Chiave di firma dell'APK derivata dalla chiave dell'app (la stessa del link del trainer): niente segreti nel repo e
// la si può sempre rigenerare. Il certificato (pubblico) si genera UNA volta e si conserva: Android confronta quello.
// Uso: IRONHORSE_CHIAVE=... node deriva.mjs <cartella-uscita>   → scrive firma.pk8 (PKCS8 DER) e firma.pem
import { createECDH, createPrivateKey, hkdfSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const chiave = process.env.IRONHORSE_CHIAVE;
if (!chiave) { console.error('manca IRONHORSE_CHIAVE'); process.exit(1); }
const N = BigInt('0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551');
const grezzo = BigInt('0x' + Buffer.from(hkdfSync('sha256', Buffer.from(chiave, 'utf8'), Buffer.from('ironhorse'), Buffer.from('firma-apk-v1'), 48)).toString('hex'));
const d = Buffer.from(((grezzo % (N - 1n)) + 1n).toString(16).padStart(64, '0'), 'hex');
const ec = createECDH('prime256v1'); ec.setPrivateKey(d);
const pub = ec.getPublicKey();                      // 04 | X | Y
const b64 = (b) => b.toString('base64url');
const k = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
const dove = process.argv[2];
writeFileSync(join(dove, 'firma.pk8'), k.export({ type: 'pkcs8', format: 'der' }), { mode: 0o600 });
writeFileSync(join(dove, 'firma.pem'), k.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
console.log('chiave derivata (non stampata)');
