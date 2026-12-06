import { NextResponse } from "next/server";
import { getWeeklySummary } from "@/lib/family-data";

export async function GET() {
  try {
    const data = await getWeeklySummary();
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo obtener el resumen.";
    const status = message.startsWith("Inicia sesión") ? 401 : message.includes("requiere acceso") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
