"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ConnectWalletButton } from "@/components/wallet/connect-wallet-button";
import { dashboardNavigation } from "@/config/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useWalletStore } from "@/lib/store/use-wallet-store";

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

export function DashboardShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string>("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { loadWallets, clearWallets, hasLoaded } = useWalletStore();
  const isSupabaseConfigured = useMemo(
    () =>
      Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
      ),
    [],
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email || "";
      setUserEmail(email);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const email = session?.user?.email || "";
        setUserEmail(email);
        if (!email) {
          clearWallets();
        } else if (!isEmailAllowedOnClient(email)) {
          void supabase.auth.signOut().finally(() => {
            clearWallets();
            router.replace("/login?error=email_not_allowed");
          });
        }
      },
    );

    return () => {
      data.subscription.unsubscribe();
    };
  }, [clearWallets, isSupabaseConfigured, router]);

  useEffect(() => {
    if (!isSupabaseConfigured || hasLoaded) {
      return;
    }
    void loadWallets();
  }, [hasLoaded, isSupabaseConfigured, loadWallets]);

  const handleLogout = async () => {
    if (!isSupabaseConfigured) {
      router.replace("/login");
      return;
    }

    setIsLoggingOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      await fetch("/api/auth/logout", { method: "POST" });
      clearWallets();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-black/10 bg-white px-4 py-5 dark:border-white/10 dark:bg-[#0f151d] lg:block">
        <Link href="/dashboard" className="block px-2 text-lg font-semibold text-[#1d4ed8] dark:text-[#3b82f6]">
          WalletOps Console
        </Link>
        <nav className="mt-8 space-y-1">
          {dashboardNavigation.map((item) => {
            const isActive =
              item.href === "/dashboard"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition",
                  isActive
                    ? "bg-[#1d4ed8] text-white"
                    : "text-foreground/70 hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]",
                ].join(" ")}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 border-b border-black/10 bg-white/90 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#0f151d]/90 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav className="flex gap-2 overflow-x-auto lg:hidden">
              {dashboardNavigation.map((item) => {
                const isActive =
                  item.href === "/dashboard"
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={[
                      "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition",
                      isActive
                        ? "bg-[#1d4ed8] text-white"
                        : "text-foreground/70 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
                    ].join(" ")}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              {userEmail ? (
                <span className="hidden text-xs text-foreground/60 sm:inline">
                  {userEmail}
                </span>
              ) : null}
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="rounded-md border border-black/10 px-3 py-2 text-xs font-medium transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/[0.06]"
              >
                {isLoggingOut ? "退出中..." : "退出登录"}
              </button>
              <ConnectWalletButton />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
