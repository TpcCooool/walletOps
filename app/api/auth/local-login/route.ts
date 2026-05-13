import { NextResponse } from "next/server";
import {
  isLocalAdminCredential,
  isLocalAdminLoginEnabled,
  localAdminCookieName,
} from "@/lib/auth/local-admin";

export async function POST(request: Request) {
  if (!isLocalAdminLoginEnabled(request.url)) {
    return NextResponse.json({ message: "Local login is disabled." }, { status: 404 });
  }

  const body = (await request.json()) as {
    username?: string;
    password?: string;
  };

  if (!isLocalAdminCredential(body.username ?? "", body.password ?? "")) {
    return NextResponse.json({ message: "Invalid local credentials." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(localAdminCookieName, "1", {
    httpOnly: true,
    maxAge: 60 * 60 * 8,
    path: "/",
    sameSite: "lax",
  });

  return response;
}
