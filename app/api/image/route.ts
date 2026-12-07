import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { getUid, withNewUid } from "@/lib/user";

export const maxDuration = 60;

async function generate(prompt: string): Promise<string> {
  // 1) Together AI FLUX.1-schnell-Free, if a key is set. Returns base64.
  if (process.env.TOGETHER_API_KEY) {
    const r = await fetch("https://api.together.xyz/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.TOGETHER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "black-forest-labs/FLUX.1-schnell-Free",
        prompt,
        width: 1024,
        height: 768,
        steps: 4,
        n: 1,
        response_format: "b64_json",
      }),
    });
    if (!r.ok) throw new Error(`Together returned ${r.status}`);
    const j = await r.json();
    const b64 = j?.data?.[0]?.b64_json;
    if (!b64) throw new Error("Together returned no image");
    return `data:image/png;base64,${b64}`;
  }
  // 2) Pollinations: no key needed. We store the URL.
  const seed = Math.floor(Math.random() * 1e9);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=768&nologo=true&seed=${seed}`;
}

export async function POST(req: NextRequest) {
  await ensureSchema();
  const body = await req.json().catch(() => null);
  const prompt: string = (body?.prompt ?? "").toString().trim();
  if (!prompt) return NextResponse.json({ error: "Describe the picture you want." }, { status: 400 });
  if (prompt.length > 1000) return NextResponse.json({ error: "Prompt is too long." }, { status: 400 });

  let uid = getUid(req);
  let cookieRes: NextResponse | null = null;
  if (!uid) {
    const r = withNewUid(new NextResponse());
    uid = r.uid;
    cookieRes = r.res;
  }

  let image: string;
  try {
    image = await generate(prompt);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }

  let chatId: string = body?.chatId ?? "";
  if (chatId) {
    const own = await sql`SELECT 1 FROM chats WHERE id = ${chatId} AND user_id = ${uid}`;
    if (!own.length) chatId = "";
  }
  if (!chatId) {
    const row = await sql`INSERT INTO chats (user_id, title) VALUES (${uid}, ${prompt.slice(0, 48)}) RETURNING id`;
    chatId = row[0].id as string;
  }
  await sql`INSERT INTO messages (chat_id, role, content) VALUES (${chatId}, 'user', ${prompt})`;
  await sql`INSERT INTO messages (chat_id, role, kind, content) VALUES (${chatId}, 'assistant', 'image', ${image})`;
  await sql`UPDATE chats SET updated_at = now() WHERE id = ${chatId}`;

  const res = NextResponse.json({ chatId, image });
  if (cookieRes) for (const c of cookieRes.cookies.getAll()) res.cookies.set(c);
  return res;
}
