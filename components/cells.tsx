"use client";

import { useRef, useState } from "react";
import type { LabelDef } from "@/lib/config";
import { labelColor } from "@/lib/config";
import type { Member } from "@/lib/types";
import { fmtDate } from "@/lib/util";
import { Avatar, EmptyPerson } from "./Avatar";
import { useBoard } from "./BoardProvider";
import { Popover } from "./Popover";

type W = { width: number };

/** Full-colour status cell, like monday. */
export function StatusCell({ value, labels, onChange, width }: W & { value: string | null; labels: LabelDef[]; onChange: (v: string | null) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const bg = value ? labelColor(labels, value) : "#c4c4c4";
  return (
    <div className="cell status p-0" style={{ width }}>
      <button
        ref={ref}
        onClick={() => setOpen((o) => !o)}
        style={{ background: bg }}
        className="relative h-full w-full truncate px-2 text-[13px] font-medium text-white transition-[filter] hover:brightness-95"
      >
        {value ?? ""}
        <span className="absolute right-0 top-0 h-0 w-0 border-l-[8px] border-t-[8px] border-l-transparent border-t-white/40" />
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={200}>
          <div className="flex flex-col gap-1">
            {labels.map((l) => (
              <button
                key={l.label}
                onClick={() => { onChange(l.label); setOpen(false); }}
                style={{ background: l.color }}
                className="h-8 rounded text-[13px] font-medium text-white hover:brightness-95"
              >
                {l.label}
              </button>
            ))}
            <button onClick={() => { onChange(null); setOpen(false); }} className="h-8 rounded border border-dashed border-line text-[13px] text-ink-soft hover:bg-canvas">
              Clear
            </button>
          </div>
        </Popover>
      )}
    </div>
  );
}

export function PeopleCell({ value, onChange, width }: W & { value: string[]; onChange: (v: string[]) => void }) {
  const { snap, memberById } = useBoard();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const people = value.map(memberById).filter(Boolean) as Member[];
  return (
    <div className="cell justify-center" style={{ width }}>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="flex h-full w-full items-center justify-center">
        {people.length === 0 ? (
          <EmptyPerson />
        ) : (
          <span className="flex -space-x-2">
            {people.slice(0, 3).map((m) => <Avatar key={m.id} m={m} ring />)}
            {people.length > 3 && (
              <span className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#e6e9ef] text-[11px] ring-2 ring-white">+{people.length - 3}</span>
            )}
          </span>
        )}
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={230}>
          <p className="px-2 pb-1 pt-1 text-[12px] text-ink-soft">Assign people</p>
          {snap.members.map((m) => {
            const on = value.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])}
                className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[14px] hover:bg-canvas ${on ? "bg-primary-soft/50" : ""}`}
              >
                <Avatar m={m} size={24} />
                <span className="flex-1">{m.name}</span>
                {on && <span className="text-primary">✓</span>}
              </button>
            );
          })}
        </Popover>
      )}
    </div>
  );
}

export function DateCell({ value, onChange, width, overdue }: W & { value: string | null; onChange: (v: string | null) => void; overdue?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="cell group relative justify-center" style={{ width }}>
      <button
        onClick={() => ref.current?.showPicker?.()}
        className={`flex h-full w-full items-center justify-center gap-1 text-[14px] ${overdue ? "text-[#d83a52]" : ""}`}
      >
        {overdue && <span title="Overdue" className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#d83a52] text-[10px] font-bold text-white">!</span>}
        {value ? fmtDate(value) : <span className="cell-hover text-ink-soft opacity-0">📅</span>}
      </button>
      <input
        ref={ref}
        type="date"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="pointer-events-none absolute inset-0 opacity-0"
        tabIndex={-1}
        aria-label="Pick date"
      />
      {value && (
        <button onClick={() => onChange(null)} title="Clear" className="cell-hover absolute right-1 text-[12px] text-ink-soft opacity-0 hover:text-ink">×</button>
      )}
    </div>
  );
}

export function TextCell({
  value, onChange, width, number, placeholder, align = "center",
}: W & { value: string | number | null; onChange: (v: string | null) => void; number?: boolean; placeholder?: string; align?: "center" | "left" }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const start = () => { setDraft(value === null ? "" : String(value)); setEditing(true); };
  const commit = () => {
    setEditing(false);
    const v = draft.trim();
    if (v !== (value === null ? "" : String(value))) onChange(v === "" ? null : v);
  };
  return (
    <div className={`cell px-2 ${align === "center" ? "justify-center" : ""}`} style={{ width }}>
      {editing ? (
        <input
          autoFocus
          inputMode={number ? "numeric" : undefined}
          value={draft}
          onChange={(e) => setDraft(number ? e.target.value.replace(/[^\d.]/g, "") : e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
          className="h-7 w-full rounded border border-primary px-1.5 text-[14px] outline-none"
        />
      ) : (
        <button onClick={start} className={`h-full w-full truncate ${align === "center" ? "text-center" : "text-left"} ${value === null || value === "" ? "text-ink-soft/60" : ""}`}>
          {value === null || value === "" ? <span className="cell-hover opacity-0">{placeholder ?? "+"}</span> : String(value)}
        </button>
      )}
    </div>
  );
}

const CHIP = "inline-flex h-6 items-center rounded-full border border-line bg-[#f0f3ff] px-2 text-[12px] text-ink whitespace-nowrap";

export function DropdownCell({
  value, options, onChange, width, multi,
}: W & { value: string[]; options: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="cell justify-center px-1" style={{ width }}>
      <button ref={ref} onClick={() => setOpen((o) => !o)} className="flex h-full w-full items-center justify-center gap-1 overflow-hidden">
        {value.length ? value.map((v) => <span key={v} className={CHIP}>{v}</span>) : <span className="cell-hover text-ink-soft opacity-0">+</span>}
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} width={220}>
          {options.map((o) => {
            const on = value.includes(o);
            return (
              <button
                key={o}
                onClick={() => {
                  if (multi) onChange(on ? value.filter((x) => x !== o) : [...value, o]);
                  else { onChange(on ? [] : [o]); setOpen(false); }
                }}
                className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[14px] hover:bg-canvas ${on ? "bg-primary-soft/50" : ""}`}
              >
                <span>{o}</span>
                {on && <span className="text-primary">✓</span>}
              </button>
            );
          })}
        </Popover>
      )}
    </div>
  );
}

