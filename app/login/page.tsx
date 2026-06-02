"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  isEmailAllowedByConfig,
  normalizeEmail,
  parseCsv,
} from "@/lib/auth/allowed-emails";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const clientAllowedEmails = parseCsv(process.env.NEXT_PUBLIC_ALLOWED_EMAILS);
const clientAllowedDomains = parseCsv(
  process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
);

function isEmailAllowedOnClient(email: string) {
  return isEmailAllowedByConfig({
    email,
    allowedEmails: clientAllowedEmails,
    allowedDomains: clientAllowedDomains,
  });
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}

function LoginPageFallback() {
  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-12 text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">
      <section className="mx-auto w-full max-w-md rounded-xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-foreground/70">Loading...</p>
      </section>
    </main>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMagicLinkSubmitting, setIsMagicLinkSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );

  const nextPath = useMemo(() => {
    const value = searchParams.get("next");
    return value && value.startsWith("/") ? value : "/dashboard";
  }, [searchParams]);

  const loginError = useMemo(() => {
    const value = searchParams.get("error");
    return value ? value.toLowerCase() : "";
  }, [searchParams]);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace(nextPath);
      }
    });
  }, [isConfigured, nextPath, router]);

  const handlePasswordLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (account.trim() === "admin" && password === "admin") {
      setIsSubmitting(true);
      try {
        const response = await fetch("/api/auth/local-login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ username: account, password }),
        });

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(payload?.message ?? "Local sign-in failed.");
        }

        router.replace(nextPath);
        router.refresh();
      } catch (loginError) {
        setError(
          loginError instanceof Error
            ? loginError.message
            : "Sign-in failed. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!isConfigured) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    if (!account) {
      setError("Please enter your account or email.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (!isEmailAllowedOnClient(account)) {
      setError("This email is not on the allowlist.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizeEmail(account),
        password,
      });

      if (signInError) {
        throw signInError;
      }

      const signedInEmail = data.user?.email || account;
      if (!isEmailAllowedOnClient(signedInEmail)) {
        await supabase.auth.signOut();
        setError("This account is not on the allowlist.");
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMagicLinkLogin = async () => {
    setError("");
    setMessage("");

    if (!isConfigured) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    if (!account) {
      setError("Please enter your email.");
      return;
    }

    if (!isEmailAllowedOnClient(account)) {
      setError("This email is not on the allowlist.");
      return;
    }

    setIsMagicLinkSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath,
      )}`;
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email: normalizeEmail(account),
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (signInError) {
        throw signInError;
      }

      setMessage(
        "A sign-in link has been sent to your email. Open it to finish signing in.",
      );
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setIsMagicLinkSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-12 text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">
      <section className="mx-auto w-full max-w-md rounded-xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#1d4ed8] dark:text-[#3b82f6]">
          WalletOps Console
        </p>
        <h1 className="mt-2 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-foreground/70">
          Sign in with an authorized email and password to access and edit your
          watchlist.
        </p>

        <form onSubmit={handlePasswordLogin} className="mt-6 space-y-4">
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
              Account / Email
            </label>
            <input
              id="email"
              type="text"
              placeholder="admin or name@example.com"
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              autoComplete="username"
              className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none focus:border-[#1d4ed8] focus:ring-1 focus:ring-[#1d4ed8] dark:border-white/10"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none focus:border-[#1d4ed8] focus:ring-1 focus:ring-[#1d4ed8] dark:border-white/10"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="w-full rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <button
          type="button"
          disabled={isMagicLinkSubmitting || !isConfigured}
          onClick={handleMagicLinkLogin}
          className="mt-3 w-full rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/[0.06]"
        >
          {isMagicLinkSubmitting ? "Sending..." : "Use email magic link"}
        </button>

        {!isConfigured && (
          <p className="mt-4 text-sm text-amber-600 dark:text-amber-300">
            Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
            (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) in `.env.local`. You can
            also sign in locally with admin / admin in development.
          </p>
        )}
        {loginError === "email_not_allowed" ? (
          <p className="mt-4 text-sm text-red-600">
            This account is not on the allowlist. Please use an authorized email.
          </p>
        ) : null}
        {message && <p className="mt-4 text-sm text-emerald-600">{message}</p>}
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </section>
    </main>
  );
}
