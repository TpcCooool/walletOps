function readSupabaseEnv() {
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  const legacyAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
    supabaseAnonKey: legacyAnonKey || publishableKey,
  };
}

function parseCsv(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getAllowedEmailConfig() {
  const allowedEmails = parseCsv(
    process.env.ALLOWED_EMAILS || process.env.NEXT_PUBLIC_ALLOWED_EMAILS,
  ).map((email) => email.toLowerCase());
  const allowedDomains = parseCsv(
    process.env.ALLOWED_EMAIL_DOMAINS ||
      process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
  ).map((domain) => domain.toLowerCase());

  return { allowedEmails, allowedDomains };
}

export function isEmailAllowed(email: string) {
  const normalized = email.trim().toLowerCase();
  const { allowedEmails, allowedDomains } = getAllowedEmailConfig();

  if (allowedEmails.length === 0 && allowedDomains.length === 0) {
    return true;
  }

  if (allowedEmails.includes(normalized)) {
    return true;
  }

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex === -1) {
    return false;
  }

  const domain = normalized.slice(atIndex + 1);
  return allowedDomains.includes(domain);
}

export function hasSupabaseEnv() {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseEnv() {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();

  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is required for Supabase integration.");
  }
  if (!supabaseAnonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required for Supabase integration.",
    );
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
  };
}
