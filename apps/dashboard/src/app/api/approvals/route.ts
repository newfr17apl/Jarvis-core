import { NextResponse } from "next/server";
import { createSupabaseClient } from "@/lib/supabase";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const taskId = typeof body?.task_id === "string" ? body.task_id : "";
    const decision = body?.decision;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!taskId) {
      return NextResponse.json({ error: "task_id is required" }, { status: 400 });
    }
    if (decision !== "approve" && decision !== "reject") {
      return NextResponse.json({ error: "decision must be approve or reject" }, { status: 400 });
    }
    if (decision === "reject" && !reason) {
      return NextResponse.json({ error: "A rejection reason is required" }, { status: 400 });
    }

    const authHeader = req.headers.get("authorization");
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const client = createSupabaseClient();
    if (client && authHeader && supabaseUrl) {
      const fnRes = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/functions/v1/approve-task`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        },
        body: JSON.stringify({ task_id: taskId, decision, reason: reason || undefined }),
      });
      const fnJson = await fnRes.json();
      return NextResponse.json(fnJson, { status: fnRes.status });
    }

    return NextResponse.json({
      mode: "demo",
      task: {
        id: taskId,
        status: decision === "approve" ? "queued" : "rejected",
        decidedAt: new Date().toISOString(),
        rejectionReason: decision === "reject" ? reason : undefined,
      },
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
