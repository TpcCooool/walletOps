const defaultAllowedHeaders = "Content-Type, Authorization";
const defaultAllowedMethods = "GET, OPTIONS";

function getAllowedOrigins() {
  return (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function getCorsHeaders(request: Request) {
  const origin = request.headers.get("origin");
  const appOrigin = new URL(request.url).origin;
  const allowedOrigins = getAllowedOrigins();
  const allowedOrigin =
    allowedOrigins.length === 0
      ? appOrigin
      : origin && allowedOrigins.includes(origin)
        ? origin
        : allowedOrigins[0];

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": defaultAllowedMethods,
    "Access-Control-Allow-Headers": defaultAllowedHeaders,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function corsJson<T>(request: Request, body: T, init?: ResponseInit) {
  return Response.json(body, {
    ...init,
    headers: {
      ...getCorsHeaders(request),
      ...init?.headers,
    },
  });
}

export function corsPreflight(request: Request) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}
