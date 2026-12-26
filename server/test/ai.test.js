// The LLM paths, against a fake OpenAI-compatible server, so the guardrails are proven
// without a real API key: grounded output is used, invented numbers are thrown away,
// slow / failing models fall back to deterministic code.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createLlm } from '../src/ai/llm.js';
import { createCommentator, templateCommentary } from '../src/ai/commentary.js';
import { createAsker, buildFacts, REFUSAL } from '../src/ai/ask.js';
import { createModerator } from '../src/ai/moderation.js';
import { createSummariser } from '../src/ai/summary.js';
import { applyDelivery, newMatchState, scorecard } from '../src/engine/cricket.js';
import { DEMO_MATCH } from '../src/engine/teams.js';

let reply = 'ok';
let delay = 0;
let status = 200;
let lastBody = null;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    lastBody = JSON.parse(body);
    setTimeout(() => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: typeof reply === 'function' ? reply(lastBody) : reply } }] }));
    }, delay);
  });
});

const quiet = { info() {}, warn() {}, error() {}, debug() {} };
let llm;
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  llm = createLlm({ apiKey: 'test', baseUrl: `http://127.0.0.1:${server.address().port}/v1`, model: 'fake', pinned: true, timeoutMs: 500, rpm: 1000 }, quiet);
});
after(() => { server.closeAllConnections(); server.close(); });

const meta = { ...DEMO_MATCH, oversPerInnings: 5 };
function sampleBall() {
  const s = newMatchState(meta, 1, 5);
  applyDelivery(s, { runs: 1 });
  return { state: s, ball: applyDelivery(s, { runs: 6 }, { seq: 2 }) };
}

describe('commentary', () => {
  const c = () => createCommentator({ llm, store: {}, publish: async () => {}, log: quiet, timeoutMs: 500 });
  test('uses the AI line when it only states facts from the ball', async () => {
    reply = 'SIX! Dev Malhotra launches Pranav Kulkarni into the stands!';
    const { ball } = sampleBall();
    const r = await c().generate(ball);
    assert.equal(r.source, 'ai');
    assert.equal(r.text, reply);
    const sent = JSON.parse(lastBody.messages[1].content);
    assert.equal(sent.batter, ball.batter, 'the model only sees the ball record');
  });
  test('rejects a line with an invented number and falls back to the template', async () => {
    reply = 'SIX! That one travelled 98 metres, his 3rd of the night!';
    const { ball } = sampleBall();
    const r = await c().generate(ball);
    assert.equal(r.source, 'template');
    assert.equal(r.text, templateCommentary(ball));
  });
  test('a slow model never blocks: timeout -> template', async () => {
    delay = 800; reply = 'Too late';
    const { ball } = sampleBall();
    const t0 = Date.now();
    const r = await c().generate(ball);
    delay = 0;
    assert.equal(r.source, 'template');
    assert.ok(Date.now() - t0 < 800);
  });
});

describe('ask (LLM layer)', () => {
  const s = newMatchState(meta, 1, 5);
  [{ runs: 4 }, { runs: 1 }, { runs: 0 }, { runs: 6 }].forEach((o) => applyDelivery(s, o));
  const facts = buildFacts(meta, scorecard(s), []);
  const ask = (q, f) => createAsker({ llm, log: quiet })(q, f);

  test('grounded AI answer is returned', async () => {
    reply = JSON.stringify({ answerable: true, answer: `The first over has produced ${facts.innings[0].runs} runs so far.` });
    const r = await ask('how is the opening over going for them?', facts);
    assert.equal(r.source, 'ai');
  });
  test('an AI answer with a made-up number is refused', async () => {
    reply = JSON.stringify({ answerable: true, answer: 'They have a 73% chance of winning.' });
    const r = await ask('how are they placed?', facts);
    assert.equal(r.source, 'refusal');
    assert.equal(r.answer, REFUSAL);
  });
  test('the model saying "not answerable" becomes a refusal', async () => {
    reply = JSON.stringify({ answerable: false, answer: '' });
    assert.equal((await ask('what did the captain say at the toss?', facts)).answer, REFUSAL);
  });
  test('model down -> refusal, never a guess', async () => {
    status = 500;
    const r = await ask('what did the captain say at the toss?', facts);
    status = 200;
    assert.equal(r.answer, REFUSAL);
  });
});

describe('moderation (LLM layer)', () => {
  const moderate = (t) => createModerator({ llm, log: quiet })(t);
  test('blocks what the word list misses when the model says so', async () => {
    reply = '{"allowed": false, "reason": "personal insult"}';
    const r = await moderate('your family should be ashamed of you, you worthless clown');
    assert.equal(r.allowed, false);
    assert.equal(r.layer, 'ai');
  });
  test('allows normal banter', async () => {
    reply = '{"allowed": true, "reason": ""}';
    assert.equal((await moderate('Monsoons bowling is all over the place today')).allowed, true);
  });
  test('local filter still works if the model is down', async () => {
    status = 503;
    assert.equal((await moderate('you bastard')).allowed, false);
    assert.equal((await moderate('nice shot')).allowed, true);
    status = 200;
  });
});

describe('innings summary (G2)', () => {
  test('AI summary with an invented stat falls back to the deterministic 3 highlights', async () => {
    const s = newMatchState(meta, 1, 5);
    for (let i = 0; i < 30; i++) applyDelivery(s, { runs: i % 3 });
    const inn = buildFacts(meta, scorecard(s), []).innings[0];
    reply = JSON.stringify({ headline: 'Record 999 runs!', highlights: ['a', 'b', 'c'] });
    const r = await createSummariser({ llm, log: quiet })(inn, null);
    assert.equal(r.source, 'template');
    assert.equal(r.highlights.length, 3);
  });
});

