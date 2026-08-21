/**
 * login page — 登录页面
 * login page — login page
 *
 * 用户登录入口页面，支持两种登录方式：密码登录和邮箱魔法链接（Magic Link）。
 * User login entry page, supporting two login methods: password login and email magic link.
 * 主要功能：
 * Main features:
 *  1. 密码登录：支持本地开发账号 admin/admin 或 Supabase 邮箱密码登录
 *     Password login: supports local dev account admin/admin or Supabase email+password login
 *  2. 魔法链接登录：通过发送一次性登录链接到邮箱完成登录
 *     Magic link login: complete login by sending one-time login link to email
 *  3. 白名单校验：客户端预先校验邮箱是否在允许列表中
 *     Allowlist validation: client-side pre-checks whether the email is in the allowed list
 *  4. 已登录用户自动跳转到目标页面
 *     Auto-redirect already logged-in users to the target page
 *
 * 依赖 Supabase 进行身份认证，未配置时可使用本地账号进行开发测试。
 * Depends on Supabase for authentication; local account can be used for dev/test when not configured.
 */

"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  isEmailAllowedByConfig,
  normalizeEmail,
  parseCsv,
} from "@/lib/auth/allowed-emails";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * 客户端允许的邮箱列表 — 从环境变量解析
 * Client-side allowed email list — parsed from environment variables
 *
 * 从 NEXT_PUBLIC_ALLOWED_EMAILS 环境变量中解析出允许登录的具体邮箱地址列表。
 * Parses the list of allowed specific email addresses from the NEXT_PUBLIC_ALLOWED_EMAILS env var.
 */
const clientAllowedEmails = parseCsv(process.env.NEXT_PUBLIC_ALLOWED_EMAILS);

/**
 * 客户端允许的邮箱域名列表 — 从环境变量解析
 * Client-side allowed email domains list — parsed from environment variables
 *
 * 从 NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS 环境变量中解析出允许登录的邮箱域名列表。
 * Parses the list of allowed email domains from the NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS env var.
 */
const clientAllowedDomains = parseCsv(
  process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
);

/**
 * 客户端邮箱白名单校验函数
 * Client-side email allowlist check function
 *
 * 使用客户端环境变量中配置的邮箱列表和域名列表，校验给定邮箱是否允许登录。
 * Uses the email list and domain list configured in client-side env vars to validate whether the given email is allowed to log in.
 *
 * @param email - 待校验的邮箱地址
 * @param email - email address to validate
 * @returns 是否在白名单中
 * @returns whether in allowlist
 */
function isEmailAllowedOnClient(email: string) {
  return isEmailAllowedByConfig({
    email,
    allowedEmails: clientAllowedEmails,
    allowedDomains: clientAllowedDomains,
  });
}

/**
 * LoginPage — 登录页面根组件
 * LoginPage — login page root component
 *
 * 使用 Suspense 包裹实际登录内容，解决 useSearchParams 在部分 Next.js 版本中
 * 需要 Suspense 边界的问题。加载期间显示简洁的骨架屏。
 * Wraps actual login content with Suspense, resolving issues where useSearchParams
 * requires a Suspense boundary in some Next.js versions. Shows a minimal skeleton during loading.
 */
export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}

/**
 * LoginPageFallback — 登录页面加载态组件
 * LoginPageFallback — login page loading state component
 *
 * Suspense 回退（fallback）UI，显示与登录页面布局一致的加载中提示。
 * Suspense fallback UI, displaying a loading indicator consistent with the login page layout.
 */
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

/**
 * LoginPageContent — 登录页面主体内容组件
 * LoginPageContent — login page main content component
 *
 * 包含完整的登录逻辑：表单状态管理、已登录检测、密码登录、魔法链接登录。
 * Contains complete login logic: form state management, logged-in detection, password login, magic link login.
 * 关键流程：
 * Key flows:
 *  - 页面加载时检查是否已有会话，有则直接跳转
 *    Check for existing session on page load, redirect if present
 *  - 支持 "admin" 本地开发账号绕过 Supabase 认证
 *    Support "admin" local dev account bypassing Supabase auth
 *  - 所有登录方式均执行白名单校验
 *    All login methods perform allowlist validation
 *  - 通过 URL 参数 next 指定登录后跳转路径，error 指定错误提示
 *    Use URL param 'next' for post-login redirect path, 'error' for error message
 */
function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMagicLinkSubmitting, setIsMagicLinkSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  /**
   * Supabase 是否已配置 — 检测必要环境变量
   * Whether Supabase is configured — checks required env vars
   *
   * 通过检查 NEXT_PUBLIC_SUPABASE_URL 和匿名 key 是否存在，
   * 判断是否可以使用 Supabase 认证功能。
   * Determines if Supabase auth is available by checking if NEXT_PUBLIC_SUPABASE_URL
   * and the anonymous key exist.
   */
  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );

  /**
   * 登录后跳转路径 — 从 URL 参数解析
   * Post-login redirect path — parsed from URL params
   *
   * 从 ?next= 参数读取登录成功后要跳转的路径，
   * 必须以 "/" 开头以防止开放重定向攻击，缺省值为 /dashboard。
   * Reads the path to redirect after successful login from ?next= param.
   * Must start with "/" to prevent open redirect attacks, defaults to /dashboard.
   */
  const nextPath = useMemo(() => {
    const value = searchParams.get("next");
    return value && value.startsWith("/") ? value : "/dashboard";
  }, [searchParams]);

  /**
   * URL 传入的登录错误类型
   * Login error type passed via URL
   *
   * 从 ?error= 参数读取错误代码，用于显示特定的错误提示信息。
   * Reads error code from ?error= param for displaying specific error messages.
   */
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

  /**
   * 密码登录表单提交处理器
   * Password login form submission handler
   *
   * 处理密码登录流程，包含两条路径：
   * Handles password login flow, with two paths:
   *  1. 本地开发账号（admin/admin）：调用 /api/auth/local-login 接口
   *     Local dev account (admin/admin): call /api/auth/local-login endpoint
   *  2. Supabase 账号：调用 supabase.auth.signInWithPassword 并二次校验白名单
   *     Supabase account: call supabase.auth.signInWithPassword + secondary allowlist check
   *
   * 登录成功后跳转到 nextPath 并刷新页面以触发服务端会话校验。
   * On successful login, redirect to nextPath and refresh the page to trigger server-side session validation.
   *
   * @param event - 表单提交事件对象
   * @param event - form submit event object
   */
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

  /**
   * 邮箱魔法链接登录处理器
   * Email magic link login handler
   *
   * 调用 Supabase signInWithOtp 向用户邮箱发送一次性登录链接。
   * Calls Supabase signInWithOtp to send a one-time login link to the user's email.
   * 流程：校验配置 → 校验邮箱 → 校验白名单 → 发送邮件 → 显示成功提示。
   * Flow: validate config → validate email → validate allowlist → send email → show success message.
   * 用户点击邮件中的链接后会跳转至 /auth/callback，在该处完成会话创建。
   * After clicking the link in email, user lands on /auth/callback where session creation completes.
   */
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
