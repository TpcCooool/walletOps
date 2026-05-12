import {
  ArrowRightLeft,
  Coins,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Wallet,
} from "lucide-react";

export const dashboardNavigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Wallets", href: "/dashboard/wallets", icon: Wallet },
  { label: "Tokens", href: "/dashboard/tokens", icon: Coins },
  { label: "Transactions", href: "/dashboard/transactions", icon: ArrowRightLeft },
  { label: "Approvals", href: "/dashboard/approvals", icon: ShieldAlert },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
] as const;
