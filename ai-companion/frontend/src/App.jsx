import { useState, useRef, useEffect } from "react";
import { useVoice } from "./useVoice";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";
const USER_ID = "kathir"; // swap for real auth-based ID later

function downloadHtml(html, filename) {
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hey — I'm here. What's on your mind? (Ask me to build something and I'll show a live preview.)" },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null); // { html, buildId }
  const [voiceReplyMode, setVoiceReplyMode] = useState(false); // speak replies aloud
  const bottomRef = useRef(null);
  const voice = useVoice();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(overrideText) {
    const text = overrideText ?? input;
    if (!text.trim() || loading) return;
    const userMsg = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${BACKEND_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: USER_ID, message: userMsg.content }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
      if (data.mode === "build") {
        setPreview({ html: data.html, buildId: data.buildId });
      } else if (voiceReplyMode) {
        voice.speak(data.reply);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connection issue — is the backend running on port 3001?" },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800 p-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">ARIA</h1>
          <p className="text-xs text-neutral-500">your AI companion</p>
        </div>
        {voice.supported && (
          <button
            onClick={() => setVoiceReplyMode((v) => !v)}
            className={`text-xs px-3 py-1 rounded-full border ${
              voiceReplyMode
                ? "bg-indigo-600 border-indigo-600 text-white"
                : "border-neutral-700 text-neutral-400"
            }`}
          >
            {voiceReplyMode ? "🔊 Voice replies on" : "🔇 Voice replies off"}
          </button>
        )}
      </header>

      <main className="flex-1 flex overflow-hidden">
        <div className={`overflow-y-auto p-4 space-y-3 w-full ${preview ? "md:w-1/2" : "max-w-2xl mx-auto"}`}>
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                  m.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "bg-neutral-800 text-neutral-100"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-neutral-500 italic">thinking...</div>
          )}
          <div ref={bottomRef} />
        </div>

        {preview && (
          <div className="hidden md:flex flex-col w-1/2 border-l border-neutral-800">
            <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-800 text-xs text-neutral-400">
              <span>Live preview — v{preview.buildId}</span>
              <button
                onClick={() => downloadHtml(preview.html, `build-v${preview.buildId}.html`)}
                className="text-indigo-400 hover:text-indigo-300"
              >
                Download
              </button>
            </div>
            <iframe
              title="preview"
              srcDoc={preview.html}
              className="flex-1 bg-white"
              sandbox="allow-scripts"
            />
          </div>
        )}
      </main>

      <footer className="border-t border-neutral-800 p-4">
        <div className="max-w-2xl mx-auto flex gap-2">
          {voice.supported && (
            <button
              onClick={() => voice.listening ? voice.stopListening() : voice.startListening((transcript) => sendMessage(transcript))}
              className={`w-10 h-10 flex items-center justify-center rounded-full border shrink-0 ${
                voice.listening
                  ? "bg-red-600 border-red-600 text-white animate-pulse"
                  : "border-neutral-700 text-neutral-400"
              }`}
              title={voice.listening ? "Listening... tap to stop" : "Tap to speak"}
            >
              🎤
            </button>
          )}
          <input
            className="flex-1 rounded-full bg-neutral-900 border border-neutral-700 px-4 py-2 text-sm outline-none focus:border-indigo-500"
            placeholder="Say something..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          />
          <button
            onClick={() => sendMessage()}
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium hover:bg-indigo-500 transition"
          >
            Send
          </button>
        </div>
        {!voice.supported && (
          <p className="max-w-2xl mx-auto text-[11px] text-neutral-600 mt-2">
            Voice input isn't supported in this browser — try Chrome or Edge.
          </p>
        )}
      </footer>
    </div>
  );
}
