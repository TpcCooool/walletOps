import {
  ArrowRightLeft,
  Coins,
  LayoutDashboard,
  ShieldAlert,
  Wallet,
} from "lucide-react";

export const dashboardNavigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Approvals", href: "/dashboard/approvals", icon: ShieldAlert },
  { label: "Wallets", href: "/dashboard/wallets", icon: Wallet },
  { label: "Tokens", href: "/dashboard/tokens", icon: Coins },
  { label: "Transactions", href: "/dashboard/transactions", icon: ArrowRightLeft },
] as const;
