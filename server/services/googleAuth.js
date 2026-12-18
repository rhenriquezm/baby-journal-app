// Verifica el "ID token" que entrega Google Identity Services (JWT firmado con RS256).
// Sin dependencias: se descargan las claves públicas de Google (JWKS), se comprueba la firma y se validan los datos.
const crypto = require('crypto');

const JWKS_URL = () => process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
let cache = { keys: null, until: 0 };

async function loadKeys(force = false) {
  if (!force && cache.keys && Date.now() < cache.until) return cache.keys;
  const r = await fetch(JWKS_URL(), { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`No se pudieron obtener las claves de Google (${r.status})`);
  const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  const { keys } = await r.json();
  cache = { keys: Array.isArray(keys) ? keys : [], until: Date.now() + Math.min(Math.max(+(m?.[1] || 3600), 60), 86400) * 1000 };
  return cache.keys;
}
const resetCache = () => { cache = { keys: null, until: 0 }; };

const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

// Devuelve { sub, email, name, picture } o lanza Error si el token no es válido para este cliente.
async function verifyGoogleToken(token, clientId, now = Date.now()) {
  if (!clientId) throw new Error('Login con Google sin configurar');
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || token.length > 5000) throw new Error('Token con formato inválido');
  let header, claims;
  try { header = b64json(parts[0]); claims = b64json(parts[1]); } catch { throw new Error('Token con formato inválido'); }
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Algoritmo no permitido');
  let key = (await loadKeys()).find(k => k.kid === header.kid);
  if (!key) key = (await loadKeys(true)).find(k => k.kid === header.kid); // Google rotó sus claves
  if (!key) throw new Error('Clave desconocida');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new Error('Firma inválida');
  const sec = Math.floor(now / 1000);
  if (!ISSUERS.includes(claims.iss)) throw new Error('Emisor inválido');
  if (claims.aud !== clientId) throw new Error('El token es de otra aplicación');
  if (typeof claims.exp !== 'number' || claims.exp + 60 < sec) throw new Error('Token vencido');
  if (typeof claims.iat === 'number' && claims.iat - 300 > sec) throw new Error('Token con fecha futura');
  if (claims.email_verified !== true && claims.email_verified !== 'true') throw new Error('El correo de Google no está verificado');
  if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string' || !claims.email) throw new Error('Token incompleto');
  return { sub: claims.sub, email: claims.email.toLowerCase(), name: claims.name || null };
}
module.exports = { verifyGoogleToken, resetCache };
