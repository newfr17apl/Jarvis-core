"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { buildDemoDashboardData } from "./demo-data";
import type { ApprovalTask, DashboardData } from "./types";

interface OmniSocialContextValue {
  data: DashboardData;
  loading: boolean;
  addApprovalTasks: (tasks: ApprovalTask[]) => void;
  decideTask: (taskId: string, decision: "approve" | "reject", reason?: string) => Promise<{ ok: boolean; error?: string }>;
  resetDemo: () => void;
}

const STORAGE_KEY = "omnisocial_demo_state_v1";

const OmniSocialContext = createContext<OmniSocialContextValue | null>(null);

export function OmniSocialProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<DashboardData>(() => buildDemoDashboardData());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const res = await fetch("/api/dashboard");
        if (res.ok) {
          const remote: DashboardData = await res.json();
          if (!cancelled) {
            if (remote.mode === "demo") {
              const saved = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
              if (saved) {
                try {
                  const parsed = JSON.parse(saved) as Partial<DashboardData>;
                  if (Array.isArray(parsed.approvals)) {
                    setData({ ...remote, approvals: parsed.approvals });
                    setLoading(false);
                    return;
                  }
                } catch {
                  // Ignore invalid localStorage state
                }
              }
            }
            setData(remote);
          }
        }
      } catch {
        // Keep demo fallback
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistApprovals = (approvals: ApprovalTask[], mode: "demo" | "supabase") => {
    if (mode === "demo" && typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ approvals }));
    }
  };

  const addApprovalTasks = (tasks: ApprovalTask[]) => {
    setData((prev) => {
      const approvals = [...tasks, ...prev.approvals];
      persistApprovals(approvals, prev.mode);
      return { ...prev, approvals };
    });
  };

  const decideTask = async (
    taskId: string,
    decision: "approve" | "reject",
    reason?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: taskId, decision, reason }),
      });
      const json = await res.json();
      if (!res.ok) return { ok: false, error: json.error || "Decision failed" };

      setData((prev) => {
        const approvals = prev.approvals.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: decision === "approve" ? ("queued" as const) : ("rejected" as const),
                decidedAt: new Date().toISOString(),
                rejectionReason: decision === "reject" ? reason : undefined,
              }
            : t,
        );
        persistApprovals(approvals, prev.mode);
        return { ...prev, approvals };
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  };

  const resetDemo = () => {
    if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
    setData(buildDemoDashboardData());
  };

  return (
    <OmniSocialContext.Provider value={{ data, loading, addApprovalTasks, decideTask, resetDemo }}>
      {children}
    </OmniSocialContext.Provider>
  );
}

export function useOmniSocial() {
  const ctx = useContext(OmniSocialContext);
  if (!ctx) throw new Error("useOmniSocial must be used inside OmniSocialProvider");
  return ctx;
}
