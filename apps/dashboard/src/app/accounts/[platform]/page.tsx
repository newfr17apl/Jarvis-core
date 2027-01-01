"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink, Flame, KeyRound, TrendingUp } from "lucide-react";
import { SimpleBarChart } from "@/components/MiniChart";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META, type SocialPlatform } from "@/lib/types";

export default function AccountDetailPage() {
  const params = useParams<{ platform: string }>();
  const { data } = useOmniSocial();
  const account = data.accounts.find((a) => a.platform === params.platform);

  if (!account) {
    return (
      <div className="rounded-xl border border-navy-700 bg-navy-900 p-8 text-center">
        <p className="text-slate-300">Platform not found.</p>
        <Link href="/" className="mt-4 inline-block text-sm text-gold-400 hover:underline">
          Back to Overview
        </Link>
      </div>
    );
  }

  const meta = PLATFORM_META[account.platform as SocialPlatform];
  const last14 = account.history.slice(-14);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Overview
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">{account.displayName}</h1>
            <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${meta.badgeBg}`}>
              {meta.name}
            </span>
            {account.isPlaceholder && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs text-amber-300">
                Placeholder Data — Not Connected
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {account.handle} · {account.niche}
          </p>
        </div>

        <div className="flex gap-2">
          {account.profileUrl && (
            <a
              href={account.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-navy-700 bg-navy-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-navy-800"
            >
              Open Profile <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <Link
            href="/compose"
            className="rounded-lg bg-gold-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-gold-400"
          >
            Compose for {meta.short}
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">Followers</div>
          <div className="mt-1 text-2xl font-bold text-white">{account.followers.toLocaleString()}</div>
          <div className="mt-1 text-xs text-emerald-400">+{account.followerDelta30d.toLocaleString()} (30d)</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">30-Day Views</div>
          <div className="mt-1 text-2xl font-bold text-white">{account.views30d.toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">Engagement Rate</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">{account.engagementRate}%</div>
        </div>
        <div className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
          <div className="text-xs text-slate-400">{account.revenueSourceLabel}</div>
          <div className="mt-1 text-2xl font-bold text-gold-400">${account.monthlyRevenueUsd.toFixed(2)}</div>
        </div>
      </div>

      {/* 14-day views chart */}
      <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
          Daily Views (Last 14 Days)
        </h2>
        <SimpleBarChart
          items={last14.map((pt) => ({
            label: pt.date.slice(5),
            value: pt.views,
            color: meta.color,
          }))}
          height={180}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-gold-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Top Posts</h2>
          </div>
          <div className="divide-y divide-navy-700/60">
            {account.topPosts.map((p) => (
              <div key={p.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-white">{p.title}</div>
                  <div className="text-xs text-slate-400">{p.publishedAt}</div>
                </div>
                <p className="mt-1 text-xs text-slate-400">{p.excerpt}</p>
                <div className="mt-2 flex gap-4 text-xs text-slate-300">
                  <span>{p.views.toLocaleString()} views</span>
                  <span>{p.likes.toLocaleString()} likes</span>
                  <span className="text-emerald-300">{p.engagementRate}% eng</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
            <div className="mb-3 flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Trending Topics</h2>
            </div>
            <div className="space-y-2.5">
              {account.trending.map((t) => (
                <div key={t.topic} className="rounded-lg bg-navy-800/70 p-3 text-xs">
                  <div className="flex justify-between font-semibold text-white">
                    <span>{t.topic}</span>
                    <span className="text-gold-400">{t.momentum}</span>
                  </div>
                  <p className="mt-1 text-slate-400">{t.note}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
            <div className="mb-2 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-slate-400" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Worker & API Status</h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">{account.credentialNote}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