describe('model selection', () => {
  test('picks a preferred model the key can use, and swaps when a model is retired', async () => {
    const asked = [];
    const srv = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'whisper-large-v3' }, { id: 'new-model' }, { id: 'other' }] }));
        const m = JSON.parse(body).model;
        asked.push(m);
        if (m !== 'new-model') { res.writeHead(404); return res.end(JSON.stringify({ error: { code: 'model_not_found' } })); }
        res.end(JSON.stringify({ choices: [{ message: { content: '<think>hmm</think>Hello' } }] }));
      });
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}/v1`;
    try {
      const auto = createLlm({ apiKey: 'k', baseUrl: base, model: 'retired', prefer: ['retired', 'new-model'], timeoutMs: 500, rpm: 100 }, quiet);
      assert.equal(await auto.chat({ system: 's', user: 'u' }), 'Hello', 'resolved at start, think tags stripped');
      assert.equal(auto.model, 'new-model');

      const pinned = createLlm({ apiKey: 'k', baseUrl: base, model: 'retired', pinned: true, prefer: ['new-model'], timeoutMs: 500, rpm: 100 }, quiet);
      assert.equal(await pinned.chat({ system: 's', user: 'u' }), null, 'first call hits the retired model');
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(await pinned.chat({ system: 's', user: 'u' }), 'Hello', 'then it switches to an available one');
    } finally { srv.closeAllConnections(); srv.close(); }
  });
});

describe('living inside a free plan', () => {
  // A provider with two models. `limits[model]` sets the status and headers it answers with.
  async function provider(limits, run, opts = {}) {
    const asked = [];
    const srv = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'big' }, { id: 'small' }] }));
        const m = JSON.parse(body).model;
        asked.push(m);
        const l = limits[m] || {};
        res.writeHead(l.status || 200, { 'content-type': 'application/json', ...l.headers });
        res.end(JSON.stringify({ choices: [{ message: { content: `from ${m}` } }] }));
      });
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const x = createLlm({ apiKey: 'k', baseUrl: `http://127.0.0.1:${srv.address().port}/v1`, model: 'big', prefer: ['big', 'small'], timeoutMs: 500, rpm: 1000, ...opts }, quiet);
    try { await x.ready; await run(x, asked); } finally { srv.closeAllConnections(); srv.close(); }
  }
  const low = { system: 's', user: 'u' };
  const high = { ...low, priority: 'high' };

  test('a 429 rests that model for as long as it asks; the next one takes over, then the best returns', async () => {
    const limits = { big: { status: 429, headers: { 'retry-after': '0.3' } } };
    await provider(limits, async (x, asked) => {
      assert.equal(await x.chat(high), 'from small', 'a waiting fan gets an answer from the next model');
      assert.equal(await x.chat(low), 'from small');
      assert.deepEqual(asked, ['big', 'small', 'small'], 'the limited model is left alone');
      limits.big = {};
      await new Promise((r) => setTimeout(r, 350));
      assert.equal(await x.chat(low), 'from big');
    });
  });

  test('every model at its limit: nothing more is sent, and it is not counted as a fault', async () => {
    const limited = { status: 429, headers: { 'retry-after': '30' } };
    await provider({ big: limited, small: limited }, async (x, asked) => {
      for (let i = 0; i < 20; i++) assert.equal(await x.chat(high), null);
      assert.equal(asked.length, 2);
      assert.equal(x.stats().failed, 0);
      assert.equal(x.stats().limited, 2);
    });
  });

  test('commentary stops while part of the day is left for fans', async () => {
    await provider({ big: { headers: { 'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-requests': '390' } } }, async (x, asked) => {
      assert.equal(await x.chat(low), 'from big');
      assert.equal(await x.chat(low), null, 'below 40% of the day');
      assert.equal(await x.chat(high), 'from big', 'moderation and Ask still work');
      assert.equal(asked.length, 2);
    });
  });

  test('other watched matches send only wickets, sixes and innings ends to the model', async () => {
    let calls = 0;
    const lines = [];
    const fake = { chat: async () => { calls++; return null; } };
    let watched = true;
    const c = createCommentator({ llm: fake, store: { setCommentary: async () => {} }, publish: async (_id, m) => lines.push(m), log: quiet, useAi: () => watched });
    const base = { ...sampleBall().ball, matchId: 'd07' };
    const send = async (x) => { c.enqueue({ ...base, isSix: false, isFour: false, isWicket: false, endOfInnings: false, ...x }); await new Promise((r) => setTimeout(r, 5)); };
    await send({ runs: 1 }); await send({ isFour: true }); await send({ endOfOver: true });
    assert.equal(calls, 0);
    await send({ isSix: true }); await send({ isWicket: true }); await send({ endOfInnings: true });
    assert.equal(calls, 3);
    watched = false;
    await send({ isWicket: true });
    assert.equal(calls, 3);
    assert.equal(lines.length, 7, 'every ball still gets a line');
  });

  test('the demo match asks the model for every ball while someone watches', async () => {
    let calls = 0;
    const c = createCommentator({ llm: { chat: async () => { calls++; return null; } }, store: { setCommentary: async () => {} }, publish: async () => {}, log: quiet, useAi: () => true });
    const base = { ...sampleBall().ball, matchId: 'demo', isSix: false, isFour: false, isWicket: false, endOfInnings: false };
    for (const x of [{ runs: 0 }, { runs: 1 }, { isFour: true }]) { c.enqueue({ ...base, ...x }); await new Promise((r) => setTimeout(r, 5)); }
    assert.equal(calls, 3);
  });
});
