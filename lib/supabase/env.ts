function readSupabaseEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "",
  };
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
      "NEXT_PUBLIC_SUPABASE_ANON_KEY is required for Supabase integration.",
    );
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
  };
}
