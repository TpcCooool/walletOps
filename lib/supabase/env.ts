import { isEmailAllowedByConfig, parseCsv } from "@/lib/auth/allowed-emails";

function readSupabaseEnv() {
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  const legacyAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
    supabaseAnonKey: legacyAnonKey || publishableKey,
  };
}

export function getAllowedEmailConfig() {
  const allowedEmails = parseCsv(
    process.env.ALLOWED_EMAILS || process.env.NEXT_PUBLIC_ALLOWED_EMAILS,
  );
  const allowedDomains = parseCsv(
    process.env.ALLOWED_EMAIL_DOMAINS ||
      process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
  );

  return { allowedEmails, allowedDomains };
}

export function isEmailAllowed(email: string) {
  const { allowedEmails, allowedDomains } = getAllowedEmailConfig();
  return isEmailAllowedByConfig({ email, allowedEmails, allowedDomains });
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
