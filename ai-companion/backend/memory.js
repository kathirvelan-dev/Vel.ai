// Phase 4: Tiered memory.
// Instead of one flat list of "facts", memory now has two tiers:
//   - core: things explicitly asked to be remembered, or clearly important
//     (name, job, major ongoing project) — persist indefinitely
//   - casual: smaller details mentioned in passing (today's mood, a one-off
//     preference) — kept but capped, oldest dropped first once the cap is hit
// This roughly mirrors how people actually remember: important things stick,
// small talk fades unless reinforced.

const CASUAL_CAP = 15;

export async function extractFacts(anthropic, userMessage) {
  const prompt = `Look at this message and decide if it contains anything worth
remembering about the person for future conversations.

Message: "${userMessage}"

Reply in exactly this format, nothing else:
CORE: <fact, or NONE if nothing core-worthy>
CASUAL: <fact, or NONE if nothing casual-worthy>

CORE = explicit "remember this", their name, job/role, ongoing major project, or
something clearly important to their identity.
CASUAL = a smaller preference, mood, or detail mentioned in passing.
A message can have one, both, or neither. Keep each fact under 15 words.`;

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 100,
    messages: [{ role: "user", content: prompt }],
  });

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  const coreMatch = text.match(/CORE:\s*(.+)/i);
  const casualMatch = text.match(/CASUAL:\s*(.+)/i);

  const core = coreMatch && !/^none/i.test(coreMatch[1].trim()) ? coreMatch[1].trim() : null;
  const casual = casualMatch && !/^none/i.test(casualMatch[1].trim()) ? casualMatch[1].trim() : null;

  return { core, casual };
}

export function addToMemory(memory, { core, casual }) {
  if (!memory.coreFacts) memory.coreFacts = [];
  if (!memory.casualFacts) memory.casualFacts = [];

  if (core && !memory.coreFacts.includes(core)) {
    memory.coreFacts.push(core);
  }
  if (casual && !memory.casualFacts.includes(casual)) {
    memory.casualFacts.push(casual);
    if (memory.casualFacts.length > CASUAL_CAP) {
      memory.casualFacts.shift(); // oldest casual fact fades first
    }
  }
}

export function memoryToText(memory) {
  const core = memory.coreFacts || [];
  const casual = memory.casualFacts || [];
  if (core.length === 0 && casual.length === 0) return "";

  let text = "";
  if (core.length > 0) {
    text += "Things that matter (always keep in mind):\n" + core.map((f) => `- ${f}`).join("\n");
  }
  if (casual.length > 0) {
    text += (text ? "\n\n" : "") + "Smaller things mentioned recently:\n" + casual.map((f) => `- ${f}`).join("\n");
  }
  return text;
}
