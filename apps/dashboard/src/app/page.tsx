"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, DollarSign, Eye, Flame, TrendingUp, Users } from "lucide-react";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META } from "@/lib/types";

export default function OverviewPage() {
  const { data } = useOmniSocial();

  const totalFollowers = data.accounts.reduce((s, a) => s + a.followers, 0);
  const totalViews30d = data.accounts.reduce((s, a) => s + a.views30d, 0);
  const avgEngagement =
    data.accounts.reduce((s, a) => s + a.engagementRate, 0) / Math.max(1, data.accounts.length);
  const totalRevenue = data.accounts.reduce((s, a) => s + a.monthlyRevenueUsd, 0);
  const pendingApprovals = data.approvals.filter((a) => a.status === "pending_approval").length;

  const allTopPosts = data.accounts.flatMap((acc) =>
    acc.topPosts.map((p) => ({ ...p, platform: acc.platform, handle: acc.handle, isPlaceholder: acc.isPlaceholder })),
  );
  allTopPosts.sort((a, b) => b.views - a.views);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Unified Social Overview</h1>
          <p className="text-sm text-slate-400">
            All five channels in one command center — analytics, cross-posting, approvals, and revenue.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link
            href="/compose"
            className="rounded-lg bg-gold-500 px-4 py-2 text-sm font-semibold text-navy-950 transition hover:bg-gold-400"
          >
            Compose Cross-Post
          </Link>
          <Link
            href="/approvals"
            className="rounded-lg border border-navy-700 bg-navy-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-navy-800"
          >
            Approvals ({pendingApprovals})
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Followers</span>
            <Users className="h-4 w-4 text-gold-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{totalFollowers.toLocaleString()}</div>
          <div className="mt-1 text-xs text-emerald-400">Across 5 platforms (3 placeholder)</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>30-Day Views</span>
            <Eye className="h-4 w-4 text-gold-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{totalViews30d.toLocaleString()}</div>
          <div className="mt-1 text-xs text-slate-400">Avg engagement {avgEngagement.toFixed(2)}%</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Est. Monthly Revenue</span>
            <DollarSign className="h-4 w-4 text-gold-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">${totalRevenue.toFixed(2)}</div>
          <div className="mt-1 text-xs text-slate-400">Includes sample placeholders</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Approvals</span>
            <CheckCircle2 className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300">{pendingApprovals}</div>
          <div className="mt-1 text-xs text-slate-400">Human-in-the-loop required</div>
        </div>
      </div>

      {/* Connected Accounts Grid */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
          Social Accounts
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.accounts.map((acc) => {
            const meta = PLATFORM_META[acc.platform];
            return (
              <Link
                key={acc.id}
                href={`/accounts/${acc.platform}`}
                className="group rounded-xl border border-navy-700/80 bg-navy-900 p-5 transition hover:border-gold-500/50 hover:bg-navy-800/70"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeBg}`}>
                        {meta.name}
                      </span>
                      {acc.status === "connected" ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          Connected
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          Placeholder
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-base font-semibold text-white">{acc.displayName}</div>
                    <div className="text-xs text-slate-400">{acc.handle}</div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-gold-400" />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-navy-700/60 pt-3 text-xs">
                  <div>
                    <div className="text-slate-400">Followers</div>
                    <div className="mt-0.5 font-semibold text-white">{acc.followers.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">30d Views</div>
                    <div className="mt-0.5 font-semibold text-white">{acc.views30d.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Eng. Rate</div>
                    <div className="mt-0.5 font-semibold text-emerald-300">{acc.engagementRate}%</div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Top Posts + Trending Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-gold-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Top Performing Posts</h2>
          </div>
          <div className="divide-y divide-navy-700/60">
            {allTopPosts.slice(0, 5).map((post) => {
              const meta = PLATFORM_META[post.platform];
              return (
                <div key={post.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeBg}`}>
                        {meta.short}
                      </span>
                      <span className="truncate text-sm font-medium text-white">{post.title}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-400">{post.excerpt}</p>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-semibold text-white">{post.views.toLocaleString()} views</div>
                    <div className="text-emerald-300">{post.engagementRate}% eng</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Trending Content</h2>
          </div>
          <div className="space-y-3">
            {data.accounts.flatMap((acc) =>
              acc.trending.slice(0, 1).map((item) => (
                <div key={`${acc.platform}-${item.topic}`} className="rounded-lg bg-navy-800/70 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{item.topic}</span>
                    <span className="text-[11px] font-medium text-gold-400">{item.momentum}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{item.note}</p>
                </div>
              )),
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
