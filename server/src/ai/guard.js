// Grounding guardrail: an AI answer may only contain numbers that exist in the data we
// gave it. Anything else is treated as an invented stat and the answer is rejected.

const NUM_RE = /(?<![\w.])\d+(?:\.\d+)?(?![\w])/g;

export const normNum = (s) => String(Number(s));

/** All numbers mentioned in a piece of text (normalised: "08.50" -> "8.5"). */
export function numbersIn(text) {
  return (String(text).match(NUM_RE) || []).map(normNum);
}

/** Every number found anywhere inside a facts object, plus safe derived forms. */
export function allowedNumbers(facts, extra = []) {
  const set = new Set(['0', '1', '2', ...extra.map(normNum)]); // "1st/2nd innings", "one" etc.
  const walk = (v) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'number') {
      set.add(normNum(v));
      if (!Number.isInteger(v)) set.add(normNum(v.toFixed(1))); // 8.47 may be said as 8.5
    } else if (typeof v === 'string') {
      for (const n of numbersIn(v)) set.add(n);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(facts);
  return set;
}

/** Numbers in `text` that are not backed by `facts`. Empty array means grounded. */
export function ungroundedNumbers(text, facts, extra = []) {
  const allowed = allowedNumbers(facts, extra);
  return numbersIn(text).filter((n) => !allowed.has(n));
}

export const isGrounded = (text, facts, extra) => ungroundedNumbers(text, facts, extra).length === 0;
