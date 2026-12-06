import { NextResponse } from "next/server";
import { reviewRedemption } from "@/lib/family-data";

export async function POST(request: Request) {
  try {
    await reviewRedemption((await request.json()) as Record<string, unknown>);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo revisar el canje.";
    const status = message.startsWith("Inicia sesión") ? 401 : message.includes("requiere acceso") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
