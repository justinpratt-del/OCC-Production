"use client";

import { useState } from "react";
import { saToday } from "@/lib/automations";
import { LOCATIONS, STEP_STATUS } from "@/lib/config";
import type { Item, Step } from "@/lib/types";
import { useBoard } from "./BoardProvider";
import { DateCell, DropdownCell, PeopleCell, StatusCell, TextCell } from "./cells";

const INDENT = 46;
const STEP_COLS = [
  { title: "Owner", w: 110 },
  { title: "Status", w: 140 },
  { title: "Location", w: 160 },
  { title: "Due", w: 110 },
  { title: "Sent out", w: 110 },
  { title: "Due back", w: 110 },
  { title: "Notes", w: 260 },
];
const STEP_NAME_W = 300;

export function StepsTable({ item, color }: { item: Item; color: string }) {
  const { snap, addStep } = useBoard();
  const steps = snap.steps.filter((s) => s.item_id === item.id).sort((a, b) => a.position - b.position);
  const [v, setV] = useState("");
  return (
    <div className="flex">
      <div className="left-0 z-10 sm:sticky flex bg-white">
        <div className="w-[6px] shrink-0" style={{ background: color }} />
        <div style={{ width: INDENT }} className="border-b border-line" />
      </div>
      <div className="border-l-2 py-0" style={{ borderColor: color + "66" }}>
        <div className="flex">
          <div className="hcell justify-start bg-canvas pl-3" style={{ width: STEP_NAME_W }}>Step</div>
          {STEP_COLS.map((c) => <div key={c.title} className="hcell bg-canvas" style={{ width: c.w }}>{c.title}</div>)}
          <div className="hcell bg-canvas" style={{ width: 36 }} />
        </div>
        {steps.map((s) => <StepRow key={s.id} step={s} />)}
        <div className="flex">
          <div className="cell pl-3" style={{ width: STEP_NAME_W }}>
            <input
              value={v} onChange={(e) => setV(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && v.trim()) { addStep(item.id, v.trim()); setV(""); } }}
              placeholder="+ Add step"
              className="h-7 w-full rounded px-1.5 text-[14px] outline-none placeholder:text-ink-soft focus:border focus:border-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function StepRow({ step }: { step: Step }) {
  const { updateStep, deleteStep } = useBoard();
  const [name, setName] = useState(step.name);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const set = (p: Partial<Step>) => updateStep(step.id, p);
  const { today } = saToday();
  const lateBack = !!step.due_back && step.due_back < today && step.status !== "Done";
  const lateDue = !!step.due && step.due < today && step.status !== "Done";
  return (
    <div className="row flex">
      <div className="cell pl-3 pr-1" style={{ width: STEP_NAME_W }}>
        {editing ? (
          <input
            autoFocus value={name} onChange={(e) => setName(e.target.value)}
            onBlur={() => { setEditing(false); if (name.trim() && name !== step.name) set({ name: name.trim() }); else setName(step.name); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className="h-7 w-full rounded border border-primary px-1.5 text-[14px] outline-none"
          />
        ) : (
          <button onClick={() => setEditing(true)} className={`flex-1 truncate text-left ${step.status === "Done" ? "text-ink-soft line-through decoration-ink-soft/40" : ""}`}>{step.name}</button>
        )}
      </div>
      <PeopleCell width={110} value={step.owners} onChange={(v) => set({ owners: v })} />
      <StatusCell width={140} value={step.status} labels={STEP_STATUS} onChange={(v) => set({ status: v })} />
      <DropdownCell width={160} value={step.location ? [step.location] : []} options={LOCATIONS} onChange={(v) => set({ location: v[0] ?? null })} />
      <DateCell width={110} value={step.due} overdue={lateDue} onChange={(v) => set({ due: v })} />
      <DateCell width={110} value={step.sent_out} onChange={(v) => set({ sent_out: v })} />
      <DateCell width={110} value={step.due_back} overdue={lateBack} onChange={(v) => set({ due_back: v })} />
      <TextCell width={260} align="left" value={step.notes} onChange={(v) => set({ notes: v })} placeholder="Add a note" />
      <div className="cell justify-center" style={{ width: 36 }}>
        <button
          onClick={() => (confirm ? deleteStep(step.id) : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          title={confirm ? "Click again to delete" : "Delete step"}
          className={`cell-hover flex h-6 w-6 items-center justify-center rounded opacity-0 hover:bg-[#fdecea] ${confirm ? "text-[#d83a52] opacity-100" : "text-ink-soft"}`}
        >
          {confirm ? "!" : "×"}
        </button>
      </div>
    </div>
  );
}
