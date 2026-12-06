import { NextResponse } from "next/server";
import { toggleTaskStep } from "@/lib/family-data";

export async function POST(request: Request) {
  try {
    await toggleTaskStep((await request.json()) as Record<string, unknown>);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo actualizar el micro-paso.";
    const status = message.startsWith("Inicia sesión") ? 401 : message.includes("Solo la cuenta") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
