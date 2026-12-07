import { NextRequest, NextResponse } from "next/server";

export const COOKIE = "studio_uid";

export function getUid(req: NextRequest): string | null {
  return req.cookies.get(COOKIE)?.value ?? null;
}

/** Anonymous identity: a random id in a long-lived httpOnly cookie. Chats are private to that browser. */
export function withNewUid(res: NextResponse): { res: NextResponse; uid: string } {
  const uid = crypto.randomUUID();
  res.cookies.set(COOKIE, uid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 2,
  });
  return { res, uid };
}
