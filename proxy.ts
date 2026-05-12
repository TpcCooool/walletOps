import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { updateSupabaseSession } from "@/lib/supabase/middleware";

function buildLoginRedirectUrl(request: NextRequest) {
  const target = new URL("/login", request.url);
  const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  target.searchParams.set("next", nextPath);
  return target;
}

export async function proxy(request: NextRequest) {
  if (!hasSupabaseEnv()) {
    return NextResponse.next();
  }

  const { response, supabase } = await updateSupabaseSession(request);
  const pathname = request.nextUrl.pathname;
  const isDashboardRoute = pathname.startsWith("/dashboard");
  const isLoginRoute = pathname === "/login";
  const isHomeRoute = pathname === "/";

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.email && !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=email_not_allowed", request.url));
  }

  if (isDashboardRoute && !user) {
    return NextResponse.redirect(buildLoginRedirectUrl(request));
  }

  if ((isLoginRoute || isHomeRoute) && user) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/", "/login", "/dashboard/:path*"],
};
