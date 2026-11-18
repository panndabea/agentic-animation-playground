import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map(); const smem = new Map();
const store = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
globalThis.localStorage = store(mem); globalThis.sessionStorage = store(smem);
const { makeService, keys, parseModelJson, redact, validateBaseUrl, normalizeProfile, AIError } = await import('../../js/core/ai.js');

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status, error) => ({ ok: false, status, json: async () => ({ error }) });
function fake(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => { const c = { url, init, body: init.body ? JSON.parse(init.body) : null }; calls.push(c); return handler(c, calls.length); };
  return { calls, svc: makeService({ fetchImpl }) };
}
const chatReply = (content, usage) => ok({ choices: [{ message: { content } }], ...(usage ? { usage } : {}) });
beforeEach(() => { mem.clear(); smem.clear(); for (const id of ['nebius', 'oa', 'or', 'cu']) keys.forget(id); });

test('legacy Nebius configuration keeps working (key + model migrate)', async () => {
  smem.set('aap.nebius.key', 'nb-legacy-key-123456');
  mem.set('aap.nebius.settings', JSON.stringify({ model: 'meta/legacy' }));
  const { svc, calls } = fake(() => chatReply('{"a":1}'));
  assert.equal(svc.active().provider, 'nebius');
  assert.equal(svc.modelFor('director_direction'), 'meta/legacy');
  const r = await svc.generate({ task: 'director_direction', messages: [{ role: 'user', content: 'x' }] });
  assert.equal(r.text, '{"a":1}');
  assert.equal(calls[0].url, 'https://api.tokenfactory.nebius.com/v1/chat/completions');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer nb-legacy-key-123456');
  assert.equal(calls[0].body.max_tokens, 2000);
  assert.deepEqual(calls[0].body.response_format, { type: 'json_object' });
  assert.deepEqual({ provider: r.provenance.provider, model: r.provenance.model, task: r.provenance.task, status: r.provenance.status }, { provider: 'nebius', model: 'meta/legacy', task: 'director_direction', status: 'ok' });
});

test('keys are memory-only by default; profiles never contain them', () => {
  const { svc } = fake(() => ok({}));
  const p = svc.upsert({ id: 'oa', provider: 'openai', model: 'gpt-x' });
  keys.set(p.id, 'sk-memory-only-abcdef');
  assert.equal(keys.where('oa'), 'memory');
  assert.ok(![...mem.values()].some((v) => v.includes('sk-memory-only')));
  keys.set(p.id, 'sk-persist-abcdef', true);
  assert.equal(keys.where('oa'), 'device');
  assert.ok(!mem.get('aap.ai.profiles').includes('sk-'));
  keys.forget('oa');
  assert.ok(![...mem.values()].some((v) => v.includes('sk-persist')));
});

