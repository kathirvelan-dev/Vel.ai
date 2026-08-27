import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import { buildSystemPrompt } from "./personality.js";
import { BUILDER_SYSTEM_PROMPT, classifyIntent, isBuildRequest, extractHtml } from "./builder.js";
import { getUserMemory, saveUserMemory } from "./firebaseStorage.js";
import { extractFacts, addToMemory, memoryToText } from "./memory.js";
import { pickChatModel } from "./router.js";

dotenv.config();

const app = express();

// CORS: allow your deployed frontend + localhost during development.
// Set FRONTEND_URL in Railway's environment variables once your Vercel
// deployment has a URL.
const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
}));
app.use(express.json());

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// --- FIRESTORE-BACKED MEMORY ---
// Each request reads the user's doc from Firestore, mutates it in memory
// for the duration of the request, then writes it back. No more global
// in-process object — this is what makes it safe across redeploys and
// multiple server instances.

app.post("/chat", async (req, res) => {
  try {
    const { userId = "default-user", message } = req.body;
    if (!message) return res.status(400).json({ error: "message is required" });

    const memory = await getUserMemory(userId);
    const hasActiveBuilds = memory.builds.length > 0;

    // --- ORCHESTRATOR (Phase 3): LLM-based intent classification ---
    let intent;
    try {
      intent = await classifyIntent(anthropic, message, hasActiveBuilds);
    } catch (err) {
      console.warn("Intent classification failed, falling back to keyword match:", err.message);
      intent = isBuildRequest(message) ? "BUILD" : "CHAT";
    }

    if (intent === "BUILD" || intent === "REVISE") {
      const isRevision = intent === "REVISE" && hasActiveBuilds;
      const buildResponse = await anthropic.messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        system: BUILDER_SYSTEM_PROMPT,
        messages: isRevision
          ? [
              { role: "user", content: `Current file:\n${memory.builds[memory.builds.length - 1].html}` },
              { role: "assistant", content: "Got it, ready to modify it." },
              { role: "user", content: message },
            ]
          : [{ role: "user", content: message }],
      });

      const rawHtml = buildResponse.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");
      const html = extractHtml(rawHtml);

      const build = { id: memory.builds.length + 1, prompt: message, html, createdAt: Date.now() };
      memory.builds.push(build);

      const reply = isRevision
        ? `Updated it — here's version ${build.id}.`
        : `Built it. Here's version ${build.id} — tell me what to change.`;

      memory.history.push({ role: "user", content: message });
      memory.history.push({ role: "assistant", content: reply });
      await saveUserMemory(userId, memory);

      return res.json({ reply, mode: "build", buildId: build.id, html });
    }

    // --- NORMAL CHAT MODE ---
    memory.history.push({ role: "user", content: message });
    memory.history = memory.history.slice(-20);

    // Phase 4: real LLM-based tiered fact extraction (core vs casual)
    try {
      const facts = await extractFacts(anthropic, message);
      addToMemory(memory, facts);
    } catch (err) {
      console.warn("Fact extraction failed, skipping this turn:", err.message);
    }

    const systemPrompt = buildSystemPrompt(memoryToText(memory));

    // Phase 4: multi-model routing — trivial messages go to the cheap/fast model
    const model = pickChatModel(message);

    const response = await anthropic.messages.create({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: memory.history,
    });

    const reply = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");

    memory.history.push({ role: "assistant", content: reply });
    await saveUserMemory(userId, memory);

    res.json({
      reply,
      mode: "chat",
      modelUsed: model,
      coreFacts: memory.coreFacts.length,
      casualFacts: memory.casualFacts.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong", details: err.message });
  }
});

// Get a specific build version (for preview/download)
app.get("/build/:userId/:buildId", async (req, res) => {
  const memory = await getUserMemory(req.params.userId);
  const build = memory.builds.find((b) => b.id === parseInt(req.params.buildId));
  if (!build) return res.status(404).json({ error: "Build not found" });
  res.json(build);
});

// List all build versions for a user
app.get("/builds/:userId", async (req, res) => {
  const memory = await getUserMemory(req.params.userId);
  res.json(memory.builds.map(({ id, prompt, createdAt }) => ({ id, prompt, createdAt })));
});

app.get("/memory/:userId", async (req, res) => {
  res.json(await getUserMemory(req.params.userId));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`AI companion backend running on port ${PORT} (Firestore storage active)`));
