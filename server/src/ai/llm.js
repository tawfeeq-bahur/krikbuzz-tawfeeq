// Minimal OpenAI-compatible chat client (Groq, Gemini, OpenRouter, OpenAI all speak it).
// - Hard timeout on every call.
// - A token-bucket budget (LLM_RPM) so free-tier rate limits are never hit; callers fall
//   back to deterministic code paths when `chat` returns null.
// - 'high' priority (moderation, Ask) may use the whole budget; 'low' priority
//   (commentary) leaves a reserve so a busy feed never starves user-facing calls.
// - The provider's own daily count (x-ratelimit headers) is respected the same way:
//   commentary stops while 40% of the day is still left for fans' chat and questions.
// - A 429 rests that model for as long as the provider asks, and the next preferred model
//   takes over if there is one, since each model has its own limits.
const DAY_RESERVE = 0.4;
const MAX_REST = 60 * 60_000;
export function createLlm(llm, log = console) {
  const enabled = !!(llm.apiKey && llm.baseUrl && llm.model);
  const capacity = Math.max(1, llm.rpm);
  let tokens = capacity;
  let last = Date.now();
  let failures = 0;
  let cooldownUntil = 0;
  let usable = []; // models this key can use, best first
  const resting = new Map(); // model -> time it may be asked again
  let day = null; // { left, limit, at } for the current model, from its last reply
  const stats = { calls: 0, ok: 0, failed: 0, throttled: 0, limited: 0, lastError: null };
  const base = String(llm.baseUrl || '').replace(/\/$/, '');
  let model = llm.model;
  let resolving = null;
  let noReasoningParam = false;
  const post = (body, timeoutMs) => fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${llm.apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const isResting = (id) => (resting.get(id) || 0) > Date.now();
  function useModel(id) { if (id !== model) { model = id; day = null; } }
  /** A 429: rest this model, and move to the next one that is not resting. */
  function rest(ms) {
    resting.set(model, Date.now() + ms);
    const next = llm.pinned ? null : usable.find((id) => !isResting(id));
    log.warn(`[llm] ${model} is at its limit, resting ${Math.round(ms / 1000)}s${next ? `, using ${next}` : ''}`);
    if (next) useModel(next);
  }
  /** Back to the best model as soon as it has rested. */
  function choose() {
    if (llm.pinned) return !isResting(model);
    const best = usable.find((id) => !isResting(id));
    if (best) useModel(best);
    return !isResting(model);
  }
  function note(headers) {
    const left = Number(headers.get('x-ratelimit-remaining-requests') ?? NaN);
    const limit = Number(headers.get('x-ratelimit-limit-requests') ?? NaN);
    if (left >= 0 && limit > 0) day = { left, limit, at: Date.now() };
  }
  // The daily allowance refills steadily, so what is left grows back between replies.
  const dayShare = () => (day ? Math.min(1, day.left / day.limit + (Date.now() - day.at) / 86_400_000) : 1);

  // Ask the provider which models this key can use and pick the first preferred one.
  // Runs once at start (unless LLM_MODEL pins a model) and again if the model disappears.
  async function resolveModel(reason) {
    if (resolving) return resolving;
    resolving = (async () => {
      try {
        const res = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${llm.apiKey}` }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ids = ((await res.json())?.data || []).map((m) => String(m.id).replace(/^models\//, ''));
        const open = ids.filter((id) => !/whisper|tts|guard|embed|vision|audio|transcri|image|moderation|prompt-guard|compound|playai|orpheus/i.test(id));
        usable = (llm.prefer || []).filter((id) => open.includes(id));
        const pick = usable.find((id) => !isResting(id)) || usable[0] || open[0];
        if (pick && pick !== model) log.info?.(`[llm] using model ${pick}${reason ? ` (${reason})` : ''}`);
        if (pick) useModel(pick);
      } catch (e) {
        log.warn(`[llm] could not list models: ${e.message}`);
      } finally {
        setTimeout(() => { resolving = null; }, 60_000).unref?.(); // at most one lookup a minute
      }
    })();
    return resolving;
  }
  const ready = enabled && !llm.pinned && typeof fetch === 'function' ? resolveModel('auto') : Promise.resolve();

  function take(priority) {
    const now = Date.now();
    tokens = Math.min(capacity, tokens + ((now - last) / 60_000) * capacity);
    last = now;
    const reserve = priority === 'high' ? 0 : Math.ceil(capacity * 0.3);
    if (tokens - 1 < reserve) return false;
    tokens -= 1;
    return true;
  }

  async function chat({ system, user, maxTokens = 120, temperature = 0.7, priority = 'low', timeoutMs = llm.timeoutMs, again = false }) {
    if (!enabled) return null;
    if (Date.now() < cooldownUntil || !choose()) { stats.throttled++; return null; }
    if ((priority !== 'high' && dayShare() < DAY_RESERVE) || !take(priority)) { stats.throttled++; return null; }
    stats.calls++;
    await ready;
    try {
      // Reasoning models (gpt-oss, qwen3, r1...) think before answering: keep that short
      // and give them room, or the whole token budget goes on thinking and the reply is empty.
      const reasoning = /gpt-oss|qwen3|deepseek-r1|reason|thinking|o\d-mini/i.test(model);
      const body = {
        model,
        temperature,
        max_tokens: reasoning ? maxTokens + 300 : maxTokens,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      };
      if (reasoning && !noReasoningParam) body.reasoning_effort = /qwen3/i.test(model) ? 'none' : 'low';
      let res = await post(body, timeoutMs);
      if (res.status === 400 && body.reasoning_effort) {
        const t = await res.text();
        if (/reasoning/i.test(t)) { noReasoningParam = true; delete body.reasoning_effort; res = await post(body, timeoutMs); }
        else res = new Response(t, { status: 400 });
      }
      if (body.model === model) note(res.headers);
      if (res.status === 429) {
        const wait = Number(res.headers.get('retry-after'));
        stats.limited++;
        stats.lastError = 'rate limited (429)';
        if (body.model === model) rest(Math.min(MAX_REST, wait > 0 ? wait * 1000 : 60_000));
        // A fan is waiting on a high priority call: ask the model that took over, once.
        if (priority === 'high' && !again && !isResting(model)) return chat({ system, user, maxTokens, temperature, priority, timeoutMs, again: true });
        return null; // not a fault, so it does not trip the circuit breaker
      }
      if (!res.ok) {
        const body = (await res.text()).slice(0, 200);
        if (res.status === 404 || /model_not_found|decommissioned|does not exist/i.test(body)) {
          resolveModel(`${model} unavailable`);
        }
        throw new Error(`HTTP ${res.status}: ${body}`);
      }
      const data = await res.json();
      // Reasoning models may wrap their thinking in <think> tags - never show that to fans.
      const text = data?.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (!text) throw new Error('empty completion');
      stats.ok++;
      failures = 0;
      return text;
    } catch (e) {
      stats.failed++;
      stats.lastError = String(e.name === 'TimeoutError' ? 'timeout' : e.message).replace(/(sk|gsk|AIza)[\w-]{6,}/g, '[key]').slice(0, 160);
      failures++;
      if (failures >= 5) cooldownUntil = Date.now() + 30_000; // circuit breaker
      log.warn(`[llm] ${e.name === 'TimeoutError' ? 'timeout' : e.message}`);
      return null;
    }
  }

  return {
    enabled, provider: llm.provider, chat, ready,
    get model() { return model; },
    stats: () => ({ enabled, provider: llm.provider, model, ...stats }),
  };
}

/** Pull the first JSON object out of a model reply (models love code fences). */
export function parseJsonReply(text) {
  if (!text) return null;
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
