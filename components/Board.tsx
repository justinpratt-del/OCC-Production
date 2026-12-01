"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BLOCKED_BY, CURRENT_STEP, ON_TRACK, SIZE_CURVE_BLANK, SIZE_RANGES, labelColor, type LabelDef } from "@/lib/config";
import { saToday } from "@/lib/automations";
import type { Group, Item } from "@/lib/types";
import { useBoard } from "./BoardProvider";
import { DateCell, DropdownCell, FileCell, PeopleCell, StatusCell, TextCell } from "./cells";
import { Popover } from "./Popover";
import { StepsTable } from "./StepsTable";

export const NAME_W = 340;
export const ITEM_COLS = [
  { key: "owners", title: "Owner", w: 90 },
  { key: "current_step", title: "Current step", w: 150 },
  { key: "on_track", title: "On track?", w: 120 },
  { key: "qty", title: "Qty", w: 70 },
  { key: "size_range", title: "Size range", w: 140 },
  { key: "size_curve", title: "Size curve", w: 250 },
  { key: "date_to_complete", title: "Date to be completed", w: 130 },
  { key: "current_completion", title: "Current completion date", w: 130 },
  { key: "blocked_by", title: "Blocked by", w: 180 },
  { key: "spec", title: "Spec sheet", w: 110 },
] as const;
export const ROW_W = NAME_W + 8 + ITEM_COLS.reduce((a, c) => a + c.w, 0) + 40;

type Filters = { search: string; person: string | null };

