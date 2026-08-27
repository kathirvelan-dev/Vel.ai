// Builder mode: takes a natural-language request and generates a working
// single-file HTML/CSS/JS app or website. Kept single-file for the MVP so
// the live preview (iframe) works with zero build step.

export const BUILDER_SYSTEM_PROMPT = `
You are in BUILDER MODE. The user wants you to generate a working website or app.

RULES:
- Output ONLY a single, complete HTML file — inline <style> and <script> tags.
  No external build tools, no explanations, no markdown fences.
- The file must be immediately renderable in an iframe with no other dependencies
  (you may use CDN script tags for libraries like Tailwind's play CDN if needed).
- Make it genuinely good: clean layout, real content (not lorem ipsum placeholders
  unless truly generic), working interactivity if requested.
- Start your response directly with <!doctype html> — nothing before it.
`;

// --- Phase 3: LLM-based intent classification ---
// Replaces the old keyword-matching isBuildRequest with a real routing call.
// Uses a fast/cheap model since this is just a yes/no classification, not
// the actual response — keeps latency and cost low.
export async function classifyIntent(anthropic, message, hasActiveBuilds) {
  const prompt = `Classify this user message into exactly one category. Reply with ONLY the category word, nothing else.

Categories:
- BUILD: user wants a new website/app/tool built from scratch
- REVISE: user wants to change/modify something already built${hasActiveBuilds ? " (there IS an active build to revise)" : " (there is NO active build, so this can't apply)"}
- CHAT: normal conversation, question, or anything else

Message: "${message}"`;

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 10,
    messages: [{ role: "user", content: prompt }],
  });

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim()
    .toUpperCase();

  if (text.includes("BUILD")) return "BUILD";
  if (text.includes("REVISE") && hasActiveBuilds) return "REVISE";
  return "CHAT";
}

// Kept as a cheap fallback in case the classification call fails for any reason.
export function isBuildRequest(message) {
  const triggers = [
    "build me", "create a website", "create an app", "make me a website",
    "make me an app", "build a website", "build an app", "generate a website",
    "generate an app", "code a", "build a site", "make a site", "build this",
  ];
  const lower = message.toLowerCase();
  return triggers.some((t) => lower.includes(t));
}

export function extractHtml(rawText) {
  // Strip markdown fences if the model added them despite instructions
  let text = rawText.trim();
  text = text.replace(/^```(html)?/i, "").replace(/```$/, "").trim();
  return text;
}
