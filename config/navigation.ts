import {
  ArrowRightLeft,
  Coins,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export type NavGroup = {
  group: string;
  items: NavItem[];
};

export const dashboardNavigation: NavGroup[] = [
  {
    group: "Monitor",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "Approvals", href: "/dashboard/approvals", icon: ShieldAlert },
    ],
  },
  {
    group: "Portfolio",
    items: [
      { label: "Wallets", href: "/dashboard/wallets", icon: Wallet },
      { label: "Tokens", href: "/dashboard/tokens", icon: Coins },
      {
        label: "Transactions",
        href: "/dashboard/transactions",
        icon: ArrowRightLeft,
      },
    ],
  },
  {
    group: "System",
    items: [{ label: "Settings", href: "/dashboard/settings", icon: Settings }],
  },
];

// Flat list for pathname → label lookups (e.g. dynamic header title).
export const dashboardNavItems: NavItem[] = dashboardNavigation.flatMap(
  (section) => section.items,
);

export function getActiveNavItem(pathname: string): NavItem | undefined {
  // Prefer the most specific (longest href) match so /dashboard doesn't
  // shadow /dashboard/approvals.
  return [...dashboardNavItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.href === "/dashboard"
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
}
