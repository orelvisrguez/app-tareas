import { NextResponse } from "next/server";
import { giftSurpriseStar, markSurpriseSeen } from "@/lib/family-data";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body.action === "seen") {
      await markSurpriseSeen(body);
    } else {
      await giftSurpriseStar(body);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar.";
    const status = message.startsWith("Inicia sesión") ? 401 : message.includes("requiere acceso") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}