export function Board({ filters }: { filters: Filters }) {
  const { snap } = useBoard();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const c = localStorage.getItem("occ-collapsed");
      if (c) setCollapsed(JSON.parse(c));
      else {
        const t = snap.groups.find((g) => g.key === "templates");
        if (t) setCollapsed({ [t.id]: true });
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleGroup = (id: string) =>
    setCollapsed((c) => {
      const n = { ...c, [id]: !c[id] };
      try { localStorage.setItem("occ-collapsed", JSON.stringify(n)); } catch {}
      return n;
    });

  const match = (it: Item) => {
    const q = filters.search.trim().toLowerCase();
    if (q && !it.name.toLowerCase().includes(q)) return false;
    if (filters.person) {
      const inSteps = snap.steps.some((s) => s.item_id === it.id && s.owners.includes(filters.person!));
      if (!it.owners.includes(filters.person) && !inSteps) return false;
    }
    return true;
  };
  const filtering = Boolean(filters.search.trim() || filters.person);

  return (
    <div className="flex flex-col gap-8 pb-24">
      {[...snap.groups].sort((a, b) => a.position - b.position).map((g) => {
        const items = snap.items.filter((i) => i.group_id === g.id).filter(match).sort((a, b) => a.position - b.position);
        if (filtering && !items.length) return null;
        return (
          <GroupSection
            key={g.id}
            group={g}
            items={items}
            collapsed={!!collapsed[g.id] && !filtering}
            onToggle={() => toggleGroup(g.id)}
            expanded={expanded}
            setExpanded={(id, v) => setExpanded((e) => ({ ...e, [id]: v }))}
          />
        );
      })}
    </div>
  );
}

function GroupSection({
  group, items, collapsed, onToggle, expanded, setExpanded,
}: {
  group: Group; items: Item[]; collapsed: boolean; onToggle: () => void;
  expanded: Record<string, boolean>; setExpanded: (id: string, v: boolean) => void;
}) {
  const { moveItem, addItem } = useBoard();
  const [dragOver, setDragOver] = useState(false);
  const isTemplates = group.key === "templates";

  return (
    <section
      onDragOver={(e) => { if (e.dataTransfer.types.includes("occ/item")) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        const id = e.dataTransfer.getData("occ/item");
        if (id) moveItem(id, group.id, null);
      }}
      className={dragOver ? "rounded outline outline-2 outline-primary/40" : ""}
    >
      <div className="sticky left-0 mb-1 flex items-center gap-2" style={{ color: group.color }}>
        <button onClick={onToggle} className="flex h-7 w-7 items-center justify-center rounded hover:bg-canvas" aria-label={collapsed ? "Expand group" : "Collapse group"}>
          <svg width="14" height="14" viewBox="0 0 20 20" className={`transition-transform ${collapsed ? "-rotate-90" : ""}`} fill="currentColor"><path d="M5 7l5 6 5-6z" /></svg>
        </button>
        <h2 className="text-[18px] font-semibold">{group.title}</h2>
        <span className="text-[14px] text-ink-soft">{items.length} {items.length === 1 ? "style" : "styles"}</span>
      </div>

      {collapsed ? (
        <div className="flex h-10 items-center rounded-r border border-line pl-3 text-[14px] text-ink-soft" style={{ borderLeft: `6px solid ${group.color}`, width: ROW_W }}>
          {items.length} {items.length === 1 ? "style" : "styles"} hidden · click the arrow to show
        </div>
      ) : (
        <div style={{ width: ROW_W }}>
          <HeaderRow color={group.color} />
          {items.map((it) => (
            <div key={it.id}>
              <ItemRow item={it} color={group.color} expanded={!!expanded[it.id]} onExpand={(v) => setExpanded(it.id, v)} />
              {expanded[it.id] && <StepsTable item={it} color={group.color} />}
            </div>
          ))}
          <AddRow color={group.color} onAdd={(name) => addItem(group.id, name)} label={isTemplates ? "+ Add template" : "+ Add style"} />
          <SummaryRow items={items} />
        </div>
      )}
    </section>
  );
}

function HeaderRow({ color }: { color: string }) {
  return (
    <div className="flex">
      <div className="left-0 z-10 sm:sticky flex bg-white">
        <div className="w-[6px] shrink-0 rounded-tl" style={{ background: color }} />
        <div className="hcell justify-start border-t pl-10" style={{ width: NAME_W }}>Style</div>
      </div>
      {ITEM_COLS.map((c) => (
        <div key={c.key} className="hcell border-t" style={{ width: c.w }}>{c.title}</div>
      ))}
      <div className="hcell border-t border-r-0" style={{ width: 40 }} />
    </div>
  );
}

function ItemRow({ item, color, expanded, onExpand }: { item: Item; color: string; expanded: boolean; onExpand: (v: boolean) => void }) {
  const { snap, updateItem, setOpenItemId, moveItem } = useBoard();
  const steps = snap.steps.filter((s) => s.item_id === item.id);
  const done = steps.filter((s) => s.status === "Done").length;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [dropBefore, setDropBefore] = useState(false);
  const { today } = saToday();
  const overdue = !!item.current_completion && item.current_completion < today && item.on_track !== "Done";
  const set = (patch: Partial<Item>) => updateItem(item.id, patch);

  return (
    <div
      className="row flex"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("occ/item")) { e.preventDefault(); e.stopPropagation(); setDropBefore(true); } }}
      onDragLeave={() => setDropBefore(false)}
      onDrop={(e) => {
        e.stopPropagation(); setDropBefore(false);
        const id = e.dataTransfer.getData("occ/item");
        if (id && id !== item.id) moveItem(id, item.group_id, item.id);
      }}
      style={dropBefore ? { boxShadow: "inset 0 2px 0 #0073ea" } : undefined}
    >
      <div className="left-0 z-10 sm:sticky flex">
        <div className="w-[6px] shrink-0" style={{ background: color }} />
        <div className="cell group/name gap-1 pl-1 pr-1" style={{ width: NAME_W }}>
          <span
            draggable
            onDragStart={(e) => { e.dataTransfer.setData("occ/item", item.id); e.dataTransfer.effectAllowed = "move"; }}
            title="Drag to move"
            className="cell-hover flex h-6 w-4 cursor-grab items-center justify-center text-ink-soft opacity-0"
          >⋮⋮</span>
          <button onClick={() => onExpand(!expanded)} className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-soft hover:bg-[#dcdfec]" aria-label={expanded ? "Hide steps" : "Show steps"}>
            <svg width="12" height="12" viewBox="0 0 20 20" className={`transition-transform ${expanded ? "" : "-rotate-90"}`} fill="currentColor"><path d="M5 7l5 6 5-6z" /></svg>
          </button>
          {editing ? (
            <input
              autoFocus value={name} onChange={(e) => setName(e.target.value)}
              onBlur={() => { setEditing(false); if (name.trim() && name !== item.name) set({ name: name.trim() }); else setName(item.name); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setName(item.name); setEditing(false); } }}
              className="h-7 flex-1 rounded border border-primary px-1.5 text-[14px] outline-none"
            />
          ) : (
            <button onClick={() => setEditing(true)} className="min-w-0 flex-1 truncate text-left" title={item.name}>{item.name}</button>
          )}
          {steps.length > 0 && (
            <button onClick={() => onExpand(!expanded)} title={`${done} of ${steps.length} steps done`} className="shrink-0 rounded-full bg-[#e6e9ef] px-1.5 text-[11px] text-ink-soft">
              {done}/{steps.length}
            </button>
          )}
          <button onClick={() => setOpenItemId(item.id)} title="Open updates" className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-soft hover:bg-[#dcdfec] hover:text-primary">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 4h12v9H8l-4 3z" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>
      <PeopleCell width={90} value={item.owners} onChange={(v) => set({ owners: v })} />
      <StatusCell width={150} value={item.current_step} labels={CURRENT_STEP} onChange={(v) => set({ current_step: v })} />
      <StatusCell width={120} value={item.on_track} labels={ON_TRACK} onChange={(v) => set({ on_track: v })} />
      <TextCell width={70} number value={item.qty} onChange={(v) => set({ qty: v === null ? null : Number(v) })} />
      <DropdownCell
        width={140} value={item.size_range ? [item.size_range] : []} options={SIZE_RANGES}
        onChange={(v) => {
          const r = v[0] ?? null;
          const patch: Partial<Item> = { size_range: r };
          if (r && (!item.size_curve || Object.values(SIZE_CURVE_BLANK).includes(item.size_curve))) patch.size_curve = SIZE_CURVE_BLANK[r];
          set(patch);
        }}
      />
      <TextCell width={250} align="left" value={item.size_curve} onChange={(v) => set({ size_curve: v })} placeholder="e.g. 28 – 2 | 30 – 4" />
      <DateCell width={130} value={item.date_to_complete} onChange={(v) => set({ date_to_complete: v })} />
      <DateCell width={130} value={item.current_completion} overdue={overdue} onChange={(v) => set({ current_completion: v })} />
      <DropdownCell width={180} multi value={item.blocked_by} options={BLOCKED_BY} onChange={(v) => set({ blocked_by: v })} />
      <FileCell width={110} itemId={item.id} path={item.spec_path} name={item.spec_name} onChange={(v) => set(v)} />
      <RowMenu item={item} />
    </div>
  );
}

