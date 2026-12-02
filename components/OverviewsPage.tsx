"use client";

import { saToday } from "@/lib/automations";
import { CURRENT_STEP, ON_TRACK, labelColor } from "@/lib/config";
import { level, onHand } from "@/lib/stock";
import type { Item } from "@/lib/types";
import { fmtDate } from "@/lib/util";
import { Avatar } from "./Avatar";
import { useBoard } from "./BoardProvider";
import type { PageKey } from "./TopBar";

export function OverviewsPage({ goTo }: { goTo: (p: PageKey) => void }) {
  const { snap, setOpenItemId } = useBoard();
  const { today } = saToday();
  const gid = (k: string) => snap.groups.find((g) => g.key === k)?.id;
  const skip = [gid("templates"), gid("done")];
  const live = snap.items.filter((i) => !skip.includes(i.group_id));
  const inGroup = (k: string) => live.filter((i) => i.group_id === gid(k));

  const overdue = live.filter((i) => i.current_completion && i.current_completion < today && i.on_track !== "Done");
  const red = live.filter((i) => i.on_track === "Red");
  const blocked = live.filter((i) => i.blocked_by.length);
  const dueBack = snap.steps.filter((s) => s.due_back && s.due_back <= today && s.status !== "Done" && live.some((i) => i.id === s.item_id));
  const in14 = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const upcoming = live
    .filter((i) => (i.current_completion ?? i.date_to_complete) && (i.current_completion ?? i.date_to_complete)! >= today && (i.current_completion ?? i.date_to_complete)! <= in14)
    .sort((a, b) => (a.current_completion ?? a.date_to_complete)!.localeCompare((b.current_completion ?? b.date_to_complete)!));
  const trims = snap.trims.filter((t) => !t.archived).map((t) => ({ t, qty: onHand(t.id, snap.trimMoves) })).map((r) => ({ ...r, lvl: level(r.t, r.qty) }));
  const lowTrims = trims.filter((r) => r.lvl === "low" || r.lvl === "out");

  const attention = new Map<string, { item: Item; why: string[] }>();
  const flag = (it: Item, why: string) => {
    const e = attention.get(it.id) ?? { item: it, why: [] };
    e.why.push(why);
    attention.set(it.id, e);
  };
  overdue.forEach((i) => flag(i, `Overdue since ${fmtDate(i.current_completion)}`));
  red.forEach((i) => flag(i, "Red"));
  blocked.forEach((i) => flag(i, `Blocked: ${i.blocked_by.join(", ")}`));
  dueBack.forEach((s) => {
    const it = live.find((i) => i.id === s.item_id)!;
    flag(it, `${s.name} due back ${fmtDate(s.due_back)}`);
  });

  const workload = snap.members.map((m) => {
    const open = snap.steps.filter((s) => s.owners.includes(m.id) && s.status !== "Done" && live.some((i) => i.id === s.item_id));
    const working = open.filter((s) => s.status === "Working on it").length;
    const stuck = open.filter((s) => s.status === "Stuck").length;
    const styles = new Set(open.map((s) => s.item_id)).size;
    return { m, open: open.length, working, stuck, styles };
  });
  const maxOpen = Math.max(1, ...workload.map((w) => w.open));

  return (
    <div className="flex max-w-6xl flex-col gap-8 pb-24">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Up next" value={inGroup("up_next").length} color="#579bfc" />
        <Stat label="In production" value={inGroup("in_production").length} color="#fdab3d" />
        <Stat label="Out at supplier" value={inGroup("out_at_supplier").length} color="#784bd1" />
        <Stat label="On hold" value={inGroup("on_hold").length} color="#df2f4a" />
        <Stat label="Overdue" value={overdue.length} color="#d83a52" alert={overdue.length > 0} />
        <Stat label="Trims low / out" value={lowTrims.length} color="#fdab3d" alert={lowTrims.length > 0} onClick={() => goTo("stock")} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Needs attention" empty="Nothing late, red or blocked. 👌">
          {[...attention.values()].map(({ item, why }) => (
            <StyleLine key={item.id} item={item} onOpen={() => setOpenItemId(item.id)}>
              <span className="text-[13px] text-[#d83a52]">{why.join(" · ")}</span>
            </StyleLine>
          ))}
        </Card>

        <Card title="Due in the next 14 days" empty="No completion dates in the next two weeks.">
          {upcoming.map((item) => (
            <StyleLine key={item.id} item={item} onOpen={() => setOpenItemId(item.id)}>
              <span className="text-[13px] text-ink-soft">{fmtDate(item.current_completion ?? item.date_to_complete)}</span>
            </StyleLine>
          ))}
        </Card>

        <Card title="Who has what (open steps)">
          {workload.map(({ m, open, working, stuck, styles }) => (
            <div key={m.id} className="flex items-center gap-3 py-2">
              <Avatar m={m} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between text-[14px]">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-ink-soft">{open} steps · {styles} styles</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e6e9ef]">
                  <div className="h-full rounded-full" style={{ width: `${(open / maxOpen) * 100}%`, background: m.color }} />
                </div>
                {(working > 0 || stuck > 0) && (
                  <p className="mt-0.5 text-[12px] text-ink-soft">
                    {working > 0 && `${working} working on`}{working > 0 && stuck > 0 && " · "}{stuck > 0 && <span className="text-[#d83a52]">{stuck} stuck</span>}
                  </p>
                )}
              </div>
            </div>
          ))}
        </Card>

        <Card title="Trims to reorder" empty="No trims are low. (Set a reorder level on each trim to get warnings.)" action={<button onClick={() => goTo("stock")} className="text-[13px] text-primary hover:underline">Open Stock →</button>}>
          {lowTrims.map(({ t, qty, lvl }) => (
            <div key={t.id} className="flex items-center justify-between py-2 text-[14px]">
              <span>{t.name}{t.supplier && <span className="text-ink-soft"> · {t.supplier}{t.lead_time_days ? `, ${t.lead_time_days} days` : ""}</span>}</span>
              <span className="rounded-full px-2 py-0.5 text-[12px] font-medium text-white" style={{ background: lvl === "out" ? "#df2f4a" : "#fdab3d" }}>
                {qty} {t.unit} · {lvl === "out" ? "Out" : "Low"}
              </span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, color, alert, onClick }: { label: string; value: number; color: string; alert?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className={`rounded-xl border bg-white p-4 text-left ${alert ? "border-[#f4b6c0] bg-[#fff5f6]" : "border-line"} ${onClick ? "hover:shadow-sm" : "cursor-default"}`}>
      <span className="mb-2 block h-1.5 w-8 rounded-full" style={{ background: color }} />
      <span className={`block text-[30px] font-semibold leading-none ${alert ? "text-[#d83a52]" : ""}`}>{value}</span>
      <span className="mt-1 block text-[13px] text-ink-soft">{label}</span>
    </button>
  );
}

function Card({ title, empty, action, children }: { title: string; empty?: string; action?: React.ReactNode; children: React.ReactNode }) {
  const hasKids = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {action}
      </div>
      <div className="divide-y divide-line">{hasKids ? children : <p className="py-3 text-[14px] text-ink-soft">{empty}</p>}</div>
    </section>
  );
}

function StyleLine({ item, onOpen, children }: { item: Item; onOpen: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-3 py-2 text-left hover:bg-canvas">
      <span className="h-6 w-1.5 shrink-0 rounded-full" style={{ background: labelColor(ON_TRACK, item.on_track) }} title={item.on_track ?? ""} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">{item.name}</span>
        {children}
      </span>
      {item.current_step && (
        <span className="shrink-0 rounded px-2 py-0.5 text-[12px] font-medium text-white" style={{ background: labelColor(CURRENT_STEP, item.current_step) }}>{item.current_step}</span>
      )}
    </button>
  );
}
