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
  const stats = { calls: 0, ok: 0, failed: 0, throttled: 0 };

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
    try {
      const res = await fetch(`${llm.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${llm.apiKey}` },
        body: JSON.stringify({
          model: llm.model,
          temperature,
          max_tokens: maxTokens,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429) {
        cooldownUntil = Date.now() + 20_000;
        throw new Error('rate limited (429)');
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('empty completion');
      stats.ok++;
      failures = 0;
      return text;
    } catch (e) {
      stats.failed++;
      failures++;
      if (failures >= 5) cooldownUntil = Date.now() + 30_000; // circuit breaker
      log.warn(`[llm] ${e.name === 'TimeoutError' ? 'timeout' : e.message}`);
      return null;
    }
  }

  return { enabled, provider: llm.provider, model: llm.model, chat, stats: () => ({ enabled, provider: llm.provider, model: llm.model, ...stats }) };
}

/** Pull the first JSON object out of a model reply (models love code fences). */
export function parseJsonReply(text) {
  if (!text) return null;
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
