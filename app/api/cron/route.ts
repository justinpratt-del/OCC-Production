// Daily alerts. Vercel calls this every morning (see vercel.json).
// It also keeps the free Supabase project awake (free projects pause after a week of no activity).

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { dailyRules, saToday } from "@/lib/automations";
import type { Snapshot } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Supabase keys missing" }, { status: 500 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const [members, groups, items, steps] = await Promise.all([
    sb.from("members").select("*"),
    sb.from("groups").select("*"),
    sb.from("items").select("*"),
    sb.from("steps").select("*"),
  ]);
  const err = members.error || groups.error || items.error || steps.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });

  const snap = { members: members.data, groups: groups.data, items: items.data, steps: steps.data, trims: [], trimMoves: [] } as Snapshot;
  const { today, weekday } = saToday();
  let list = dailyRules(snap, today, weekday);

  // Don't send the same alert twice in one day (e.g. if the job is re-run).
  const { data: sentToday } = await sb.from("notifications").select("member_id,item_id,title").gte("created_at", `${today}T00:00:00+02:00`);
  const seen = new Set((sentToday ?? []).map((n) => `${n.member_id}|${n.item_id}|${n.title}`));
  list = list.filter((n) => !seen.has(`${n.member_id}|${n.item_id}|${n.title}`));

  if (list.length) {
    const ins = await sb.from("notifications").insert(list);
    if (ins.error) return NextResponse.json({ error: ins.error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, today, sent: list.length });
}
