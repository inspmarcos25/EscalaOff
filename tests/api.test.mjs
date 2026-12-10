import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../netlify/lib/core.mjs';

function memStore() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async delete(k) { m.delete(k); },
  };
}

const CLIENT = 'cliente.apps.googleusercontent.com';
let clock = Date.UTC(2026, 11, 10);

function setup(clientId = CLIENT) {
  const stores = { sessions: memStore(), userdata: memStore(), accounts: memStore() };
  const fetchFn = async (url) => {
    const tok = decodeURIComponent(url.split('id_token=')[1]);
    if (tok === 'bom') return Response.json({ aud: CLIENT, iss: 'https://accounts.google.com', exp: String(clock / 1000 + 3600), email_verified: 'true', sub: '123', email: 'a@gmail.com', name: 'Ana', picture: 'https://x/p.png' });
    if (tok === 'outro-app') return Response.json({ aud: 'outro', iss: 'accounts.google.com', exp: String(clock / 1000 + 3600), email_verified: 'true', sub: '9' });
    if (tok === 'vencido') return Response.json({ aud: CLIENT, iss: 'accounts.google.com', exp: String(clock / 1000 - 10), email_verified: 'true', sub: '9' });
    return new Response('{}', { status: 400 });
  };
  const h = createHandler({ ...stores, clientId, fetchFn, now: () => clock });
  const call = (method, path, body, token) => h(new Request('https://x.app/api/' + path, {
    method, headers: token ? { authorization: 'Bearer ' + token } : {}, body: body === undefined ? undefined : JSON.stringify(body),
  })).then(async (r) => ({ status: r.status, body: await r.json() }));
  return { call, stores };
}

test('config informa o client id', async () => {
  const { call } = setup();
  assert.deepEqual((await call('GET', 'config')).body, { googleClientId: CLIENT });
  assert.equal((await setup('').call('POST', 'login', { credential: 'bom' })).status, 503);
});

test('login com Google: aceita token válido e recusa os outros', async () => {
  const { call } = setup();
  const ok = await call('POST', 'login', { credential: 'bom' });
  assert.equal(ok.status, 200);
  assert.match(ok.body.token, /^[a-f0-9]{64}$/);
  assert.deepEqual(ok.body.user, { email: 'a@gmail.com', name: 'Ana', picture: 'https://x/p.png', provider: 'google' });
  for (const c of ['outro-app', 'vencido', 'falso']) assert.equal((await call('POST', 'login', { credential: c })).status, 401, c);
  assert.equal((await call('GET', 'me', undefined, ok.body.token)).body.user.email, 'a@gmail.com');
});

test('dados ficam separados por conta e exigem sessão', async () => {
  const { call } = setup();
  const g = (await call('POST', 'login', { credential: 'bom' })).body.token;
  const e = (await call('POST', 'register', { name: 'Bia', email: 'Bia@Mail.com ', password: 'senha-forte' })).body.token;
  assert.equal((await call('GET', 'data')).status, 401);
  assert.equal((await call('GET', 'data', undefined, 'f'.repeat(64))).status, 401);
  assert.deepEqual((await call('GET', 'data', undefined, g)).body, { exists: false });
  assert.equal((await call('PUT', 'data', { json: '{"a":1}', updatedAt: 5 }, g)).status, 200);
  assert.deepEqual((await call('GET', 'data', undefined, g)).body, { exists: true, json: '{"a":1}', updatedAt: 5 });
  assert.deepEqual((await call('GET', 'data', undefined, e)).body, { exists: false });
  assert.equal((await call('PUT', 'data', { json: 'não é json' }, g)).status, 400);
});

test('cadastro, entrada com e-mail, bloqueio e saída', async () => {
  const { call } = setup();
  assert.equal((await call('POST', 'register', { email: 'ruim', password: 'senha-forte' })).status, 400);
  assert.equal((await call('POST', 'register', { email: 'c@d.com', password: 'curta' })).status, 400);
  const r = await call('POST', 'register', { name: 'Caio', email: 'c@d.com', password: 'senha-forte' });
  assert.equal(r.status, 200);
  assert.match(r.body.recoveryCode, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  assert.equal((await call('POST', 'register', { email: 'C@D.com', password: 'outra-senha' })).status, 409);
  const ok = await call('POST', 'login-email', { email: ' C@d.com', password: 'senha-forte' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.name, 'Caio');
  assert.equal((await call('POST', 'login-email', { email: 'x@d.com', password: 'senha-forte' })).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'login-email', { email: 'c@d.com', password: 'errada!!' })).status, 401);
  assert.equal((await call('POST', 'login-email', { email: 'c@d.com', password: 'senha-forte' })).status, 429);
  clock += 16 * 60 * 1000;
  assert.equal((await call('POST', 'login-email', { email: 'c@d.com', password: 'senha-forte' })).status, 200);
  assert.equal((await call('POST', 'logout', undefined, ok.body.token)).status, 200);
  assert.equal((await call('GET', 'me', undefined, ok.body.token)).status, 401);
});

