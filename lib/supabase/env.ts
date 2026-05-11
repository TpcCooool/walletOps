const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

function requireEnv(value: string | undefined, name: string) {
  if (!value) {
    throw new Error(`${name} is required for Supabase integration.`);
  }

  return value;
}

export function getSupabaseEnv() {
  return {
    supabaseUrl: requireEnv(supabaseUrl, "NEXT_PUBLIC_SUPABASE_URL"),
    supabaseAnonKey: requireEnv(
      supabaseAnonKey,
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ),
  };
}
