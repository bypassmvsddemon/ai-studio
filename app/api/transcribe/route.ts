import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;

// Voice in: audio from the microphone -> text, using Groq's hosted Whisper.
export async function POST(req: NextRequest) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json({ error: "Voice needs GROQ_API_KEY." }, { status: 400 });
  const incoming = await req.formData().catch(() => null);
  const file = incoming?.get("audio");
  if (!(file instanceof Blob) || file.size === 0) return NextResponse.json({ error: "No audio received." }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "Recording is too long." }, { status: 413 });

  const form = new FormData();
  form.append("file", file, "speech.webm");
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "json");

  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!r.ok) return NextResponse.json({ error: `Transcription failed (${r.status}).` }, { status: 502 });
  const j = await r.json();
  return NextResponse.json({ text: (j.text ?? "").trim() });
}
