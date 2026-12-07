import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
export const sql = neon(url ?? "postgres://missing");

let ready: Promise<void> | null = null;
/** Creates tables on first use, so there is no manual setup step. */
export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS chats (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id text NOT NULL,
        title text NOT NULL DEFAULT 'New chat',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now())`;
      await sql`CREATE INDEX IF NOT EXISTS chats_user_idx ON chats (user_id, updated_at DESC)`;
      await sql`CREATE TABLE IF NOT EXISTS messages (
        id bigserial PRIMARY KEY,
        chat_id uuid NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        role text NOT NULL,
        kind text NOT NULL DEFAULT 'text',
        content text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now())`;
      await sql`CREATE INDEX IF NOT EXISTS messages_chat_idx ON messages (chat_id, id)`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}
