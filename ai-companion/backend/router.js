// Phase 4: Multi-model routing.
// Not every message needs the strongest, most expensive model. Short/simple
// chat ("hey", "lol", "thanks") can go to a fast, cheap model. Anything with
// real substance (advice, emotional topics, longer messages) goes to the
// stronger model. This is the same principle real production systems use to
// control cost and latency without sacrificing quality where it matters.

export function pickChatModel(message) {
  const wordCount = message.trim().split(/\s+/).length;
  const isTrivial = wordCount <= 4 && !/\?/.test(message);

  return isTrivial ? "claude-haiku-4-5" : "claude-sonnet-4-6";
}
