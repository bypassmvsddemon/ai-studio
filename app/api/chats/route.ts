import { NextRequest, NextResponse } from "next/server";
import { sql, ensureSchema } from "@/lib/db";
import { getUid, withNewUid } from "@/lib/user";

export async function GET(req: NextRequest) {
  await ensureSchema();
  const uid = getUid(req);
  if (!uid) return withNewUid(NextResponse.json({ chats: [] })).res;
  const chats = await sql`
    SELECT id, title, updated_at FROM chats
    WHERE user_id = ${uid} ORDER BY updated_at DESC LIMIT 200`;
  return NextResponse.json({ chats });
}