test('recuperação com código troca a senha e gera um código novo', async () => {
  const { call, stores } = setup();
  const r = await call('POST', 'register', { email: 'e@f.com', password: 'senha-antiga' });
  const code = r.body.recoveryCode;
  const acc = [...stores.accounts.m.values()][0];
  assert.ok(!acc.includes('senha-antiga') && !acc.includes(code), 'senha e código não ficam em texto puro');
  assert.equal((await call('POST', 'recover', { email: 'e@f.com', code: 'AAAA-AAAA-AAAA-AAAA', password: 'senha-nova!' })).status, 401);
  const rec = await call('POST', 'recover', { email: 'e@f.com', code: code.toLowerCase().replace(/-/g, ' '), password: 'senha-nova!' });
  assert.equal(rec.status, 200);
  assert.notEqual(rec.body.recoveryCode, code);
  assert.equal((await call('POST', 'login-email', { email: 'e@f.com', password: 'senha-antiga' })).status, 401);
  assert.equal((await call('POST', 'login-email', { email: 'e@f.com', password: 'senha-nova!' })).status, 200);
  assert.equal((await call('POST', 'recover', { email: 'e@f.com', code, password: 'mais-uma-1' })).status, 401, 'código antigo não vale mais');
});

test('sessão vencida é recusada', async () => {
  const { call } = setup();
  const t = (await call('POST', 'login', { credential: 'bom' })).body.token;
  clock += 91 * 864e5;
  assert.equal((await call('GET', 'me', undefined, t)).status, 401);
});

test('radar: filtra matrículas brasileiras, converte unidades e usa cache', async () => {
  const { parseStates } = await import('../netlify/lib/core.mjs');
  const cache = memStore();
  let calls = 0;
  const sample = { time: 1000, states: [
    ['e48a1b', 'PRCGF   ', 'Brazil', 990, 995, -40.9, -22.4, 304.8, false, 61.7, 123.4, 0, null, 320, '1234', false, 0, 8],
    ['abc123', 'TAM3301 ', 'Brazil', 990, 999, -43.2, -23.1, 10000, false, 230, 50, 0, null, 10000, null, false, 0, 4],
    ['e40000', 'PSBTL   ', 'Brazil', 990, 980, -41.1, -21.9, 0, true, 0, 0, 0, null, 0, null, false, 0, 0],
    ['e40001', '', 'Brazil', 990, 980, null, null, 0, true, 0, 0, 0, null, 0, null, false, 0, 8],
  ] };
  const list = parseStates(sample, 1000);
  assert.deepEqual(list.map((a) => a.registration), ['PR-CGF', 'PS-BTL']);
  assert.deepEqual([list[0].altitudeFt, list[0].speedKt, list[0].ageSec, list[0].onGround], [1000, 120, 5, false]);

  const h = createHandler({ ...{ sessions: memStore(), userdata: memStore(), accounts: memStore() }, cache, clientId: '',
    fetchFn: async () => { calls++; return Response.json(sample); }, now: () => clock });
  const get = () => h(new Request('https://x.app/api/radar')).then(async (r) => ({ status: r.status, body: await r.json() }));
  const a = await get();
  assert.equal(a.status, 200);
  assert.equal(a.body.aircraft.length, 2);
  await get();
  assert.equal(calls, 1, 'segunda chamada vem do cache');
  clock += 61 * 1000;
  await get();
  assert.equal(calls, 2);

  const broken = createHandler({ sessions: memStore(), userdata: memStore(), accounts: memStore(), cache: memStore(), clientId: '',
    fetchFn: async () => new Response('x', { status: 503 }), now: () => clock });
  const r = await broken(new Request('https://x.app/api/radar'));
  assert.equal(r.status, 502);
});
