import { LayoutDashboard, Wallet, Coins, ArrowRightLeft, ShieldAlert, FileCode2, Settings } from "lucide-react";

export const dashboardNavigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Wallets", href: "/dashboard/wallets", icon: Wallet },
  { label: "Tokens", href: "/dashboard/tokens", icon: Coins },
  { label: "Transactions", href: "/dashboard/transactions", icon: ArrowRightLeft },
  { label: "Approvals", href: "/dashboard/approvals", icon: ShieldAlert },
  { label: "Contracts", href: "/dashboard/contracts", icon: FileCode2 },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
] as const;
