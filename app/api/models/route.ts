import { NextResponse } from "next/server";
import { availableProviders } from "@/lib/providers";

export async function GET() {
  const providers = availableProviders().map((p) => ({
    id: p.id,
    label: p.label,
    models: p.models.map((m) => ({ value: `${p.id}:${m.id}`, label: m.label })),
  }));
  return NextResponse.json({
    providers,
    voice: !!process.env.GROQ_API_KEY,
  });
}
