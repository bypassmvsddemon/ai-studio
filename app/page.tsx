"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Msg = { id?: number; role: "user" | "assistant"; kind?: "text" | "image"; content: string };
type Chat = { id: string; title: string };
type ModelInfo = { providers: { id: string; label: string; models: { value: string; label: string }[] }[]; voice: boolean };

const IDEAS = [
  "Explain how a rainbow forms, like I'm ten",
  "Write a short email asking to move a meeting",
  "Give me five names for a coffee shop",
];

export default function Page() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"chat" | "image">("chat");
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [speak, setSpeak] = useState(false);
  const [recording, setRecording] = useState(false);
  const [menu, setMenu] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    const r = await fetch("/api/chats");
    if (r.ok) setChats((await r.json()).chats);
  }, []);

  useEffect(() => {
    loadChats();
    fetch("/api/models").then((r) => r.json()).then((d: ModelInfo) => {
      setInfo(d);
      const first = d.providers[0]?.models[0]?.value;
      const saved = localStorage.getItem("studio_model");
      const valid = d.providers.some((p) => p.models.some((m) => m.value === saved));
      setModel(valid && saved ? saved : first ?? "");
    });
    setSpeak(localStorage.getItem("studio_speak") === "1");
  }, [loadChats]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function openChat(id: string) {
    setMenu(false); setError(""); setActiveId(id);
    const r = await fetch(`/api/chats/${id}`);
    if (r.ok) setMsgs((await r.json()).messages);
  }
  function newChat() { setActiveId(""); setMsgs([]); setError(""); setMenu(false); }
  async function removeChat(id: string) {
    await fetch(`/api/chats/${id}`, { method: "DELETE" });
    if (id === activeId) newChat();
    loadChats();
  }

  function say(text: string) {
    if (!speak || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }

  async function send(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    setError(""); setBusy(true); setInput("");
    if (mode === "image") return sendImage(text);
    if (!model) { setError("No chat model is set up yet. Add an API key in your environment variables."); setBusy(false); return; }

    setMsgs((m) => [...m, { role: "user", content: text }, { role: "assistant", content: "" }]);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: activeId, message: text, model }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error ?? "Something went wrong. Try again.");
      }
      const id = r.headers.get("x-chat-id");
      if (id && id !== activeId) setActiveId(id);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        setMsgs((m) => { const c = [...m]; c[c.length - 1] = { role: "assistant", content: full }; return c; });
      }
      say(full);
      loadChats();
    } catch (e) {
      setMsgs((m) => m.slice(0, -1));
      setError((e as Error).message);
    } finally { setBusy(false); }
  }

  async function sendImage(prompt: string) {
    setMsgs((m) => [...m, { role: "user", content: prompt }]);
    try {
      const r = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: activeId, prompt }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Image generation failed.");
      setActiveId(j.chatId);
      setMsgs((m) => [...m, { role: "assistant", kind: "image", content: j.image }]);
      loadChats();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function toggleMic() {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const fd = new FormData();
        fd.append("audio", new Blob(chunks, { type: rec.mimeType }));
        setBusy(true);
        const r = await fetch("/api/transcribe", { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        setBusy(false);
        if (!r.ok) return setError(j.error ?? "Couldn't read that recording.");
        if (j.text) { setSpeak(true); localStorage.setItem("studio_speak", "1"); send(j.text); }
      };
      recRef.current = rec; rec.start(); setRecording(true);
    } catch { setError("Microphone access is blocked. Allow it in your browser's site settings."); }
  }

  const empty = msgs.length === 0;

  return (
    <div className="app">
      <aside className={`side ${menu ? "open" : ""}`} aria-label="Saved chats">
        <div className="brand">Studio</div>
        <button className="new" onClick={newChat}>New chat</button>
        <div className="list">
          {chats.length === 0 && <div className="empty-list">Your chats are saved here automatically.</div>}
          {chats.map((c) => (
            <div key={c.id} className={`row ${c.id === activeId ? "on" : ""}`}>
              <button className="t" onClick={() => openChat(c.id)} title={c.title}>{c.title}</button>
              <button className="x" onClick={() => removeChat(c.id)} aria-label={`Delete chat ${c.title}`}>Delete</button>
            </div>
          ))}
        </div>
      </aside>

      <main className="main">
        <div className="top">
          <button className="btn ghost menu" onClick={() => setMenu((v) => !v)} aria-label="Show saved chats">Chats</button>
          <div className="seg" role="group" aria-label="Mode">
            <button aria-pressed={mode === "chat"} onClick={() => setMode("chat")}>Chat</button>
            <button aria-pressed={mode === "image"} onClick={() => setMode("image")}>Image</button>
          </div>
          {mode === "chat" && info && info.providers.length > 0 && (
            <select value={model} aria-label="Model" onChange={(e) => { setModel(e.target.value); localStorage.setItem("studio_model", e.target.value); }}>
              {info.providers.map((p) => (
                <optgroup key={p.id} label={p.label}>
                  {p.models.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </optgroup>
              ))}
            </select>
          )}
          <div className="spacer" />
          <label className="toggle">
            <input type="checkbox" checked={speak} onChange={(e) => { setSpeak(e.target.checked); localStorage.setItem("studio_speak", e.target.checked ? "1" : "0"); if (!e.target.checked) window.speechSynthesis?.cancel(); }} />
            <span>Read replies aloud</span>
          </label>
        </div>

        <div className="scroll">
          <div className="thread">
            {empty && (
              <div className="hero">
                <h1>What are we making today?</h1>
                <p>Ask a question, draft something, talk it through with the mic, or switch to Image to make a picture. Every chat is saved.</p>
                <div className="chips">
                  {IDEAS.map((t) => <button key={t} onClick={() => { setMode("chat"); send(t); }}>{t}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                {m.kind === "image" ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.content} alt="Generated image" />
                    <div className="actions"><a href={m.content} target="_blank" rel="noreferrer" download="image.png">Open full size</a></div>
                  </>
                ) : m.content ? (
                  <>
                    {m.content}
                    {m.role === "assistant" && !busy && (
                      <div className="actions"><button onClick={() => navigator.clipboard.writeText(m.content)}>Copy</button><button onClick={() => say(m.content)}>Listen</button></div>
                    )}
                  </>
                ) : <span className="dots" aria-label="Thinking" />}
              </div>
            ))}
            {busy && mode === "image" && <div className="msg assistant"><span className="dots" aria-label="Making your image" /></div>}
            <div ref={endRef} />
          </div>
        </div>

        {error && <div className="err" role="alert">{error}</div>}
        <div className="composer">
          {info?.voice && mode === "chat" && (
            <button className={`btn ghost ${recording ? "rec" : ""}`} onClick={toggleMic} disabled={busy && !recording} aria-pressed={recording}>
              {recording ? "Stop" : "Talk"}
            </button>
          )}
          <textarea
            rows={1}
            value={input}
            placeholder={mode === "image" ? "Describe the picture you want" : "Message Studio"}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            aria-label="Message"
          />
          <button className="btn" onClick={() => send()} disabled={busy || !input.trim()}>{mode === "image" ? "Make image" : "Send"}</button>
        </div>
      </main>
    </div>
  );
}
