/* EscalaOff — API de contas (Google ou e-mail e senha) e dados por conta.
 *  GET  /api/config                     -> { googleClientId }
 *  POST /api/login          {credential}             -> entra com Google
 *  POST /api/register       {name,email,password}    -> cria conta com e-mail (devolve código de recuperação)
 *  POST /api/login-email    {email,password}         -> entra com e-mail
 *  POST /api/recover        {email,code,password}    -> troca a senha com o código de recuperação
 *  POST /api/logout | GET /api/me | GET,PUT /api/data  (com "Authorization: Bearer <sessão>")
 * Armazenamento, fetch e relógio chegam por parâmetro para poder testar. */

const SESSION_DAYS = 90;
const MAX_BODY = 1024 * 1024; // 1 MB por conta
const PBKDF2_ITER = 210000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

function randomHex(n) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return hex(bytes);
}

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

async function pbkdf2(secret, saltHex, iterations = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Código de recuperação legível: XXXX-XXXX-XXXX-XXXX (sem 0/O/1/I)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function recoveryCode() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const s = Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
  return s.match(/.{4}/g).join('-');
}
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normEmail = (e) => String(e || '').trim().toLowerCase();

/** Confere um ID token do Google no endpoint oficial e devolve o perfil. */
export async function verifyGoogleToken(credential, { clientId, fetchFn, now }) {
  if (!credential || typeof credential !== 'string' || credential.length > 4096) throw new Error('token_invalido');
  const res = await fetchFn('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential));
  if (!res.ok) throw new Error('token_invalido');
  const info = await res.json();
  if (info.aud !== clientId) throw new Error('token_de_outro_app');
  if (!GOOGLE_ISSUERS.includes(info.iss)) throw new Error('token_invalido');
  if (Number(info.exp) * 1000 < now()) throw new Error('token_expirado');
  if (String(info.email_verified) !== 'true') throw new Error('email_nao_verificado');
  if (!info.sub) throw new Error('token_invalido');
  return { sub: String(info.sub), email: info.email || '', name: info.name || info.given_name || '', picture: info.picture || '' };
}

// ---------- Radar (OpenSky Network) ----------
// Área das bacias de Santos e Campos (e parte do Espírito Santo).
export const RADAR_BOX = { lamin: -27, lomin: -48.6, lamax: -18.5, lomax: -37 };
const RADAR_TTL = 60 * 1000;
const BR_REG = /^P[PRSTU][A-Z]{3}$/; // matrícula brasileira usada como indicativo (ex.: PRCGF)
const OPENSKY_TOKEN_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

export function parseStates(json, nowSec) {
  const out = [];
  for (const st of (json && json.states) || []) {
    const callsign = String(st[1] || '').trim().toUpperCase();
    const isReg = BR_REG.test(callsign);
    const rotor = st[17] === 8;
    if (!isReg && !(rotor && st[2] === 'Brazil')) continue;
    if (st[5] == null || st[6] == null) continue;
    out.push({
      icao24: String(st[0] || ''),
      callsign,
      registration: isReg ? `${callsign.slice(0, 2)}-${callsign.slice(2)}` : '',
      lat: Math.round(st[6] * 1e4) / 1e4,
      lon: Math.round(st[5] * 1e4) / 1e4,
      altitudeFt: st[7] != null ? Math.round(st[7] * 3.28084 / 10) * 10 : null,
      speedKt: st[9] != null ? Math.round(st[9] * 1.94384) : null,
      heading: st[10] != null ? Math.round(st[10]) : null,
      onGround: !!st[8],
      rotorcraft: rotor,
      ageSec: Math.max(0, Math.round(nowSec - (st[4] || nowSec))),
    });
  }
  return out.sort((a, b) => (a.onGround - b.onGround) || a.callsign.localeCompare(b.callsign));
}

const publicUser = (u) => ({ email: u.email, name: u.name, picture: u.picture || '', provider: u.provider });

export function createHandler({ sessions, userdata, accounts, cache, clientId, opensky = {}, fetchFn = fetch, now = Date.now }) {
  async function openskyToken() {
    if (!opensky.clientId || !opensky.clientSecret) return null;
    const saved = cache && (await cache.get('opensky-token', { type: 'json' }));
    if (saved && saved.expires > now() + 30000) return saved.token;
    const res = await fetchFn(OPENSKY_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: opensky.clientId, client_secret: opensky.clientSecret }).toString(),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (cache) await cache.setJSON('opensky-token', { token: j.access_token, expires: now() + (j.expires_in || 1800) * 1000 });
    return j.access_token;
  }

  async function radar() {
    const saved = cache && (await cache.get('radar', { type: 'json' }));
    if (saved && now() - saved.fetchedAt < RADAR_TTL) return json(200, saved.body);
    try {
      const qs = new URLSearchParams(Object.entries(RADAR_BOX).map(([k, v]) => [k, String(v)]).concat([['extended', '1']]));
      const token = await openskyToken().catch(() => null);
      const res = await fetchFn('https://opensky-network.org/api/states/all?' + qs, {
        headers: token ? { authorization: 'Bearer ' + token } : {},
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error('opensky_' + res.status);
      const data = await res.json();
      const time = data.time || Math.round(now() / 1000);
      const body = { time, source: 'OpenSky Network', box: RADAR_BOX, aircraft: parseStates(data, time) };
      if (cache) await cache.setJSON('radar', { fetchedAt: now(), body });
      return json(200, body);
    } catch (e) {
      if (saved && now() - saved.fetchedAt < 15 * 60 * 1000) return json(200, { ...saved.body, stale: true });
      return json(502, { error: 'radar_indisponivel', detail: String(e && e.message || e).slice(0, 80) });
    }
  }

  async function openSession(user) {
    const token = randomHex(32);
    const expires = now() + SESSION_DAYS * 864e5;
    await sessions.setJSON(await sha256(token), { ...user, expires });
    return { token, expires, user: publicUser(user) };
  }

  async function sessionFrom(req) {
    const m = /^Bearer\s+([a-f0-9]{64})$/i.exec(req.headers.get('authorization') || '');
    if (!m) return null;
    const key = await sha256(m[1].toLowerCase());
    const s = await sessions.get(key, { type: 'json' });
    if (!s) return null;
    if (s.expires < now()) { await sessions.delete(key); return null; }
    return { key, ...s };
  }

  async function readBody(req) {
    const text = await req.text();
    if (text.length > MAX_BODY) return { error: json(413, { error: 'dados_grandes_demais' }) };
    try { return { body: JSON.parse(text) || {} }; } catch (e) { return { error: json(400, { error: 'pedido_invalido' }) }; }
  }

  const accountKey = (email) => sha256('email:' + email);

  function checkPassword(pw) {
    return typeof pw === 'string' && pw.length >= 8 && pw.length <= 200;
  }

  return async function handle(req) {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
    try {
      if (route === 'config' && req.method === 'GET') {
        return json(200, { googleClientId: clientId || null });
      }

      if (route === 'radar' && req.method === 'GET') return await radar();

      if (req.method === 'POST' && ['login', 'register', 'login-email', 'recover'].includes(route)) {
        const { body, error } = await readBody(req);
        if (error) return error;

        if (route === 'login') {
          if (!clientId) return json(503, { error: 'google_nao_configurado' });
          let g;
          try { g = await verifyGoogleToken(body.credential, { clientId, fetchFn, now }); }
          catch (e) { return json(401, { error: e.message || 'token_invalido' }); }
          return json(200, await openSession({ uid: 'google-' + g.sub, provider: 'google', email: g.email, name: g.name, picture: g.picture }));
        }

        const email = normEmail(body.email);
        if (!EMAIL_RE.test(email)) return json(400, { error: 'email_invalido' });
        const key = await accountKey(email);

        if (route === 'register') {
          if (!checkPassword(body.password)) return json(400, { error: 'senha_curta' });
          if (await accounts.get(key, { type: 'json' })) return json(409, { error: 'email_ja_cadastrado' });
          const code = recoveryCode();
          const salt = randomHex(16);
          const rsalt = randomHex(16);
          const name = String(body.name || '').trim().slice(0, 80) || email.split('@')[0];
          const acc = {
            uid: 'email-' + randomHex(12), email, name, salt, hash: await pbkdf2(body.password, salt),
            rsalt, rhash: await pbkdf2(normCode(code), rsalt), fails: 0, lockedUntil: 0, created: now(),
          };
          await accounts.setJSON(key, acc);
          const s = await openSession({ uid: acc.uid, provider: 'email', email, name });
          return json(200, { ...s, recoveryCode: code });
        }

        const acc = await accounts.get(key, { type: 'json' });
        if (acc && acc.lockedUntil > now()) return json(429, { error: 'muitas_tentativas', retryAt: acc.lockedUntil });

        const fail = async () => {
          if (acc) {
            acc.fails = (acc.fails || 0) + 1;
            if (acc.fails >= MAX_FAILS) { acc.fails = 0; acc.lockedUntil = now() + LOCK_MS; }
            await accounts.setJSON(key, acc);
          }
        };

        if (route === 'login-email') {
          const ok = acc && typeof body.password === 'string' && sameHex(await pbkdf2(body.password, acc.salt), acc.hash);
          if (!ok) { await fail(); return json(401, { error: 'credenciais_invalidas' }); }
          acc.fails = 0; acc.lockedUntil = 0;
          await accounts.setJSON(key, acc);
          return json(200, await openSession({ uid: acc.uid, provider: 'email', email: acc.email, name: acc.name }));
        }

        if (route === 'recover') {
          if (!checkPassword(body.password)) return json(400, { error: 'senha_curta' });
          const ok = acc && sameHex(await pbkdf2(normCode(body.code), acc.rsalt), acc.rhash);
          if (!ok) { await fail(); return json(401, { error: 'codigo_invalido' }); }
          const code = recoveryCode(); // o código usado deixa de valer
          acc.salt = randomHex(16); acc.hash = await pbkdf2(body.password, acc.salt);
          acc.rsalt = randomHex(16); acc.rhash = await pbkdf2(normCode(code), acc.rsalt);
          acc.fails = 0; acc.lockedUntil = 0;
          await accounts.setJSON(key, acc);
          const s = await openSession({ uid: acc.uid, provider: 'email', email: acc.email, name: acc.name });
          return json(200, { ...s, recoveryCode: code });
        }
      }

      const session = await sessionFrom(req);
      if (!session) return json(401, { error: 'sessao_invalida' });

      if (route === 'logout' && req.method === 'POST') {
        await sessions.delete(session.key);
        return json(200, { ok: true });
      }

      if (route === 'me' && req.method === 'GET') return json(200, { user: publicUser(session) });

      if (route === 'data') {
        if (req.method === 'GET') {
          const doc = await userdata.get(session.uid, { type: 'json' });
          return json(200, doc ? { exists: true, json: doc.json, updatedAt: doc.updatedAt || 0 } : { exists: false });
        }
        if (req.method === 'PUT') {
          const { body, error } = await readBody(req);
          if (error) return error;
          if (typeof body.json !== 'string') return json(400, { error: 'pedido_invalido' });
          try { JSON.parse(body.json); } catch (e) { return json(400, { error: 'pedido_invalido' }); }
          const updatedAt = Number(body.updatedAt) || now();
          await userdata.setJSON(session.uid, { json: body.json, updatedAt, savedAt: now() });
          return json(200, { ok: true, updatedAt });
        }
      }

      return json(404, { error: 'nao_encontrado' });
    } catch (e) {
      return json(500, { error: 'erro_interno' });
    }
  };
}