function RowMenu({ item }: { item: Item }) {
  const { snap, duplicateItem, deleteItem, moveItem, setOpenItemId } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="cell justify-center border-r-0" style={{ width: 40 }}>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="flex h-7 w-7 items-center justify-center rounded text-ink-soft hover:bg-[#dcdfec]" aria-label="Style menu">⋯</button>
      {open && (
        <Popover anchor={ref.current} onClose={() => { setOpen(false); setConfirm(false); }} width={220} align="right">
          <MenuBtn onClick={() => { setOpenItemId(item.id); setOpen(false); }}>Open updates</MenuBtn>
          <MenuBtn onClick={() => { duplicateItem(item.id); setOpen(false); }}>Duplicate</MenuBtn>
          <p className="px-2 pb-1 pt-2 text-[12px] text-ink-soft">Move to</p>
          {[...snap.groups].sort((a, b) => a.position - b.position).filter((g) => g.id !== item.group_id).map((g) => (
            <MenuBtn key={g.id} onClick={() => { moveItem(item.id, g.id, null); setOpen(false); }}>
              <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: g.color }} />{g.title}
            </MenuBtn>
          ))}
          <div className="my-1 border-t border-line" />
          {confirm ? (
            <MenuBtn danger onClick={() => { deleteItem(item.id); setOpen(false); }}>Click again to delete for good</MenuBtn>
          ) : (
            <MenuBtn danger onClick={() => setConfirm(true)}>Delete style</MenuBtn>
          )}
        </Popover>
      )}
    </div>
  );
}

export function MenuBtn({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center rounded px-2 py-1.5 text-left text-[14px] hover:bg-canvas ${danger ? "text-[#d83a52]" : ""}`}>
      {children}
    </button>
  );
}

function AddRow({ color, onAdd, label }: { color: string; onAdd: (name: string) => void; label: string }) {
  const [v, setV] = useState("");
  return (
    <div className="flex">
      <div className="left-0 z-10 sm:sticky flex bg-white">
        <div className="w-[6px] shrink-0 rounded-bl opacity-50" style={{ background: color }} />
        <div className="cell pl-10" style={{ width: NAME_W }}>
          <input
            value={v} onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && v.trim()) { onAdd(v.trim()); setV(""); } }}
            onBlur={() => { if (v.trim()) { onAdd(v.trim()); setV(""); } }}
            placeholder={label}
            className="h-7 w-full rounded px-1.5 text-[14px] outline-none placeholder:text-ink-soft focus:border focus:border-primary"
          />
        </div>
      </div>
      <div className="cell flex-1 border-r-0" />
    </div>
  );
}

function Battery({ items, field, labels, width }: { items: Item[]; field: "current_step" | "on_track"; labels: LabelDef[]; width: number }) {
  const counts = new Map<string, number>();
  for (const it of items) {
    const v = (it[field] as string | null) ?? "";
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const total = items.length || 1;
  return (
    <div className="flex h-9 items-center border-b border-r border-line px-2" style={{ width }}>
      <div className="flex h-5 w-full overflow-hidden rounded-sm">
        {[...counts.entries()].map(([k, n]) => (
          <div key={k || "blank"} title={`${k || "Blank"}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: k ? labelColor(labels, k) : "#c4c4c4" }} />
        ))}
      </div>
    </div>
  );
}

function SummaryRow({ items }: { items: Item[] }) {
  const qty = useMemo(() => items.reduce((a, i) => a + (i.qty ?? 0), 0), [items]);
  if (!items.length) return null;
  return (
    <div className="flex">
      <div className="left-0 z-10 sm:sticky bg-white" style={{ width: NAME_W + 6 }} />
      <div className="border-b border-r border-line" style={{ width: 90 }} />
      <Battery items={items} field="current_step" labels={CURRENT_STEP} width={150} />
      <Battery items={items} field="on_track" labels={ON_TRACK} width={120} />
      <div className="flex h-9 flex-col items-center justify-center border-b border-r border-line text-[12px] leading-tight" style={{ width: 70 }}>
        <span className="font-semibold">{qty}</span><span className="text-[11px] text-ink-soft">units</span>
      </div>
    </div>
  );
}
