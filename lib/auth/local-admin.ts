export const localAdminUsername = "admin";
const localAdminPassword = "admin";
export const localAdminCookieName = "web3_local_admin";

const localHostnames = new Set(["localhost", "127.0.0.1", "::1"]);

export function isLocalAdminLoginEnabled(requestUrl: string) {
  const { hostname } = new URL(requestUrl);
  return process.env.NODE_ENV !== "production" && localHostnames.has(hostname);
}

export function isLocalAdminCredential(username: string, password: string) {
  return username.trim() === localAdminUsername && password === localAdminPassword;
}

function parseCookieHeader(cookieHeader: string | null) {
  return new Map(
    (cookieHeader ?? "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separatorIndex = part.indexOf("=");
        if (separatorIndex === -1) {
          return [part, ""] as const;
        }
        return [
          part.slice(0, separatorIndex),
          decodeURIComponent(part.slice(separatorIndex + 1)),
        ] as const;
      }),
  );
}

export function hasLocalAdminSession(request: Request) {
  if (!isLocalAdminLoginEnabled(request.url)) {
    return false;
  }

  const cookies = parseCookieHeader(request.headers.get("cookie"));
  return cookies.get(localAdminCookieName) === "1";
}