export function FileCell({ itemId, path, name, width, onChange }: W & { itemId: string; path: string | null; name: string | null; onChange: (v: { spec_path: string | null; spec_name: string | null }) => void }) {
  const { store } = useBoard();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function upload(f: File) {
    if (f.type !== "application/pdf") { setErr("PDF only"); return; }
    if (f.size > 50 * 1024 * 1024) { setErr("Max 50 MB"); return; }
    setBusy(true); setErr(null);
    try {
      const r = await store.uploadSpec(itemId, f);
      onChange({ spec_path: r.path, spec_name: r.name });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }
  async function openPdf() {
    if (!path) return;
    const w = window.open("", "_blank");
    try {
      const url = await store.specUrl(path);
      if (w) w.location.href = url;
    } catch {
      w?.close();
      setErr("Couldn't open file");
    }
  }
  return (
    <div
      className="cell relative justify-center px-1"
      style={{ width }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
    >
      {busy ? (
        <span className="text-[12px] text-ink-soft">Uploading…</span>
      ) : path ? (
        <span className="flex items-center gap-1">
          <button onClick={openPdf} title={name ?? "Spec sheet"} className="inline-flex h-6 items-center gap-1 rounded bg-[#fdecea] px-1.5 text-[12px] font-semibold text-[#d83a52] hover:brightness-95">
            PDF
          </button>
          <button onClick={() => input.current?.click()} title="Replace" className="cell-hover text-[12px] text-ink-soft opacity-0 hover:text-ink">↻</button>
          <button onClick={() => onChange({ spec_path: null, spec_name: null })} title="Remove" className="cell-hover text-[12px] text-ink-soft opacity-0 hover:text-ink">×</button>
        </span>
      ) : (
        <button onClick={() => input.current?.click()} className="cell-hover flex h-full w-full items-center justify-center text-[13px] text-ink-soft opacity-0" title="Upload PDF">
          ⇪ Upload
        </button>
      )}
      {err && <span className="absolute bottom-0 left-0 right-0 bg-[#fdecea] text-center text-[11px] text-[#d83a52]">{err}</span>}
      <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
    </div>
  );
}
