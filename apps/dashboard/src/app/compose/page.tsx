"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Send, Sparkles } from "lucide-react";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META, type PlatformVariant, type SocialPlatform } from "@/lib/types";

const ALL_PLATFORMS: SocialPlatform[] = ["x", "youtube", "instagram", "snapchat", "facebook"];

export default function ComposePage() {
  const { addApprovalTasks } = useOmniSocial();
  const [title, setTitle] = useState("Global M2 vs Daily Noise");
  const [baseCaption, setBaseCaption] = useState(
    "After 3 bull and 3 bear markets since 2015, the lesson never changes: daily headlines trap retail, while global M2 and real yields drive every major crypto cycle. Track the liquidity plumbing, not the panic.",
  );
  const [mediaUrl, setMediaUrl] = useState("");
  const [tone, setTone] = useState("strategic");
  const [selected, setSelected] = useState<SocialPlatform[]>(["x", "youtube", "instagram"]);
  const [variants, setVariants] = useState<PlatformVariant[]>([]);
  const [generatorMode, setGeneratorMode] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedCount, setSubmittedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const togglePlatform = (p: SocialPlatform) => {
    setSelected((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleGenerate = async () => {
    setError(null);
    setSubmittedCount(null);
    if (!baseCaption.trim() || selected.length === 0) {
      setError("Write a caption and select at least one platform.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/variants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, base_caption: baseCaption, platforms: selected, tone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate variants");
      setVariants(json.variants || []);
      setGeneratorMode(json.generator === "llm" ? `LLM (${json.model})` : "Deterministic fallback (no LLM key set)");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const updateVariantCaption = (platform: SocialPlatform, caption: string) => {
    setVariants((prev) => prev.map((v) => (v.platform === platform ? { ...v, caption } : v)));
  };

  const handleSubmitForApproval = async () => {
    setError(null);
    if (selected.length === 0 || !baseCaption.trim()) {
      setError("Select at least one platform and enter a caption.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          base_caption: baseCaption,
          platforms: selected,
          tone,
          media_urls: mediaUrl.trim() ? [mediaUrl.trim()] : [],
          variants: variants.length > 0 ? variants : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit post");
      if (Array.isArray(json.tasks)) {
        addApprovalTasks(json.tasks);
        setSubmittedCount(json.tasks.length);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Cross-Post Composer</h1>
        <p className="text-sm text-slate-400">
          Write once, auto-adapt captions per platform, and queue JARVIS approval tasks before any worker publishes.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-4 rounded-xl border border-navy-700/80 bg-navy-900 p-5 lg:col-span-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Target Platforms
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_PLATFORMS.map((p) => {
                const active = selected.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-gold-500 bg-gold-500/20 text-gold-400"
                        : "border-navy-700 bg-navy-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {PLATFORM_META[p].name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Post / Video Title (optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-white focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Base Caption / Thesis</label>
            <textarea
              rows={5}
              value={baseCaption}
              onChange={(e) => setBaseCaption(e.target.value)}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-white focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Voice / Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-white"
              >
                <option value="strategic">Strategic Macro</option>
                <option value="contrarian">Contrarian / Punchy</option>
                <option value="educational">Educational</option>
                <option value="casual">Casual</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Media URL or Local Path</label>
              <input
                type="text"
                placeholder="https://... or C:\video.mp4"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {error && <div className="rounded-lg bg-red-950/70 p-3 text-xs text-red-300">{error}</div>}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-lg border border-gold-500/50 bg-gold-500/15 px-4 py-2 text-xs font-semibold text-gold-400 hover:bg-gold-500/25 disabled:opacity-50"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generate Platform Variants
            </button>
            <button
              type="button"
              onClick={handleSubmitForApproval}
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-gold-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-gold-400 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Submit for Approval
            </button>
          </div>

          {submittedCount !== null && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Queued {submittedCount} approval task{submittedCount === 1 ? "" : "s"}.
              </span>
              <Link href="/approvals" className="font-semibold text-gold-400 hover:underline">
                Review in Approvals →
              </Link>
            </div>
          )}
        </div>

        {/* Variants Preview */}
        <div className="space-y-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Platform Variants Preview
            </h2>
            {generatorMode && <span className="text-xs text-slate-400">Generator: {generatorMode}</span>}
          </div>

          {variants.length === 0 ? (
            <div className="rounded-xl border border-dashed border-navy-700 bg-navy-900/50 p-10 text-center text-sm text-slate-400">
              Click <strong>Generate Platform Variants</strong> to preview tailored captions, lengths, and hashtags for each selected platform.
            </div>
          ) : (
            <div className="space-y-4">
              {variants.map((v) => {
                const meta = PLATFORM_META[v.platform];
                const over = v.caption.length > v.maxChars;
                return (
                  <div key={v.platform} className="rounded-xl border border-navy-700/80 bg-navy-900 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${meta.badgeBg}`}>
                          {meta.name}
                        </span>
                        <span className="text-xs text-slate-400">Tone: {v.tone}</span>
                      </div>
                      <span className={`text-xs ${over ? "text-red-400" : "text-slate-400"}`}>
                        {v.caption.length} / {v.maxChars} chars
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      value={v.caption}
                      onChange={(e) => updateVariantCaption(v.platform, e.target.value)}
                      className="w-full rounded-lg border border-navy-700 bg-navy-950 p-2.5 text-xs leading-relaxed text-slate-100 focus:border-gold-500 focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {v.hashtags.map((tag) => (
                        <span key={tag} className="rounded bg-navy-800 px-2 py-0.5 text-[11px] text-gold-400">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
