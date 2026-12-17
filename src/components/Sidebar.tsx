"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/actions/authActions";
import {
  LayoutDashboard,
  Upload,
  ListTree,
  Tags,
  FileText,
  BarChart3,
  TrendingUp,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Übersicht", icon: LayoutDashboard },
  { href: "/import", label: "Import", icon: Upload },
  { href: "/transactions", label: "Transaktionen", icon: ListTree },
  { href: "/categories", label: "Kategorien", icon: Tags },
  { href: "/contracts", label: "Verträge", icon: FileText },
  { href: "/analysis/yearly", label: "Jahresanalyse", icon: BarChart3 },
  { href: "/forecast", label: "Prognose", icon: TrendingUp },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <nav className="hidden md:flex h-full w-56 shrink-0 flex-col gap-1 border-r border-border bg-card p-4">
      <div className="mb-4 px-2 text-lg font-semibold">Finanzmodul</div>
      {NAV_ITEMS.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
      <form action={logoutAction} className="mt-auto">
        <button type="submit" className="w-full rounded-md px-2 py-2 text-left text-sm text-muted-foreground hover:bg-accent">
          Abmelden
        </button>
      </form>
    </nav>
  );
}