test('OpenAI and OpenRouter adapters: endpoints, headers, token param', async () => {
  const { svc, calls } = fake(() => chatReply('{"ok":true}', { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8, cost: 0.0001 }));
  svc.upsert({ id: 'oa', provider: 'openai', model: 'gpt-x' }); keys.set('oa', 'sk-openai-abcdef');
  svc.upsert({ id: 'or', provider: 'openrouter', model: 'vendor/m' }); keys.set('or', 'sk-or-v1-abcdef');
  svc.select('oa'); const a = await svc.generate({ task: 't', messages: [] });
  svc.select('or'); await svc.generate({ task: 't', messages: [] });
  assert.equal(calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(calls[0].body.max_completion_tokens, 2000);
  assert.equal(calls[1].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer sk-or-v1-abcdef');
  assert.equal(calls[1].init.headers['X-Title'], 'Agentic Previs');
  assert.deepEqual(a.usage, { input: 5, output: 3, total: 8, cost: 0.0001 });
  assert.equal(calls[0].init.credentials, 'omit');
});

test('OpenAI Responses protocol', async () => {
  const { svc, calls } = fake(() => ok({ output: [{ content: [{ type: 'output_text', text: '{"x":2}' }] }], usage: { input_tokens: 4, output_tokens: 2 } }));
  svc.upsert({ id: 'oa', provider: 'openai', model: 'gpt-x', protocol: 'responses' }); keys.set('oa', 'sk-openai-abcdef'); svc.select('oa');
  const r = await svc.generate({ task: 't', messages: [{ role: 'user', content: 'hi' }], schema: { type: 'object' } });
  assert.equal(calls[0].url, 'https://api.openai.com/v1/responses');
  assert.deepEqual(calls[0].body.text.format, { type: 'json_object' });
  assert.equal(r.text, '{"x":2}'); assert.equal(r.usage.total, 6);
});

test('structured-output ladder: json_schema → json_object → text; temperature dropped when rejected', async () => {
  const { svc, calls } = fake((c, n) => {
    if (c.body.response_format?.type === 'json_schema') return fail(400, { message: 'response_format json_schema is not supported' });
    if (c.body.temperature != null) return fail(400, { message: 'Unsupported value: temperature' });
    if (c.body.response_format) return fail(400, { message: "Invalid parameter: 'response_format'" });
    return chatReply('Sure! {"ok":true}');
  });
  svc.upsert({ id: 'cu', provider: 'custom', baseUrl: 'https://llm.example.com/v1', model: 'm', structured: 'json_schema' }); keys.set('cu', 'sk-custom-abcdef'); svc.select('cu');
  const r = await svc.generate({ task: 'x', messages: [], schema: { type: 'object' } });
  assert.equal(r.provenance.structured, 'text');
  assert.deepEqual(parseModelJson(r.text), { ok: true });
  assert.equal(calls.length, 4);
});

test('model discovery reads OpenRouter capabilities and flags models without JSON mode', async () => {
  const { svc } = fake(() => ok({ data: [{ id: 'b/plain', supported_parameters: ['temperature'] }, { id: 'a/smart', supported_parameters: ['response_format', 'structured_outputs'] }] }));
  const p = svc.upsert({ id: 'or', provider: 'openrouter' }); keys.set('or', 'sk-or-abcdefgh');
  const ms = await svc.listModels(p);
  assert.deepEqual(ms.map((m) => [m.id, m.structured]), [['a/smart', 'json_schema'], ['b/plain', 'none']]);
  assert.equal(svc.profile('or').modelCaps['a/smart'], 'json_schema');
});

test('errors are classified and never contain the key', async () => {
  const key = 'sk-secret-SHOULD-NOT-LEAK-1234';
  const cases = [[401, { message: `Incorrect API key provided: ${key}` }, 'auth'], [429, { message: 'Rate limit' }, 'rate_limit'], [402, { message: 'Insufficient credits' }, 'credits'],
    [404, { message: 'The model `nope` does not exist' }, 'model'], [400, { message: "This model's maximum context length is 8192 tokens" }, 'context'], [404, { message: 'Not Found' }, 'endpoint']];
  for (const [status, err, kind] of cases) {
    const { svc } = fake(() => fail(status, err));
    svc.upsert({ id: 'oa', provider: 'openai', model: 'm', structured: 'text' }); keys.set('oa', key); svc.select('oa');
    await assert.rejects(svc.generate({ task: 't', messages: [] }), (e) => { assert.ok(e instanceof AIError); assert.equal(e.kind, kind, e.message); assert.ok(!e.message.includes(key)); assert.equal(e.provenance.status, kind); return true; });
  }
  const { svc } = fake(() => { throw new TypeError('Failed to fetch'); });
  svc.upsert({ id: 'oa', provider: 'openai', model: 'm' }); keys.set('oa', key); svc.select('oa');
  await assert.rejects(svc.generate({ task: 't', messages: [] }), (e) => e.kind === 'network' && /CORS/.test(e.message));
});

test('timeout is reported as such', async () => {
  const { svc } = fake((c) => new Promise((_, rej) => c.init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
  const p = svc.upsert({ id: 'oa', provider: 'openai', model: 'm' }); keys.set('oa', 'sk-openai-abcdef');
  await assert.rejects(svc.request(p, 'models', {}, { timeoutMs: 20 }), (e) => e.kind === 'timeout');
});

test('a key is never sent outside its profile base URL; changing the URL forgets the key', async () => {
  const { svc, calls } = fake(() => ok({ data: [] }));
  const p = svc.upsert({ id: 'cu', provider: 'custom', baseUrl: 'https://llm.example.com/v1', model: 'm' }); keys.set('cu', 'sk-custom-abcdef');
  await assert.rejects(svc.request(p, 'https://evil.example.org/steal'), /outside/);
  await assert.rejects(svc.request(p, '../admin'), /outside/);
  assert.equal(calls.length, 0);
  svc.upsert({ ...p, baseUrl: 'https://other.example.com/v1' });
  assert.equal(keys.get('cu'), '');
});

test('custom base URL validation and secret headers', () => {
  assert.equal(validateBaseUrl('https://x.example/v1'), null);
  assert.match(validateBaseUrl('http://x.example/v1'), /HTTPS/);
  assert.equal(validateBaseUrl('http://localhost:8080/v1'), null);
  assert.match(validateBaseUrl('https://u:p@x.example/v1'), /credentials/);
  const p = normalizeProfile({ provider: 'custom', headers: [{ name: 'X-Api-Key', value: 'leak' }, { name: 'X-Org', value: 'acme' }, { name: 'bad header', value: 'x' }] });
  assert.deepEqual(p.headers, [{ name: 'X-Api-Key', secret: true, value: '' }, { name: 'X-Org', secret: false, value: 'acme' }]);
  const { svc } = fake(() => ok({}));
  assert.throws(() => svc.upsert({ provider: 'custom', baseUrl: 'ftp://x' }), /full URL|HTTPS/);
});

test('switching providers changes nothing but the active id', () => {
  const { svc } = fake(() => ok({}));
  svc.upsert({ id: 'oa', provider: 'openai', model: 'gpt-x' });
  const before = JSON.stringify(svc.profiles());
  svc.select('oa'); svc.select('nebius');
  assert.equal(JSON.stringify(svc.profiles()), before);
  assert.throws(() => { svc.remove('oa'); svc.remove('nebius'); }, /at least one/);
});

test('redact and parseModelJson', () => {
  assert.equal(redact('Bearer sk-abc123456789 and sk-proj-abcdefghij', []), 'Bearer [redacted] and [redacted]');
  assert.deepEqual(parseModelJson('<think>{"no":1}</think>```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => parseModelJson('no json'), /no JSON/);
});

test('review fixes: no redirects, key replacement keeps secret headers, stale profiles refused, late cancel', async () => {
  const { svc, calls } = fake(() => ok({ data: [] }));
  const p = svc.upsert({ id: 'cu', provider: 'custom', baseUrl: 'https://llm.example.com/v1', model: 'm', headers: [{ name: 'X-Api-Key', secret: true }] });
  keys.setHeader('cu', 'X-Api-Key', 'hdr-secret'); keys.set('cu', 'sk-custom-abcdef');
  keys.set('cu', 'sk-custom-replaced');
  await svc.request(p, 'models');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.headers['X-Api-Key'], 'hdr-secret');
  svc.upsert({ ...p, baseUrl: 'https://new.example.com/v1' }); keys.set('cu', 'sk-new-endpoint-key');
  await assert.rejects(svc.request(p, 'models'), /base URL changed/);
  assert.equal(calls.length, 1);
  const ctrl = new AbortController();
  const { svc: s2 } = fake(() => ({ ok: true, status: 200, json: async () => { ctrl.abort(); return { data: [] }; } }));
  const q = s2.upsert({ id: 'oa', provider: 'openai', model: 'm' }); keys.set('oa', 'sk-openai-abcdef');
  await assert.rejects(s2.request(q, 'models', {}, { signal: ctrl.signal }), (e) => e.name === 'AbortError');
});
