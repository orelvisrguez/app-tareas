import { NextResponse } from "next/server";
import { authenticate, getFamilyRole, isFamilyConfigured, logout, type FamilyRole } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({
    role: await getFamilyRole(),
    configured: isFamilyConfigured(),
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { role?: unknown; password?: unknown };
    const role = body.role;
    const password = body.password;
    if (
      (role !== "child" && role !== "mother" && role !== "father") ||
      typeof password !== "string" ||
      !password
    ) {
      return NextResponse.json({ error: "Elige un perfil e ingresa la contraseña." }, { status: 400 });
    }
    if (!(await authenticate(role as FamilyRole, password))) {
      return NextResponse.json({ error: "La contraseña no es correcta." }, { status: 401 });
    }
    return NextResponse.json({ role });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo iniciar sesión.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  await logout();
  return NextResponse.json({ success: true });
}
