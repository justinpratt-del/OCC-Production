"use client";

import { useRef, useState } from "react";
import { AUTOMATION_LIST } from "@/lib/automations";
import { timeAgo } from "@/lib/util";
import { Avatar } from "./Avatar";
import { MenuBtn } from "./Board";
import { useBoard } from "./BoardProvider";
import { Popover } from "./Popover";

export type PageKey = "production" | "stock" | "overviews" | "admin";
export const PAGES: { key: PageKey; title: string; hint: string; icon: string }[] = [
  { key: "production", title: "Production", hint: "Styles, steps and automations", icon: "🧵" },
  { key: "stock", title: "Stock", hint: "Trims, warehouse and store stock", icon: "📦" },
  { key: "overviews", title: "Overviews", hint: "What's late, blocked and who has what", icon: "📊" },
  { key: "admin", title: "Admin", hint: "Tasks, events and meetings (coming soon)", icon: "🗂️" },
];

export function TopBar({
  page, setPage, search, setSearch, person, setPerson, onSignOut,
}: {
  page: PageKey; setPage: (p: PageKey) => void;
  search: string; setSearch: (v: string) => void;
  person: string | null; setPerson: (v: string | null) => void;
  onSignOut?: () => void;
}) {
  const current = PAGES.find((p) => p.key === page) ?? PAGES[0];
  const { snap, me, store } = useBoard();
  return (
    <header className="border-b border-line bg-white">
      <div className="flex h-12 items-center gap-3 bg-[#292f4c] px-4 text-white">
        <img src="/occ-logo-white.png" alt="OCC" className="h-6 w-auto" />
        <span className="truncate font-semibold">Orphan Clothing Co.</span>
        <span className="hidden text-white/60 sm:inline">· Team workspace</span>
        <div className="ml-auto flex items-center gap-1">
          {store.mode === "demo" && <span className="mr-2 rounded bg-[#ffcb00] px-2 py-0.5 text-[12px] font-semibold text-ink">DEMO<span className="hidden sm:inline"> · saved in this browser only</span></span>}
          <Bell />
          <UserMenu onSignOut={onSignOut} />
        </div>
      </div>

      <div className="px-6 pb-3 pt-5 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[28px] font-semibold leading-none">{current.title}</h1>
          <PageMenu page={page} setPage={setPage} />
          <UndoButton />
        </div>
        {page === "production" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <NewStyleButton />
          <div className="flex h-8 items-center gap-1.5 rounded border border-line px-2 focus-within:border-primary">
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="#676879" strokeWidth="1.8"><circle cx="9" cy="9" r="6" /><path d="M14 14l4 4" /></svg>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search styles" className="w-36 text-[14px] outline-none sm:w-48" />
          </div>
          <div className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5">
            <span className="px-1 text-[13px] text-ink-soft">Person</span>
            {snap.members.map((m) => (
              <button
                key={m.id}
                onClick={() => setPerson(person === m.id ? null : m.id)}
                title={`Show ${m.name}'s styles and steps`}
                className={`rounded-full transition-opacity ${person && person !== m.id ? "opacity-30" : ""} ${person === m.id ? "ring-2 ring-primary ring-offset-1" : ""}`}
              >
                <Avatar m={m} size={24} />
              </button>
            ))}
          </div>
          {(search || person) && <button onClick={() => { setSearch(""); setPerson(null); }} className="btn-ghost text-[13px] text-primary">Clear filters</button>}
          {me === null && store.mode === "live" && <span className="text-[13px] text-[#d83a52]">Your email isn&apos;t on the team list yet.</span>}
          <span className="ml-auto" />
          <AutomationsButton />
        </div>
        )}
      </div>
    </header>
  );
}

function NewStyleButton() {
  const { snap, addItem, setOpenItemId } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<string | null | undefined>(undefined);
  const [name, setName] = useState("");
  const templatesGroup = snap.groups.find((g) => g.key === "templates");
  const upNext = snap.groups.find((g) => g.key === "up_next") ?? snap.groups[0];
  const templates = snap.items.filter((i) => i.group_id === templatesGroup?.id);

  const create = () => {
    if (!name.trim() || !upNext) return;
    const id = addItem(upNext.id, name.trim(), tpl ?? undefined);
    setOpen(false); setTpl(undefined); setName("");
    setOpenItemId(id);
  };
  return (
    <>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="btn-primary font-medium">New style ▾</button>
      {open && (
        <Popover anchor={ref.current} onClose={() => { setOpen(false); setTpl(undefined); }} width={290} align="left">
          {tpl === undefined ? (
            <>
              <p className="px-2 pb-1 pt-1 text-[12px] text-ink-soft">Start from a template (steps and owners included)</p>
              {templates.map((t) => <MenuBtn key={t.id} onClick={() => setTpl(t.id)}>{t.name.replace(/^TEMPLATE – /, "")}</MenuBtn>)}
              <div className="my-1 border-t border-line" />
              <MenuBtn onClick={() => setTpl(null)}>Blank style (no steps)</MenuBtn>
            </>
          ) : (
            <div className="p-1">
              <p className="mb-2 text-[13px] text-ink-soft">Style name (goes into Up next)</p>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} placeholder="e.g. Union Straight Leg – Run 2" className="mb-2 h-9 w-full rounded border border-line px-2 text-[14px] outline-none focus:border-primary" />
              <div className="flex justify-end gap-2">
                <button onClick={() => setTpl(undefined)} className="btn-ghost">Back</button>
                <button onClick={create} disabled={!name.trim()} className="btn-primary disabled:opacity-40">Create</button>
              </div>
            </div>
          )}
        </Popover>
      )}
    </>
  );
}

