import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/family-data";

export async function GET(request: Request) {
  try {
    const date = new URL(request.url).searchParams.get("date");
    return NextResponse.json(await getDashboard(date));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron cargar los datos.";
    const status = message.startsWith("Inicia sesión") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
