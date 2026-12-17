"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "@/components/Sidebar";
import { logoutAction } from "@/server/actions/authActions";

const PRIMARY = ["/", "/transactions", "/forecast", "/import"];

/** Navigation für kleine Bildschirme: vier Hauptziele + „Mehr". Auf dem Desktop ausgeblendet. */
export function BottomNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const primary = NAV_ITEMS.filter((i) => PRIMARY.includes(i.href));
  const more = NAV_ITEMS.filter((i) => !PRIMARY.includes(i.href));
  const moreActive = more.some((i) => isActive(i.href));

  return (
    <div className="md:hidden">
      {open && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-card p-2 shadow-lg">
          {more.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium",
                  isActive(item.href) ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                )}
              >
                <Icon className="size-5" />
                {item.label}
              </Link>
            );
          })}
          <form action={logoutAction}>
            <button type="submit" className="w-full rounded-md px-3 py-3 text-left text-sm text-muted-foreground hover:bg-accent">
              Abmelden
            </button>
          </form>
        </div>
      )}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch border-t border-border bg-card"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {primary.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" />
              {item.label === "Transaktionen" ? "Buchungen" : item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
            open || moreActive ? "text-primary" : "text-muted-foreground"
          )}
        >
          <MoreHorizontal className="size-5" />
          Mehr
        </button>
      </nav>
    </div>
  );
}
