"use client";

import { useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import { useOmniSocial } from "@/lib/store";
import { PLATFORM_META } from "@/lib/types";

export default function ApprovalsPage() {
  const { data, decideTask } = useOmniSocial();
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const visible = data.approvals.filter((t) =>
    filter === "pending" ? t.status === "pending_approval" : true,
  );

  const handleApprove = async (id: string) => {
    const res = await decideTask(id, "approve");
    setFeedback(res.ok ? `Task ${id} approved and queued for worker execution.` : res.error || "Failed");
  };

  const handleReject = async (id: string) => {
    if (!rejectReason.trim()) {
      setFeedback("Enter a reason before rejecting.");
      return;
    }
    const res = await decideTask(id, "reject", rejectReason.trim());
    if (res.ok) {
      setRejectingId(null);
      setRejectReason("");
      setFeedback(`Task ${id} rejected.`);
    } else {
      setFeedback(res.error || "Failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Approvals Queue</h1>
          <p className="text-sm text-slate-400">
            Reuses JARVIS Core approval states. Posting, deleting, and account changes require owner sign-off before any worker runs.
          </p>
        </div>
        <div className="flex rounded-lg border border-navy-700 bg-navy-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              filter === "pending" ? "bg-gold-500 text-navy-950" : "text-slate-300"
            }`}
          >
            Pending ({data.approvals.filter((t) => t.status === "pending_approval").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-md px-3 py-1.5 font-medium ${
              filter === "all" ? "bg-gold-500 text-navy-950" : "text-slate-300"
            }`}
          >
            All ({data.approvals.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-gold-500/40 bg-gold-500/10 px-4 py-2.5 text-xs text-gold-300">
          {feedback}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-xl border border-navy-700 bg-navy-900 p-10 text-center text-sm text-slate-400">
          No tasks in this view.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((task) => {
            const meta = PLATFORM_META[task.platform];
            const isPending = task.status === "pending_approval";
            return (
              <div key={task.id} className="rounded-xl border border-navy-700/80 bg-navy-900 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${meta.badgeBg}`}>
                        {meta.name}
                      </span>
                      <span className="rounded bg-navy-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        {task.action}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                          task.riskLevel === "critical"
                            ? "bg-red-950 text-red-300 ring-1 ring-red-700/60"
                            : "bg-amber-950 text-amber-300 ring-1 ring-amber-700/60"
                        }`}
                      >
                        <ShieldAlert className="h-3 w-3" />
                        {task.riskLevel.toUpperCase()}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
                        {task.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{task.summary}</h3>
                    <div className="text-xs text-slate-400">
                      ID: {task.id} · Requested by {task.requestedBy}
                    </div>
                  </div>

                  {isPending && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprove(task.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve & Queue
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingId(rejectingId === task.id ? null : task.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-700/70 bg-red-950/60 px-3.5 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-900/60"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                {task.caption && (
                  <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-navy-700/60 bg-navy-950 p-3 font-sans text-xs text-slate-200">
                    {task.caption}
                  </pre>
                )}

                {task.rejectionReason && (
                  <div className="mt-3 rounded-lg bg-red-950/50 px-3 py-2 text-xs text-red-300">
                    Rejection reason: {task.rejectionReason}
                  </div>
                )}

                {rejectingId === task.id && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Required rejection reason..."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="flex-1 rounded-lg border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleReject(task.id)}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      Confirm Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
