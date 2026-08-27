# AI Companion — Phase 1 + 2 + 3 + 4

Personality-driven chat AI with memory (Phase 1), plus a builder mode that
generates real websites/apps with live preview (Phase 2). Orchestrator
auto-detects which mode to use based on what you type — no manual switching.

## What's here
- `backend/` — Express server, Claude API integration, personality prompt,
  builder mode, orchestrator, in-memory storage
- `frontend/` — React + Tailwind chat UI with live iframe preview panel

## How builder mode works
1. Say something like "build me a landing page for a coffee shop"
2. The orchestrator (`isBuildRequest` in `builder.js`) detects intent and
   switches to builder mode automatically
3. Claude generates a complete single-file HTML app
4. It renders live in the preview panel (right side, desktop) — sandboxed iframe
5. Ask for changes ("make the header blue") — it revises the same build,
   creates a new version, keeps history
6. Download any version as a standalone .html file

## Run it locally

### 1. Backend
```
cd backend
npm install
cp .env.example .env
# put your Anthropic API key in .env
npm run dev
```
Runs on http://localhost:3001

### 2. Frontend
```
cd frontend
npm install
npm run dev
```
Runs on http://localhost:5173 (default Vite port)

## What's new in Phase 3
- **Real persistence.** `backend/storage.js` reads/writes `backend/data/memory-store.json`.
  Restart the server — your chat history, facts, and every build version are still there.
- **Smarter orchestrator.** `classifyIntent()` in `builder.js` now makes a real
  classification call (using the fast Haiku model to keep it cheap) to decide
  BUILD / REVISE / CHAT — instead of matching a fixed list of keywords. It
  falls back to keyword matching only if that call fails, so it never breaks hard.

## What's new in Phase 4
- **Voice.** Tap the mic to speak instead of type (browser Web Speech API —
  free, no API key). Toggle "voice replies" to have ARIA speak its answers
  back using the browser's built-in text-to-speech.
- **Tiered memory.** `backend/memory.js` replaces the old flat fact list with
  a real LLM call that sorts facts into `core` (name, job, explicit "remember
  this") and `casual` (smaller details, capped at 15, oldest fades first).
  This is a genuine extraction call now, not keyword matching.
- **Multi-model routing.** `backend/router.js` sends trivial messages ("lol",
  "thanks") to the fast/cheap Haiku model and substantive messages to Sonnet
  — same principle real production systems use to control cost.

## What I deliberately did NOT build in Phase 4, and why
- **RAG with a vector database** (Pinecone/Weaviate) — this needs paid,
  externally-hosted infrastructure that isn't available in a sandboxed dev
  environment. It's a real, valuable next step, but it needs you to sign up
  for a vector DB provider and wire in an API key — I can scope the exact
  integration code once you've picked one and have a key.
- **Paid TTS (ElevenLabs/OpenAI voice)** — used the browser's free built-in
  voice instead so this runs with zero extra cost. The tradeoff is quality:
  browser TTS sounds noticeably more robotic. Swapping to a paid API later
  is a small, contained change (just the `speak()` function in `useVoice.js`).

## Firebase setup (required — this replaces local file storage)
Memory now lives in Firestore, not a local JSON file. Do this once:

1. Go to console.firebase.google.com → Create a project (free tier is fine)
2. In the project, go to **Build → Firestore Database → Create database**
   (start in production mode, pick any region)
3. Go to **Project settings (gear icon) → Service accounts → Generate new
   private key**. This downloads a JSON file — keep it secret, never commit it.
4. Open that JSON file, copy its entire contents as one line, and set it as
   the `FIREBASE_SERVICE_ACCOUNT` environment variable:
   - Locally: paste it into `backend/.env` (see `.env.example`)
   - On Railway: paste it into the Variables tab as `FIREBASE_SERVICE_ACCOUNT`

That's it — `backend/firebaseStorage.js` handles the rest. Each user gets
their own document in a `companion_users` collection, so it scales to
multiple real users and nothing resets on redeploy.

## Deploying (Vercel + Railway)

### 1. Push to GitHub
Deployment platforms deploy from a git repo, not a zip. Create a new GitHub
repo and push this folder to it first.

### 2. Backend → Railway
1. Go to railway.app → New Project → Deploy from GitHub repo → select your repo
2. Set the **root directory** to `backend`
3. Add environment variables (Railway dashboard → Variables):
   - `ANTHROPIC_API_KEY` = your key
   - `FIREBASE_SERVICE_ACCOUNT` = the JSON from the Firebase setup step above
   - `FRONTEND_URL` = leave blank for now, you'll add it after step 3
4. Deploy. Railway gives you a URL like `https://yourapp.up.railway.app` — copy it

### 3. Frontend → Vercel
1. Go to vercel.com → New Project → import the same GitHub repo
2. Set the **root directory** to `frontend`
3. Add environment variable:
   - `VITE_BACKEND_URL` = the Railway URL from step 2
4. Deploy. Vercel gives you a URL like `https://yourapp.vercel.app`

### 4. Connect them
Go back to Railway → Variables → set `FRONTEND_URL` to your Vercel URL from
step 3 → redeploy the backend. This is what makes CORS allow your live
frontend to actually talk to your live backend.

### Storage
Memory now lives in Firestore (see the Firebase setup section above) — it's
durable across redeploys and safe for multiple concurrent users. No further
action needed here as long as `FIREBASE_SERVICE_ACCOUNT` is set correctly.


## Known limitations (be upfront about these in a demo)
- Builder mode generates single-file HTML/CSS/JS only — no multi-file React
  apps or APKs yet. APK generation would need a Capacitor build pipeline
  wrapping the generated HTML — a real next step, not done here.
- Storage is a local JSON file — fine for one user/demo, not for concurrent
  real users. That's exactly what the Firestore swap in step 2 above fixes.
- Fact extraction is still keyword-triggered, not a real LLM extraction call yet.

## Notes
- The personality prompt is deliberately honest: it won't claim consciousness or a
  body. That's not a limitation you can code around — keep it that way for
  credibility, especially if you demo this for judges/investors.
- `maybeExtractFact()` in server.js is intentionally crude — a placeholder.
  A real version would use a small LLM call to extract structured facts.
