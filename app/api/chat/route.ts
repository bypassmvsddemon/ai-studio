import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { getUid, withNewUid } from "@/lib/user";
import { resolve } from "@/lib/providers";

export const maxDuration = 60;

const SYSTEM =
  "You are a friendly, capable assistant inside a web app. Answer clearly and concisely. " +
  "You can write, explain, brainstorm and code. If someone wants a picture, tell them to switch to Image mode.";

export async function POST(req: NextRequest) {
  await ensureSchema();
  const body = await req.json().catch(() => null);
  const text: string = (body?.message ?? "").toString().trim();
  if (!text) return NextResponse.json({ error: "Message is empty." }, { status: 400 });
  if (text.length > 8000) return NextResponse.json({ error: "Message is too long." }, { status: 400 });

  const picked = resolve(String(body?.model ?? ""));
  if (!picked) return NextResponse.json({ error: "That model isn't available. Add its API key in your environment variables." }, { status: 400 });

  let uid = getUid(req);
  let newCookieRes: NextResponse | null = null;
  if (!uid) {
    const r = withNewUid(new NextResponse());
    uid = r.uid;
    newCookieRes = r.res;
  }

  // Find or create the chat
  let chatId: string = body?.chatId ?? "";
  if (chatId) {
    const own = await sql`SELECT 1 FROM chats WHERE id = ${chatId} AND user_id = ${uid}`;
    if (!own.length) chatId = "";
  }
  if (!chatId) {
    const title = text.slice(0, 48);
    const row = await sql`INSERT INTO chats (user_id, title) VALUES (${uid}, ${title}) RETURNING id`;
    chatId = row[0].id as string;
  }

  await sql`INSERT INTO messages (chat_id, role, content) VALUES (${chatId}, 'user', ${text})`;
  await sql`UPDATE chats SET updated_at = now() WHERE id = ${chatId}`;

  const past = await sql`
    SELECT role, kind, content FROM messages WHERE chat_id = ${chatId} ORDER BY id DESC LIMIT 30`;
  const history = past
    .reverse()
    .filter((m) => m.kind === "text")
    .map((m) => ({ role: m.role as string, content: m.content as string }));

  const upstream = await fetch(`${picked.provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${picked.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: picked.model,
      stream: true,
      messages: [{ role: "system", content: SYSTEM }, ...history],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = (await upstream.text().catch(() => "")).slice(0, 300);
    return NextResponse.json(
      { error: `${picked.provider.label} returned ${upstream.status}. ${detail}` },
      { status: 502 }
    );
  }

  const dec = new TextDecoder();
  const enc = new TextEncoder();
  let full = "";
  let buf = "";

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body!.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            try {
              const piece = JSON.parse(data).choices?.[0]?.delta?.content;
              if (piece) {
                full += piece;
                controller.enqueue(enc.encode(piece));
              }
            } catch {}
          }
        }
      } catch {
        controller.enqueue(enc.encode("\n\n[The connection dropped. Try again.]"));
      } finally {
        if (full) {
          await sql`INSERT INTO messages (chat_id, role, content) VALUES (${chatId}, 'assistant', ${full})`;
          await sql`UPDATE chats SET updated_at = now() WHERE id = ${chatId}`;
        }
        controller.close();
      }
    },
  });

  const res = new NextResponse(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "x-chat-id": chatId, "Cache-Control": "no-store" },
  });
  if (newCookieRes) for (const c of newCookieRes.cookies.getAll()) res.cookies.set(c);
  return res;
}
