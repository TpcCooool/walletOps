"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function parseCsv(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isEmailAllowedOnClient(email: string) {
  const allowedEmails = parseCsv(process.env.NEXT_PUBLIC_ALLOWED_EMAILS).map(
    (value) => value.toLowerCase(),
  );
  const allowedDomains = parseCsv(
    process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
  ).map((value) => value.toLowerCase());

  if (allowedEmails.length === 0 && allowedDomains.length === 0) {
    return true;
  }

  const normalized = email.trim().toLowerCase();
  if (allowedEmails.includes(normalized)) {
    return true;
  }

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex === -1) {
    return false;
  }

  return allowedDomains.includes(normalized.slice(atIndex + 1));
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
        <h1 className="text-2xl font-semibold">登录</h1>
        <p className="mt-2 text-sm text-foreground/70">加载中...</p>
      </section>
    </main>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  const handleMagicLinkLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!isConfigured) {
      setError("Supabase 环境变量未配置，无法登录。");
      return;
    }

    if (!email) {
      setError("请输入邮箱地址。");
      return;
    }

    if (!isEmailAllowedOnClient(email)) {
      setError("该邮箱不在允许的登录范围内。");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath,
      )}`;
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (signInError) {
        throw signInError;
      }

      setMessage("登录链接已发送到你的邮箱，请点击邮件中的链接完成登录。");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "登录失败，请重试。");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-12 text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">
      <section className="mx-auto w-full max-w-md rounded-xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#1d4ed8] dark:text-[#3b82f6]">
          WalletOps Console
        </p>
        <h1 className="mt-2 text-2xl font-semibold">登录</h1>
        <p className="mt-2 text-sm text-foreground/70">
          使用邮箱魔法链接登录，登录后才可访问与编辑 Watchlist。
        </p>

        <form onSubmit={handleMagicLinkLogin} className="mt-6 space-y-4">
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
              邮箱
            </label>
            <input
              id="email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none focus:border-[#1d4ed8] focus:ring-1 focus:ring-[#1d4ed8] dark:border-white/10"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="w-full rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "发送中..." : "发送登录链接"}
          </button>
        </form>

        {!isConfigured && (
          <p className="mt-4 text-sm text-amber-600 dark:text-amber-300">
            请先在 `.env.local` 中配置 `NEXT_PUBLIC_SUPABASE_URL` 与
            `NEXT_PUBLIC_SUPABASE_ANON_KEY`（或 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`）。
          </p>
        )}
        {loginError === "email_not_allowed" ? (
          <p className="mt-4 text-sm text-red-600">
            该账号不在允许的登录范围内，请使用授权邮箱登录。
          </p>
        ) : null}
        {message && <p className="mt-4 text-sm text-emerald-600">{message}</p>}
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </section>
    </main>
  );
}