function Bell() {
  const { notifications, markAllRead, setOpenItemId, store } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="relative flex h-9 w-9 items-center justify-center rounded hover:bg-white/10" aria-label="Notifications">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 8a5 5 0 0110 0v4l1.5 2.5h-13L5 12z" strokeLinejoin="round" /><path d="M8 16.5a2 2 0 004 0" /></svg>
        {unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-[#e2445c] px-1 text-center text-[11px] font-semibold leading-[18px]">{unread}</span>}
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={360} align="right">
          <div className="flex items-center justify-between px-2 pb-2 pt-1">
            <span className="font-semibold">Notifications</span>
            {unread > 0 && <button onClick={markAllRead} className="text-[13px] text-primary hover:underline">Mark all as read</button>}
          </div>
          <div className="scroll-thin max-h-[60vh] overflow-y-auto">
            {notifications.length === 0 && <p className="px-2 py-6 text-center text-[14px] text-ink-soft">Nothing yet. Alerts from the automations land here.</p>}
            {notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  if (n.item_id) setOpenItemId(n.item_id);
                  if (!n.read) store.markRead([n.id]).catch(() => {});
                  setOpen(false);
                }}
                className={`flex w-full gap-2 rounded px-2 py-2 text-left hover:bg-canvas ${n.read ? "" : "bg-primary-soft/40"}`}
              >
                <span className="mt-0.5">⚡</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium">{n.title}</span>
                  <span className="block text-[13px] text-ink-soft">{n.body}</span>
                </span>
                <span className="shrink-0 text-[12px] text-ink-soft">{timeAgo(n.created_at)}</span>
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

function UserMenu({ onSignOut }: { onSignOut?: () => void }) {
  const { me } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="ml-1 rounded-full" aria-label="Account"><Avatar m={me ?? undefined} size={30} /></button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={220} align="right">
          <p className="px-2 py-1 text-[14px] font-medium">{me?.name ?? "Not on team list"}</p>
          <p className="px-2 pb-2 text-[12px] text-ink-soft">{me?.email}</p>
          {onSignOut && <MenuBtn onClick={onSignOut}>Sign out</MenuBtn>}
        </Popover>
      )}
    </>
  );
}

function AutomationsButton() {
  const { runDailyCheck } = useBoard();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-ghost border border-line text-[14px]">⚡ Automations</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setOpen(false)}>
          <div className="scroll-thin max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-pop" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[20px] font-semibold">Board automations</h3>
              <button onClick={() => setOpen(false)} className="text-[20px] text-ink-soft">×</button>
            </div>
            <ol className="flex flex-col gap-2">
              {AUTOMATION_LIST.map((a, i) => (
                <li key={i} className="rounded-lg border border-line p-3 text-[14px]">
                  <span className="text-ink-soft">When </span>{a.when.replace(/^When /, "")}
                  <span className="block font-medium text-primary">→ {a.then}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[13px] text-ink-soft">The daily checks run automatically every morning at about 06:00. You can also run them now:</p>
            <div className="mt-2 flex items-center gap-3">
              <button onClick={async () => { const n = await runDailyCheck(); setMsg(n ? `Sent ${n} alert${n === 1 ? "" : "s"}.` : "Nothing needs an alert today."); }} className="btn-primary">Run daily check now</button>
              {msg && <span className="text-[14px]">{msg}</span>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function UndoButton() {
  const { undoLabels, undo } = useBoard();
  const last = undoLabels.at(-1);
  return (
    <button
      onClick={undo}
      disabled={!last}
      title={last ? `Undo: ${last} (Ctrl/⌘ + Z)` : "Nothing to undo"}
      className="btn-ghost border border-line disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4L3 8l4 4" /><path d="M3 8h9a5 5 0 010 10H9" /></svg>
      Undo{undoLabels.length > 0 && <span className="rounded-full bg-[#e6e9ef] px-1.5 text-[12px]">{undoLabels.length}</span>}
    </button>
  );
}

function PageMenu({ page, setPage }: { page: PageKey; setPage: (p: PageKey) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="btn-ghost border border-line text-[14px]" aria-label="Switch page">
        Pages <span className="text-ink-soft">▾</span>
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={290} align="left">
          {PAGES.map((p) => (
            <button
              key={p.key}
              onClick={() => { setPage(p.key); setOpen(false); }}
              className={`flex w-full items-start gap-3 rounded px-2 py-2 text-left hover:bg-canvas ${p.key === page ? "bg-primary-soft/50" : ""}`}
            >
              <span className="text-[18px] leading-none">{p.icon}</span>
              <span>
                <span className="block text-[14px] font-medium">{p.title}</span>
                <span className="block text-[12px] text-ink-soft">{p.hint}</span>
              </span>
            </button>
          ))}
        </Popover>
      )}
    </>
  );
}
