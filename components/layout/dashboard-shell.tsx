"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { ConnectWalletButton } from "@/components/wallet/connect-wallet-button";
import {
  dashboardNavigation,
  getActiveNavItem,
} from "@/config/navigation";
import { isEmailAllowedByConfig, parseCsv } from "@/lib/auth/allowed-emails";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useWalletStore } from "@/lib/store/use-wallet-store";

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

function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="space-y-6">
      {dashboardNavigation.map((section) => (
        <div key={section.group}>
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-foreground/40">
            {section.group}
          </p>
          <div className="mt-2 space-y-1">
            {section.items.map((item) => {
              const isActive =
                item.href === "/dashboard"
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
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
          </div>
        </div>
      ))}
    </nav>
  );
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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

  const pageTitle = getActiveNavItem(pathname)?.label ?? "Dashboard";

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email || "";
      setUserEmail(email);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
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
    });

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
    setIsLoggingOut(true);
    try {
      if (isSupabaseConfigured) {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      }
      await fetch("/api/auth/logout", { method: "POST" });
      clearWallets();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const sidebarBody = (
    <div className="flex h-full flex-col">
      <Link
        href="/dashboard"
        onClick={() => setMobileNavOpen(false)}
        className="block px-2 text-lg font-semibold text-[#1d4ed8] dark:text-[#3b82f6]"
      >
        WalletOps Console
      </Link>

      <div className="mt-8 flex-1 overflow-y-auto">
        <SidebarNav
          pathname={pathname}
          onNavigate={() => setMobileNavOpen(false)}
        />
      </div>

      <div className="mt-4 border-t border-black/10 pt-4 dark:border-white/10">
        {userEmail ? (
          <p className="mb-2 truncate px-3 text-xs text-foreground/60">
            {userEmail}
          </p>
        ) : null}
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-foreground/70 transition hover:bg-black/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-white/[0.06]"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-black/10 bg-white px-4 py-5 dark:border-white/10 dark:bg-[#0f151d] lg:block">
        {sidebarBody}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-black/10 bg-white px-4 py-5 shadow-xl dark:border-white/10 dark:bg-[#0f151d]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-foreground/60 transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarBody}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 border-b border-black/10 bg-white/90 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#0f151d]/90 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-md p-2 text-foreground/70 transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-lg font-semibold">{pageTitle}</h1>
            </div>
            <ConnectWalletButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
