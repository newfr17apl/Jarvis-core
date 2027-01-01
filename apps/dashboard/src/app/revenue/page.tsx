"use client";

import { useMemo, useState } from "react";
import { DollarSign, Info } from "lucide-react";
import { SimpleBarChart } from "@/components/MiniChart";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META, type SocialPlatform } from "@/lib/types";

type Granularity = "daily" | "weekly" | "monthly";

export default function RevenuePage() {
  const { data } = useOmniSocial();
  const [granularity, setGranularity] = useState<Granularity>("daily");

  const { totalUsd, connectedUsd, placeholderUsd, byPlatform, chartItems } = useMemo(() => {
    const totals: Record<SocialPlatform, { amount: number; source: string; isPlaceholder: boolean }> = {
      x: { amount: 0, source: "X Creator Revenue", isPlaceholder: false },
      youtube: { amount: 0, source: "YouTube Ad Revenue", isPlaceholder: false },
      instagram: { amount: 0, source: "Instagram Bonuses", isPlaceholder: true },
      snapchat: { amount: 0, source: "Snapchat Creator Monetization", isPlaceholder: true },
      facebook: { amount: 0, source: "Facebook In-Stream & Stars", isPlaceholder: true },
    };

    const byDate = new Map<string, number>();
    for (const entry of data.revenue) {
      totals[entry.platform].amount += entry.amountUsd;
      byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entry.amountUsd);
    }

    const sortedDates = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
    let items: { label: string; value: number; color?: string }[] = [];

    if (granularity === "daily") {
      items = sortedDates.slice(-14).map(([date, val]) => ({
        label: date.slice(5),
        value: Number(val.toFixed(2)),
        color: "#eab308",
      }));
    } else if (granularity === "weekly") {
      const weeks: { label: string; value: number }[] = [];
      for (let i = 0; i < sortedDates.length; i += 7) {
        const chunk = sortedDates.slice(i, i + 7);
        const sum = chunk.reduce((s, [, v]) => s + v, 0);
        weeks.push({
          label: `Wk ${chunk[0][0].slice(5)}`,
          value: Number(sum.toFixed(2)),
        });
      }
      items = weeks.map((w) => ({ ...w, color: "#38bdf8" }));
    } else {
      const total = sortedDates.reduce((s, [, v]) => s + v, 0);
      items = [
        { label: "Oct (Est)", value: Number((total * 0.78).toFixed(2)), color: "#64748b" },
        { label: "Nov (Est)", value: Number((total * 0.89).toFixed(2)), color: "#64748b" },
        { label: "Dec (30d)", value: Number(total.toFixed(2)), color: "#eab308" },
      ];
    }

    const connected = totals.x.amount + totals.youtube.amount;
    const placeholder = totals.instagram.amount + totals.snapchat.amount + totals.facebook.amount;
    return {
      totalUsd: connected + placeholder,
      connectedUsd: connected,
      placeholderUsd: placeholder,
      byPlatform: totals,
      chartItems: items,
    };
  }, [data.revenue, granularity]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Revenue Tracker</h1>
          <p className="text-sm text-slate-400">
            Aggregated estimated earnings across X, YouTube, Instagram, Snapchat, and Facebook.
          </p>
        </div>

        <div className="flex rounded-lg border border-navy-700 bg-navy-900 p-1 text-xs">
          {(["daily", "weekly", "monthly"] as Granularity[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGranularity(g)}
              className={`rounded-md px-3 py-1.5 font-medium capitalize ${
                granularity === g ? "bg-gold-500 text-navy-950" : "text-slate-300"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Combined 30-Day Estimate</span>
            <DollarSign className="h-4 w-4 text-gold-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">${totalUsd.toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">Connected Channels (X + YouTube)</div>
          <div className="mt-2 text-2xl font-bold text-emerald-300">${connectedUsd.toFixed(2)}</div>
          <div className="mt-1 text-xs text-slate-400">Sample values until live payout sync</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">Unconnected Placeholders (IG + SC + FB)</div>
          <div className="mt-2 text-2xl font-bold text-amber-300">${placeholderUsd.toFixed(2)}</div>
          <div className="mt-1 text-xs text-slate-400">Clearly labelled sample estimates</div>
        </div>
      </div>

      <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
          {granularity.toUpperCase()} Revenue Breakdown (USD)
        </h2>
        <SimpleBarChart items={chartItems} height={200} valuePrefix="$" />
      </section>

      <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
          Per-Platform Monetization Streams
        </h2>
        <div className="divide-y divide-navy-700/60">
          {(Object.keys(byPlatform) as SocialPlatform[]).map((platform) => {
            const item = byPlatform[platform];
            const meta = PLATFORM_META[platform];
            return (
              <div key={platform} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${meta.badgeBg}`}>
                    {meta.name}
                  </span>
                  <span className="text-slate-200">{item.source}</span>
                  {item.isPlaceholder && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
                      Placeholder
                    </span>
                  )}
                </div>
                <div className="font-semibold text-white">${item.amount.toFixed(2)}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-navy-800/70 p-3 text-xs text-slate-400">
          <Info className="h-4 w-4 shrink-0 text-gold-400" />
          All figures shown in Demo Mode are sample estimates. Connect YouTube Analytics API, X Creator payouts, Meta Insights, and Snap Creator API to sync live earnings into <code>public.revenue_entries</code>.
        </div>
      </section>
    </div>
  );
}
