"use client";

import { useMemo, useRef, useState } from "react";
import { STARTER_TRIMS, TRIM_CATEGORIES, TRIM_UNITS, lastCounted, level, onHand, type StockLevel } from "@/lib/stock";
import type { Trim, TrimMove } from "@/lib/types";
import { fmtDate, timeAgo } from "@/lib/util";
import { useBoard } from "./BoardProvider";
import { DropdownCell, TextCell } from "./cells";
import { Popover } from "./Popover";

type Tab = "trims" | "warehouse" | "store";

export function StockPage() {
  const [tab, setTab] = useState<Tab>("trims");
  return (
    <div className="pb-24">
      <nav className="mb-5 flex gap-1 border-b border-line">
        {([
          ["trims", "Trims"],
          ["warehouse", "Warehouse (finished)"],
          ["store", "Store"],
        ] as [Tab, string][]).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 pb-2 text-[15px] ${tab === k ? "border-primary font-medium" : "border-transparent text-ink-soft hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "trims" && <TrimsTab />}
      {tab === "warehouse" && <SheetPlaceholder where="warehouse" />}
      {tab === "store" && <SheetPlaceholder where="store" />}
    </div>
  );
}

const LEVEL_STYLE: Record<StockLevel, { bg: string; label: string }> = {
  ok: { bg: "#00c875", label: "In stock" },
  low: { bg: "#fdab3d", label: "Low" },
  out: { bg: "#df2f4a", label: "Out" },
  none: { bg: "#c4c4c4", label: "Not counted" },
};

const COLS = [
  { t: "Category", w: 150 },
  { t: "Unit", w: 100 },
  { t: "On hand", w: 150 },
  { t: "Reorder at", w: 100 },
  { t: "Supplier", w: 170 },
  { t: "Lead time (days)", w: 110 },
  { t: "Last counted", w: 120 },
  { t: "Stock in / out", w: 230 },
];
const NAME_W = 260;
const TABLE_W = NAME_W + 6 + COLS.reduce((a, c) => a + c.w, 0) + 40;

function TrimsTab() {
  const { snap, addTrim, addTrims } = useBoard();
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [onlyLow, setOnlyLow] = useState(false);
  const [newName, setNewName] = useState("");
  const [openHistory, setOpenHistory] = useState<string | null>(null);

  const trims = snap.trims.filter((t) => !t.archived);
  const rows = useMemo(
    () =>
      trims
        .map((t) => ({ t, qty: onHand(t.id, snap.trimMoves) }))
        .map((r) => ({ ...r, lvl: level(r.t, r.qty) }))
        .filter((r) => !search.trim() || r.t.name.toLowerCase().includes(search.trim().toLowerCase()))
        .filter((r) => !cat || r.t.category === cat)
        .filter((r) => !onlyLow || r.lvl === "low" || r.lvl === "out")
        .sort((a, b) => (a.t.category ?? "zz").localeCompare(b.t.category ?? "zz") || a.t.name.localeCompare(b.t.name)),
    [trims, snap.trimMoves, search, cat, onlyLow]
  );
  const counts = useMemo(() => {
    const c = { ok: 0, low: 0, out: 0, none: 0 } as Record<StockLevel, number>;
    for (const t of trims) c[level(t, onHand(t.id, snap.trimMoves))]++;
    return c;
  }, [trims, snap.trimMoves]);

  if (!trims.length) {
    return (
      <div className="max-w-xl rounded-xl border border-line bg-canvas p-8">
        <h2 className="text-[20px] font-semibold">No trims yet</h2>
        <p className="mt-2 text-[14px] text-ink-soft">
          Add the labels, buttons, rivets, zips, thread and packaging you keep in stock. Start with a ready-made list of OCC&apos;s usual trims (quantities left blank for your first count), or add your own.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button onClick={() => addTrims(STARTER_TRIMS)} className="btn-primary">Add the starter list ({STARTER_TRIMS.length} trims)</button>
          <AddTrimInline value={newName} setValue={setNewName} onAdd={(n) => addTrim({ name: n })} />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(["out", "low", "ok", "none"] as StockLevel[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[13px]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: LEVEL_STYLE[k].bg }} />
            {counts[k]} {LEVEL_STYLE[k].label.toLowerCase()}
          </span>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex h-8 items-center gap-1.5 rounded border border-line px-2 focus-within:border-primary">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="#676879" strokeWidth="1.8"><circle cx="9" cy="9" r="6" /><path d="M14 14l4 4" /></svg>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search trims" className="w-40 text-[14px] outline-none" />
        </div>
        <select value={cat ?? ""} onChange={(e) => setCat(e.target.value || null)} className="h-8 rounded border border-line bg-white px-2 text-[14px]">
          <option value="">All categories</option>
          {TRIM_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded border border-line px-2 text-[14px]">
          <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Low &amp; out only
        </label>
      </div>

      <div className="scroll-thin overflow-x-auto">
        <div style={{ width: TABLE_W }}>
          <div className="flex">
            <div className="w-[6px] shrink-0 rounded-tl bg-[#784bd1]" />
            <div className="hcell justify-start border-t pl-3" style={{ width: NAME_W }}>Trim</div>
            {COLS.map((c) => <div key={c.t} className="hcell border-t" style={{ width: c.w }}>{c.t}</div>)}
            <div className="hcell border-t border-r-0" style={{ width: 40 }} />
          </div>
          {rows.map(({ t, qty, lvl }) => (
            <div key={t.id}>
              <TrimRow trim={t} qty={qty} lvl={lvl} historyOpen={openHistory === t.id} toggleHistory={() => setOpenHistory(openHistory === t.id ? null : t.id)} />
              {openHistory === t.id && <History trim={t} />}
            </div>
          ))}
          <div className="flex">
            <div className="w-[6px] shrink-0 rounded-bl bg-[#784bd1] opacity-50" />
            <div className="cell pl-2" style={{ width: NAME_W }}>
              <AddTrimInline value={newName} setValue={setNewName} onAdd={(n) => addTrim({ name: n, category: cat })} bare />
            </div>
            <div className="cell flex-1 border-r-0" />
          </div>
        </div>
      </div>
      {rows.length === 0 && <p className="py-6 text-[14px] text-ink-soft">No trims match those filters.</p>}
    </>
  );
}

function AddTrimInline({ value, setValue, onAdd, bare }: { value: string; setValue: (v: string) => void; onAdd: (n: string) => void; bare?: boolean }) {
  const commit = () => { if (value.trim()) { onAdd(value.trim()); setValue(""); } };
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      onBlur={commit}
      placeholder="+ Add trim"
      className={bare ? "h-7 w-full rounded px-1.5 text-[14px] outline-none placeholder:text-ink-soft focus:border focus:border-primary" : "h-8 w-56 rounded border border-line px-2 text-[14px] outline-none focus:border-primary"}
    />
  );
}

function TrimRow({ trim, qty, lvl, historyOpen, toggleHistory }: { trim: Trim; qty: number | null; lvl: StockLevel; historyOpen: boolean; toggleHistory: () => void }) {
  const { snap, updateTrim, archiveTrim } = useBoard();
  const set = (p: Partial<Trim>) => updateTrim(trim.id, p);
  const counted = lastCounted(trim.id, snap.trimMoves);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="row flex">
      <div className="w-[6px] shrink-0 bg-[#784bd1]" />
      <div className="cell gap-1 pl-1 pr-1" style={{ width: NAME_W }}>
        <button onClick={toggleHistory} className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-soft hover:bg-[#dcdfec]" aria-label="Show history" title="History">
          <svg width="12" height="12" viewBox="0 0 20 20" className={`transition-transform ${historyOpen ? "" : "-rotate-90"}`} fill="currentColor"><path d="M5 7l5 6 5-6z" /></svg>
        </button>
        <div className="min-w-0 flex-1 [&_.cell]:h-[34px] [&_.cell]:border-0 [&_.cell]:bg-transparent">
          <TextCell width={NAME_W - 40} align="left" value={trim.name} onChange={(v) => v && set({ name: v })} />
        </div>
      </div>
      <DropdownCell width={150} value={trim.category ? [trim.category] : []} options={TRIM_CATEGORIES} onChange={(v) => set({ category: v[0] ?? null })} />
      <DropdownCell width={100} value={[trim.unit]} options={TRIM_UNITS} onChange={(v) => set({ unit: v[0] ?? "each" })} />
      <div className="cell status p-0" style={{ width: 150 }}>
        <div className="flex h-full w-full items-center justify-center gap-1.5 text-[13px] font-medium text-white" style={{ background: LEVEL_STYLE[lvl].bg }} title={LEVEL_STYLE[lvl].label}>
          {qty === null ? "Not counted" : <>{fmtQty(qty)} <span className="font-normal opacity-90">{trim.unit}</span>{lvl !== "ok" && <span className="font-normal">· {LEVEL_STYLE[lvl].label}</span>}</>}
        </div>
      </div>
      <TextCell width={100} number value={trim.reorder_point} onChange={(v) => set({ reorder_point: v === null ? null : Number(v) })} />
      <TextCell width={170} align="left" value={trim.supplier} onChange={(v) => set({ supplier: v })} />
      <TextCell width={110} number value={trim.lead_time_days} onChange={(v) => set({ lead_time_days: v === null ? null : Number(v) })} />
      <div className="cell justify-center text-[14px]" style={{ width: 120 }}>{counted ? fmtDate(counted.slice(0, 10)) : <span className="text-ink-soft">—</span>}</div>
      <div className="cell justify-center gap-1 px-1" style={{ width: 230 }}>
        <MoveButton trim={trim} kind="in" label="+ In" />
        <MoveButton trim={trim} kind="out" label="− Out" />
        <MoveButton trim={trim} kind="count" label="Count" />
      </div>
      <div className="cell justify-center border-r-0" style={{ width: 40 }}>
        <button
          onClick={() => (confirm ? archiveTrim(trim.id) : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          title={confirm ? "Click again to remove" : "Remove trim"}
          className={`cell-hover flex h-6 w-6 items-center justify-center rounded opacity-0 hover:bg-[#fdecea] ${confirm ? "text-[#d83a52] opacity-100" : "text-ink-soft"}`}
        >
          {confirm ? "!" : "×"}
        </button>
      </div>
    </div>
  );
}

const fmtQty = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-ZA") : n.toLocaleString("en-ZA", { maximumFractionDigits: 2 }));

const KIND_TEXT: Record<TrimMove["kind"], { title: string; qtyLabel: string; reasonPh: string; btn: string }> = {
  in: { title: "Stock received", qtyLabel: "How many came in?", reasonPh: "e.g. Delivery from supplier, invoice #", btn: "Add to stock" },
  out: { title: "Stock used", qtyLabel: "How many were used / taken out?", reasonPh: "e.g. Damaged, sample", btn: "Take out of stock" },
  count: { title: "Stock count", qtyLabel: "How many are on the shelf right now?", reasonPh: "e.g. Monthly count", btn: "Save count" },
};

function MoveButton({ trim, kind, label }: { trim: Trim; kind: TrimMove["kind"]; label: string }) {
  const { snap, addTrimMove } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [itemId, setItemId] = useState("");
  const txt = KIND_TEXT[kind];
  const skip = snap.groups.filter((g) => g.key === "templates" || g.key === "done").map((g) => g.id);
  const styles = snap.items.filter((i) => !skip.includes(i.group_id)).sort((a, b) => a.name.localeCompare(b.name));
  const n = Number(qty);
  const valid = qty !== "" && !Number.isNaN(n) && (kind === "count" ? n >= 0 : n > 0);
  const save = () => {
    if (!valid) return;
    const style = styles.find((s) => s.id === itemId);
    const why = [style && `For ${style.name}`, reason.trim()].filter(Boolean).join(" · ") || null;
    addTrimMove(trim.id, kind, n, why, itemId || null);
    setOpen(false); setQty(""); setReason(""); setItemId("");
  };
  const tone = kind === "in" ? "text-[#037f4c] hover:bg-[#e5f6ee]" : kind === "out" ? "text-[#d83a52] hover:bg-[#fdecea]" : "text-primary hover:bg-primary-soft/50";
  return (
    <>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className={`h-7 rounded border border-line px-2 text-[13px] font-medium ${tone}`}>{label}</button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={290}>
          <div className="p-1">
            <p className="font-semibold">{txt.title}: {trim.name}</p>
            <label className="mb-1 mt-3 block text-[13px] text-ink-soft">{txt.qtyLabel} ({trim.unit})</label>
            <input autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ""))} onKeyDown={(e) => e.key === "Enter" && save()} className="h-9 w-full rounded border border-line px-2 text-[15px] outline-none focus:border-primary" />
            {kind === "out" && (
              <>
                <label className="mb-1 mt-3 block text-[13px] text-ink-soft">Used for which style? (optional)</label>
                <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="h-9 w-full rounded border border-line bg-white px-2 text-[14px]">
                  <option value="">Not for a style</option>
                  {styles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </>
            )}
            <label className="mb-1 mt-3 block text-[13px] text-ink-soft">Note (optional)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder={txt.reasonPh} className="h-9 w-full rounded border border-line px-2 text-[14px] outline-none focus:border-primary" />
            <div className="mt-3 flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="btn-ghost">Cancel</button>
              <button onClick={save} disabled={!valid} className="btn-primary disabled:opacity-40">{txt.btn}</button>
            </div>
          </div>
        </Popover>
      )}
    </>
  );
}

function History({ trim }: { trim: Trim }) {
  const { snap, memberById } = useBoard();
  const moves = snap.trimMoves.filter((m) => m.trim_id === trim.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
  return (
    <div className="flex">
      <div className="w-[6px] shrink-0 bg-[#784bd1]" />
      <div className="flex-1 border-b border-line bg-canvas px-10 py-3">
        {moves.length === 0 ? (
          <p className="text-[13px] text-ink-soft">No stock movements yet. Do a first <b>Count</b> to set the starting level.</p>
        ) : (
          <table className="text-[13px]">
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td className="py-1 pr-4 text-ink-soft" title={new Date(m.created_at).toLocaleString()}>{timeAgo(m.created_at)}</td>
                  <td className={`py-1 pr-4 font-medium ${m.kind === "in" ? "text-[#037f4c]" : m.kind === "out" ? "text-[#d83a52]" : "text-primary"}`}>
                    {m.kind === "in" ? `+${fmtQty(m.qty)}` : m.kind === "out" ? `−${fmtQty(m.qty)}` : `Counted ${fmtQty(m.qty)}`}
                  </td>
                  <td className="py-1 pr-4">{m.reason ?? ""}</td>
                  <td className="py-1 text-ink-soft">{m.by_id ? memberById(m.by_id)?.name : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function SheetPlaceholder({ where }: { where: "warehouse" | "store" }) {
  const sizes = ["XS", "S", "M", "L", "XL", "28", "30", "32", "34", "36", "38"];
  return (
    <div className="max-w-3xl">
      <div className="rounded-xl border border-dashed border-line bg-canvas p-6">
        <h2 className="text-[18px] font-semibold">{where === "warehouse" ? "Finished stock in the warehouse" : "Stock in the store"}</h2>
        <p className="mt-2 text-[14px] text-ink-soft">
          This will show the {where === "warehouse" ? "warehouse" : "store"} stock spreadsheet live, read-only, so the team sees it next to production. It&apos;s waiting for access to the spreadsheet. Once that&apos;s shared, this tab fills in automatically.
        </p>
      </div>
      <div className="mt-6 overflow-x-auto opacity-50">
        <div className="flex">
          {["Style", "Colour", ...sizes, "Total"].map((h, i) => (
            <div key={h} className="hcell border-t" style={{ width: i === 0 ? 200 : i === 1 ? 110 : 52 }}>{h}</div>
          ))}
        </div>
        {[0, 1, 2].map((r) => (
          <div key={r} className="flex">
            {["Style", "Colour", ...sizes, "Total"].map((h, i) => (
              <div key={h} className="cell justify-center" style={{ width: i === 0 ? 200 : i === 1 ? 110 : 52 }}>
                <span className="h-2 w-3/4 rounded bg-[#e6e9ef]" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
