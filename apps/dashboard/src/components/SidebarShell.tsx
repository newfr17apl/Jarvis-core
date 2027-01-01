"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircle2,
  DollarSign,
  LayoutDashboard,
  PenSquare,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META, type SocialPlatform } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/compose", label: "Compose", icon: PenSquare },
  { href: "/approvals", label: "Approvals", icon: CheckCircle2 },
  { href: "/revenue", label: "Revenue", icon: DollarSign },
];

export function SidebarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, resetDemo } = useOmniSocial();
  const pendingCount = data.approvals.filter((a) => a.status === "pending_approval").length;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full border-b border-navy-700/70 bg-navy-900 md:w-64 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gold-500/15 text-gold-400 ring-1 ring-gold-500/40">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-wide text-white">OmniSocial AI</div>
              <div className="text-[11px] text-slate-400">Powered by JARVIS Core</div>
            </div>
          </Link>
        </div>

        <nav className="space-y-1 px-3 pb-4">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-gold-500/15 text-gold-400 ring-1 ring-gold-500/30"
                    : "text-slate-300 hover:bg-navy-800 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                {href === "/approvals" && pendingCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                    {pendingCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-navy-700/70 px-4 py-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Accounts
          </div>
          <div className="space-y-1">
            {data.accounts.map((acc) => {
              const meta = PLATFORM_META[acc.platform as SocialPlatform];
              const active = pathname === `/accounts/${acc.platform}`;
              return (
                <Link
                  key={acc.id}
                  href={`/accounts/${acc.platform}`}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition ${
                    active ? "bg-navy-800 text-white" : "text-slate-300 hover:bg-navy-800/70"
                  }`}
                >
                  <span className="truncate font-medium">{meta.name}</span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      acc.status === "connected" ? "bg-emerald-400" : "bg-slate-500"
                    }`}
                    title={acc.status}
                  />
                </Link>
              );
            })}
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        {data.mode === "demo" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-6 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Demo Mode:</strong> Running on seeded sample data (Supabase env vars not set). Instagram, Snapchat, and Facebook show clearly labelled placeholder metrics.
              </span>
            </div>
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex items-center gap-1 rounded border border-amber-400/40 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
            >
              <RotateCcw className="h-3 w-3" />
              Reset demo data
            </button>
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
