import { NextResponse } from "next/server";
import { buildDemoDashboardData } from "@/lib/demo-data";
import { createSupabaseClient } from "@/lib/supabase";

export async function GET() {
  const client = createSupabaseClient();
  if (!client) {
    return NextResponse.json(buildDemoDashboardData());
  }

  // When Supabase env vars are configured, attempt to load live tables and
  // gracefully fall back to demo seed data if unauthenticated or empty.
  try {
    const [{ data: accounts }, { data: tasks }] = await Promise.all([
      client.from("connected_accounts").select("*").limit(20),
      client
        .from("tasks")
        .select("*")
        .in("action", ["social.publish_post", "social.delete_post", "social.update_account"])
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (!accounts || accounts.length === 0) {
      return NextResponse.json(buildDemoDashboardData());
    }

    const demo = buildDemoDashboardData();
    return NextResponse.json({
      ...demo,
      mode: "supabase",
      approvals:
        tasks && tasks.length > 0
          ? tasks.map((t: Record<string, unknown>) => ({
              id: String(t.id),
              action: t.action,
              platform: (t.args as Record<string, unknown>)?.platform ?? "x",
              riskLevel: t.risk_level ?? "high",
              status: t.status ?? "pending_approval",
              summary: String(t.summary ?? t.command_text ?? ""),
              caption: typeof (t.args as Record<string, unknown>)?.caption === "string"
                ? String((t.args as Record<string, unknown>).caption)
                : undefined,
              requestedBy: "Supabase Operator",
              createdAt: String(t.created_at ?? new Date().toISOString()),
              rejectionReason: typeof t.rejection_reason === "string" ? t.rejection_reason : undefined,
              isDemo: false,
            }))
          : demo.approvals,
    });
  } catch {
    return NextResponse.json(buildDemoDashboardData());
  }
}
