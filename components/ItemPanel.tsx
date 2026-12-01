"use client";

import { useEffect, useState } from "react";
import { CURRENT_STEP, ON_TRACK, STEP_STATUS, labelColor } from "@/lib/config";
import type { Activity, Update } from "@/lib/types";
import { fmtDate, nowIso, timeAgo, uuid } from "@/lib/util";
import { Avatar } from "./Avatar";
import { useBoard } from "./BoardProvider";
import { PeopleCell, StatusCell } from "./cells";

type Tab = "updates" | "steps" | "activity";

export function ItemPanel() {
  const { snap, openItemId, setOpenItemId, store, me, memberById, activityVersion, updateItem } = useBoard();
  const item = snap.items.find((i) => i.id === openItemId);
  const [tab, setTab] = useState<Tab>("updates");
  const [updates, setUpdates] = useState<Update[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!openItemId) return;
    store.listUpdates(openItemId).then(setUpdates).catch(() => {});
    store.listActivity(openItemId).then(setActivity).catch(() => {});
  }, [openItemId, store, activityVersion]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpenItemId(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [setOpenItemId]);

  if (!item) return null;
  const group = snap.groups.find((g) => g.id === item.group_id);

  async function post() {
    if (!draft.trim() || !item) return;
    setPosting(true);
    const u: Update = { id: uuid(), item_id: item.id, author_id: me?.id ?? null, body: draft.trim(), created_at: nowIso() };
    try {
      await store.addUpdate(u);
      setUpdates((list) => [u, ...list]);
      setDraft("");
    } finally {
      setPosting(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setOpenItemId(null)} />
      <aside className="fixed right-0 top-0 z-40 flex h-full w-full max-w-[620px] flex-col bg-white shadow-pop">
        <header className="border-b border-line px-6 pb-0 pt-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-1 flex items-center gap-1.5 text-[13px] text-ink-soft">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: group?.color }} />{group?.title}
              </p>
              <h2 className="text-[22px] font-semibold leading-tight">{item.name}</h2>
              <div className="mt-2 flex flex-wrap gap-2 text-[12px]">
                {item.current_step && <Pill color={labelColor(CURRENT_STEP, item.current_step)}>{item.current_step}</Pill>}
                {item.on_track && <Pill color={labelColor(ON_TRACK, item.on_track)}>{item.on_track}</Pill>}
                {item.current_completion && <span className="rounded-full bg-canvas px-2 py-0.5">Completion: {fmtDate(item.current_completion)}</span>}
                {item.blocked_by.length > 0 && <span className="rounded-full bg-[#fdecea] px-2 py-0.5 text-[#d83a52]">Blocked: {item.blocked_by.join(", ")}</span>}
              </div>
            </div>
            <button onClick={() => setOpenItemId(null)} className="flex h-8 w-8 items-center justify-center rounded text-[20px] text-ink-soft hover:bg-canvas" aria-label="Close">×</button>
          </div>
          <nav className="mt-4 flex gap-1">
            {(["updates", "steps", "activity"] as Tab[]).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`border-b-2 px-3 pb-2 text-[14px] capitalize ${tab === t ? "border-primary font-medium text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
                {t === "updates" ? `Updates${updates.length ? ` (${updates.length})` : ""}` : t === "activity" ? "Activity log" : "Steps"}
              </button>
            ))}
          </nav>
        </header>

        <div className="scroll-thin flex-1 overflow-y-auto bg-canvas px-6 py-5">
          {tab === "updates" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-lg border border-line bg-white p-3">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(); }}
                  placeholder="Write an update… e.g. Sewing 60%, waiting on rivets, new completion 18 Nov"
                  rows={3}
                  className="w-full resize-y text-[14px] outline-none"
                />
                <div className="flex justify-end">
                  <button disabled={!draft.trim() || posting} onClick={post} className="btn-primary disabled:opacity-40">Update</button>
                </div>
              </div>
              {updates.length === 0 && <p className="py-8 text-center text-[14px] text-ink-soft">No updates yet. Post the first one from today&apos;s meeting.</p>}
              {updates.map((u) => {
                const a = u.author_id ? memberById(u.author_id) : undefined;
                return (
                  <article key={u.id} className="rounded-lg border border-line bg-white p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <Avatar m={a} size={30} />
                      <span className="font-medium">{a?.name ?? "Unknown"}</span>
                      <span className="ml-auto text-[12px] text-ink-soft" title={new Date(u.created_at).toLocaleString()}>{timeAgo(u.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{u.body}</p>
                  </article>
                );
              })}
            </div>
          )}

          {tab === "steps" && <StepsList itemId={item.id} />}

          {tab === "activity" && (
            <ul className="flex flex-col">
              {activity.length === 0 && <p className="py-8 text-center text-[14px] text-ink-soft">No changes logged yet.</p>}
              {activity.map((a) => {
                const m = a.actor_id ? memberById(a.actor_id) : undefined;
                return (
                  <li key={a.id} className="flex items-start gap-3 border-b border-line py-2.5 text-[13px]">
                    <span className="w-12 shrink-0 text-ink-soft" title={new Date(a.created_at).toLocaleString()}>{timeAgo(a.created_at)}</span>
                    {m ? <Avatar m={m} size={22} /> : <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#ffcb00] text-[12px]" title="Automation">⚡</span>}
                    <span className="leading-snug">{a.text}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center gap-2 border-t border-line px-6 py-3 text-[13px] text-ink-soft">
          Owner
          <div className="overflow-hidden rounded border border-line"><PeopleCell width={90} value={item.owners} onChange={(v) => updateItem(item.id, { owners: v })} /></div>
        </footer>
      </aside>
    </>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return <span className="rounded-full px-2 py-0.5 font-medium text-white" style={{ background: color }}>{children}</span>;
}

/** Phone-friendly list of steps: tap a status to change it. */
function StepsList({ itemId }: { itemId: string }) {
  const { snap, updateStep, memberById } = useBoard();
  const steps = snap.steps.filter((s) => s.item_id === itemId).sort((a, b) => a.position - b.position);
  return (
    <ul className="flex flex-col gap-2">
      {steps.map((s) => (
        <li key={s.id} className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: labelColor(STEP_STATUS, s.status) }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium">{s.name}</p>
            <p className="truncate text-[12px] text-ink-soft">
              {[s.owners.map((o) => memberById(o)?.name).filter(Boolean).join(", "), s.location, s.due_back && `back ${fmtDate(s.due_back)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="overflow-hidden rounded">
            <StatusCell width={130} value={s.status} labels={STEP_STATUS} onChange={(v) => updateStep(s.id, { status: v })} />
          </div>
        </li>
      ))}
      {steps.length === 0 && <p className="py-8 text-center text-[14px] text-ink-soft">No steps. Add them from the board.</p>}
    </ul>
  );
}
