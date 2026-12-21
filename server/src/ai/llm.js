// Minimal OpenAI-compatible chat client (Groq, Gemini, OpenRouter, OpenAI all speak it).
// - Hard timeout on every call.
// - A token-bucket budget (LLM_RPM) so free-tier rate limits are never hit; callers fall
//   back to deterministic code paths when `chat` returns null.
// - 'high' priority (moderation, Ask) may use the whole budget; 'low' priority
//   (per-ball commentary) leaves a reserve so a busy feed never starves user-facing calls.
export function createLlm(llm, log = console) {
  const enabled = !!(llm.apiKey && llm.baseUrl && llm.model);
  const capacity = Math.max(1, llm.rpm);
  let tokens = capacity;
  let last = Date.now();
  let failures = 0;
  let cooldownUntil = 0;
  const stats = { calls: 0, ok: 0, failed: 0, throttled: 0, lastError: null };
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

  // Ask the provider which models this key can use and pick the first preferred one.
  // Runs once at start (unless LLM_MODEL pins a model) and again if the model disappears.
  async function resolveModel(reason) {
    if (resolving) return resolving;
    resolving = (async () => {
      try {
        const res = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${llm.apiKey}` }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ids = ((await res.json())?.data || []).map((m) => String(m.id).replace(/^models\//, ''));
        const usable = ids.filter((id) => !/whisper|tts|guard|embed|vision|audio|transcri|image|moderation|prompt-guard|compound|playai|orpheus/i.test(id));
        const pick = (llm.prefer || []).find((id) => usable.includes(id)) || usable[0];
        if (pick && pick !== model) log.info?.(`[llm] using model ${pick}${reason ? ` (${reason})` : ''}`);
        if (pick) model = pick;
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

  async function chat({ system, user, maxTokens = 120, temperature = 0.7, priority = 'low', timeoutMs = llm.timeoutMs }) {
    if (!enabled) return null;
    if (Date.now() < cooldownUntil) { stats.throttled++; return null; }
    if (!take(priority)) { stats.throttled++; return null; }
    stats.calls++;
    await ready;
    try {
      // Reasoning models (gpt-oss, qwen3, r1...) think before answering: keep that short
      // and give them room, or the whole token budget goes on thinking and the reply is empty.
      const reasoning = /gpt-oss|qwen3|deepseek-r1|reason|thinking|o\d-mini/i.test(model);
      const body = {
        model,
        temperature,
        max_tokens: reasoning ? maxTokens + 700 : maxTokens,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      };
      if (reasoning && !noReasoningParam) body.reasoning_effort = /qwen3/i.test(model) ? 'none' : 'low';
      let res = await post(body, timeoutMs);
      if (res.status === 400 && body.reasoning_effort) {
        const t = await res.text();
        if (/reasoning/i.test(t)) { noReasoningParam = true; delete body.reasoning_effort; res = await post(body, timeoutMs); }
        else res = new Response(t, { status: 400 });
      }
      if (res.status === 429) {
        cooldownUntil = Date.now() + 20_000;
        throw new Error('rate limited (429)');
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
