import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { getUid } from "@/lib/user";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const uid = getUid(req);
  if (!uid || !UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await ensureSchema();
  const owner = await sql`SELECT 1 FROM chats WHERE id = ${id} AND user_id = ${uid}`;
  if (!owner.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const messages = await sql`
    SELECT id, role, kind, content FROM messages WHERE chat_id = ${id} ORDER BY id`;
  return NextResponse.json({ messages });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const uid = getUid(req);
  if (!uid || !UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await ensureSchema();
  await sql`DELETE FROM chats WHERE id = ${id} AND user_id = ${uid}`;
  return NextResponse.json({ ok: true });
}
