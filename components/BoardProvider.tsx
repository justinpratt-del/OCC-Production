"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dailyRules, itemRules, saToday } from "@/lib/automations";
import type { Store } from "@/lib/store/types";
import type { Activity, Item, Member, Notification, Snapshot, Step, Trim, TrimMove, Update } from "@/lib/types";
import { fmtDate, nowIso, uuid } from "@/lib/util";

const FIELD_NAMES: Partial<Record<keyof Item | keyof Step, string>> = {
  name: "Name",
  owners: "Owner",
  current_step: "Current step",
  on_track: "On track?",
  qty: "Qty",
  size_range: "Size range",
  size_curve: "Size curve",
  date_to_complete: "Date to be completed",
  current_completion: "Current completion date",
  blocked_by: "Blocked by",
  spec_name: "Spec sheet",
  status: "Status",
  location: "Location",
  due: "Due",
  sent_out: "Sent out",
  due_back: "Due back",
  notes: "Notes",
};

type Ctx = {
  store: Store;
  snap: Snapshot;
  me: Member | null;
  memberById: (id: string) => Member | undefined;
  notifications: Notification[];
  refreshNotifications: () => void;
  markAllRead: () => void;
  updateItem: (id: string, patch: Partial<Item>) => void;
  addItem: (groupId: string, name: string, templateId?: string) => string;
  duplicateItem: (id: string) => void;
  deleteItem: (id: string) => void;
  moveItem: (id: string, groupId: string, beforeId?: string | null) => void;
  updateStep: (id: string, patch: Partial<Step>) => void;
  addStep: (itemId: string, name: string) => void;
  deleteStep: (id: string) => void;
  runDailyCheck: () => Promise<number>;
  openItemId: string | null;
  setOpenItemId: (id: string | null) => void;
  activityVersion: number;
  error: string | null;
  /** Labels of the actions that can be undone, oldest first (max 5). */
  undoLabels: string[];
  addTrim: (fields: Partial<Trim> & { name: string }) => void;
  addTrims: (list: (Partial<Trim> & { name: string })[]) => void;
  updateTrim: (id: string, patch: Partial<Trim>) => void;
  archiveTrim: (id: string) => void;
  addTrimMove: (trimId: string, kind: TrimMove["kind"], qty: number, reason: string | null, itemId?: string | null) => void;
  undo: () => void;
  toast: string | null;
};

const UNDO_LIMIT = 5;
type UndoEntry = { label: string; run: () => Promise<void> };

const BoardCtx = createContext<Ctx | null>(null);
export const useBoard = () => {
  const c = useContext(BoardCtx);
  if (!c) throw new Error("useBoard outside provider");
  return c;
};

export function BoardProvider({ store, initial, children }: { store: Store; initial: Snapshot; children: React.ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(initial);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const me = store.me();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [activityVersion, setActivityVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const undoStack = useRef<UndoEntry[]>([]);
  const [undoLabels, setUndoLabels] = useState<string[]>([]);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setTimeout(() => setError(null), 6000);
  }, []);

  const memberById = useCallback((id: string) => snapRef.current.members.find((m) => m.id === id), []);

  const describe = useCallback(
    (field: string, v: unknown): string => {
      if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "blank";
      if (field === "owners") return (v as string[]).map((id) => memberById(id)?.name ?? "?").join(", ");
      if (Array.isArray(v)) return v.join(", ");
      if (["date_to_complete", "current_completion", "due", "sent_out", "due_back"].includes(field)) return fmtDate(v as string);
      return String(v);
    },
    [memberById]
  );

  const refreshNotifications = useCallback(() => {
    if (!me) return;
    store.listNotifications(me.id).then(setNotifications).catch(fail);
  }, [store, me, fail]);

  // Live updates from other people
  const reloadTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    refreshNotifications();
    const unsub = store.subscribe((table) => {
      if (table === "notifications") return refreshNotifications();
      if (table === "updates" || table === "activity") return setActivityVersion((v) => v + 1);
      clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => {
        store.load().then(setSnap).catch(fail);
        setActivityVersion((v) => v + 1);
      }, 400);
    });
    return unsub;
  }, [store, refreshNotifications, fail]);

  const log = useCallback(
    (itemId: string, texts: string[], actor: string | null) => {
      if (!texts.length) return;
      const rows: Activity[] = texts.map((text) => ({ id: uuid(), item_id: itemId, actor_id: actor, text, created_at: nowIso() }));
      store.addActivity(rows).then(() => setActivityVersion((v) => v + 1)).catch(fail);
    },
    [store, fail]
  );

  const nextPos = (groupId: string, s = snapRef.current) =>
    Math.max(0, ...s.items.filter((i) => i.group_id === groupId).map((i) => i.position)) + 1;

  // ---- Undo -------------------------------------------------------------
  // Each action records how to reverse itself. Undo writes the old values back directly,
  // so it doesn't re-trigger automations (e.g. undoing a status change won't move the style again).
  const pushUndo = useCallback((label: string, run: () => Promise<void>) => {
    undoStack.current = [...undoStack.current, { label, run }].slice(-UNDO_LIMIT);
    setUndoLabels(undoStack.current.map((e) => e.label));
  }, []);

  const showToast = useCallback((t: string) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const pick = <T extends object>(obj: T, keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, obj[k as keyof T]])) as Partial<T>;

  const restoreItemFields = useCallback(
    async (id: string, fields: Partial<Item>) => {
      setSnap((cur) => ({ ...cur, items: cur.items.map((i) => (i.id === id ? { ...i, ...fields } : i)) }));
      await store.patchItem(id, fields);
    },
    [store]
  );
  const restoreStepFields = useCallback(
    async (id: string, fields: Partial<Step>) => {
      setSnap((cur) => ({ ...cur, steps: cur.steps.map((s) => (s.id === id ? { ...s, ...fields } : s)) }));
      await store.patchStep(id, fields);
    },
    [store]
  );
  const removeItemNow = useCallback(
    async (id: string) => {
      setSnap((cur) => ({ ...cur, items: cur.items.filter((i) => i.id !== id), steps: cur.steps.filter((s) => s.item_id !== id) }));
      setOpenItemId((o) => (o === id ? null : o));
      await store.deleteItem(id);
    },
    [store]
  );

  const undo = useCallback(() => {
    const entry = undoStack.current.pop();
    setUndoLabels(undoStack.current.map((e) => e.label));
    if (!entry) return;
    entry.run().then(() => showToast(`Undone: ${entry.label}`)).catch(fail);
  }, [fail, showToast]);

  // Ctrl/Cmd + Z, when not typing in a box
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  const updateItem = useCallback(
    (id: string, patch: Partial<Item>) => {
      const s = snapRef.current;
      const prev = s.items.find((i) => i.id === id);
      if (!prev) return;
      let next: Item = { ...prev, ...patch, updated_at: nowIso() };
      const fx = itemRules(prev, next, s);
      const full: Partial<Item> = { ...patch };
      if (fx.moveTo) {
        full.group_id = fx.moveTo.id;
        full.position = nextPos(fx.moveTo.id, s);
        next = { ...next, ...full };
      }
      setSnap((cur) => ({ ...cur, items: cur.items.map((i) => (i.id === id ? next : i)) }));
      store.patchItem(id, full).catch(fail);

      // Give automation alerts ids up front, so undo can take them back.
      const alerts = fx.notifications.map((n) => ({ ...n, id: uuid() }));
      const changed = Object.keys(patch).filter((k) => JSON.stringify(prev[k as keyof Item]) !== JSON.stringify(patch[k as keyof Item]));
      if (changed.length || fx.moveTo) {
        const before = pick(prev, Object.keys(full));
        const what = changed.map((k) => FIELD_NAMES[k as keyof Item] ?? k).join(", ") || "change";
        const extras = [fx.moveTo && `move to ${fx.moveTo.title}`, alerts.length && "alert"].filter(Boolean).join(" + ");
        pushUndo(`${what} on ${prev.name}${extras ? ` (and its automation: ${extras})` : ""}`, async () => {
          await restoreItemFields(id, before);
          if (alerts.length) {
            await store.deleteNotifications(alerts.map((n) => n.id));
            refreshNotifications();
          }
          const reversed = [fx.moveTo && `moved it back to ${snapRef.current.groups.find((g) => g.id === prev.group_id)?.title}`, alerts.length && "withdrew the alert"].filter(Boolean);
          log(id, [`${me?.name ?? "Someone"} undid: ${what}`], me?.id ?? null);
          if (reversed.length) log(id, [`Automation reversed: ${reversed.join(", ")}`], null);
        });
      }

      const texts = Object.keys(patch)
        .filter((k) => FIELD_NAMES[k as keyof Item])
        .filter((k) => JSON.stringify(prev[k as keyof Item]) !== JSON.stringify(patch[k as keyof Item]))
        .map((k) => `${me?.name ?? "Someone"} changed ${FIELD_NAMES[k as keyof Item]}: ${describe(k, prev[k as keyof Item])} → ${describe(k, patch[k as keyof Item])}`);
      log(id, texts, me?.id ?? null);
      if (fx.log.length) log(id, fx.log, null);
      if (alerts.length) store.addNotifications(alerts).then(refreshNotifications).catch(fail);
    },
    [store, me, describe, log, fail, refreshNotifications, pushUndo, restoreItemFields]
  );

  const addItem = useCallback(
    (groupId: string, name: string, templateId?: string) => {
      const s = snapRef.current;
      const tpl = templateId ? s.items.find((i) => i.id === templateId) : undefined;
      const id = uuid();
      const item: Item = {
        id, group_id: groupId, name, position: nextPos(groupId, s), owners: tpl?.owners ?? [],
        current_step: null, on_track: "Not started", qty: null,
        size_range: tpl?.size_range ?? null, size_curve: tpl?.size_curve ?? null,
        date_to_complete: null, current_completion: null, blocked_by: [], spec_path: null, spec_name: null,
        created_at: nowIso(), updated_at: nowIso(),
      };
      const steps: Step[] = tpl
        ? s.steps.filter((st) => st.item_id === tpl.id).map((st) => ({
            ...st, id: uuid(), item_id: id, status: "Not started", due: null, sent_out: null, due_back: null, notes: null,
          }))
        : [];
      setSnap((cur) => ({ ...cur, items: [...cur.items, item], steps: [...cur.steps, ...steps] }));
      store.upsertItem(item).then(() => store.upsertSteps(steps)).then(() =>
        log(id, [`${me?.name ?? "Someone"} created this style${tpl ? ` from ${tpl.name}` : ""}`], me?.id ?? null)
      ).catch(fail);
      pushUndo(`create ${name}`, () => removeItemNow(id));
      return id;
    },
    [store, me, log, fail, pushUndo, removeItemNow]
  );

  const duplicateItem = useCallback(
    (id: string) => {
      const s = snapRef.current;
      const src = s.items.find((i) => i.id === id);
      if (!src) return;
      const newId = uuid();
      const item: Item = { ...src, id: newId, name: `${src.name} (copy)`, position: src.position + 0.01, spec_path: src.spec_path, created_at: nowIso(), updated_at: nowIso() };
      const steps = s.steps.filter((st) => st.item_id === id).map((st) => ({ ...st, id: uuid(), item_id: newId }));
      setSnap((cur) => ({ ...cur, items: [...cur.items, item], steps: [...cur.steps, ...steps] }));
      store.upsertItem(item).then(() => store.upsertSteps(steps)).catch(fail);
      pushUndo(`duplicate ${src.name}`, () => removeItemNow(newId));
    },
    [store, fail, pushUndo, removeItemNow]
  );

  const deleteItem = useCallback(
    (id: string) => {
      const s = snapRef.current;
      const item = s.items.find((i) => i.id === id);
      if (!item) return;
      const steps = s.steps.filter((st) => st.item_id === id);
      setSnap((cur) => ({ ...cur, items: cur.items.filter((i) => i.id !== id), steps: cur.steps.filter((st) => st.item_id !== id) }));
      setOpenItemId((o) => (o === id ? null : o));
      // Keep a copy of its updates and log so undo brings everything back.
      let saved: { updates: Update[]; activity: Activity[] } = { updates: [], activity: [] };
      Promise.all([store.listUpdates(id), store.listActivity(id)])
        .then(([updates, activity]) => { saved = { updates, activity }; })
        .catch(() => {})
        .then(() => store.deleteItem(id))
        .catch(fail);
      pushUndo(`delete ${item.name}`, async () => {
        setSnap((cur) => ({ ...cur, items: [...cur.items, item], steps: [...cur.steps, ...steps] }));
        await store.upsertItem(item);
        await store.upsertSteps(steps);
        for (const u of [...saved.updates].reverse()) await store.addUpdate(u);
        await store.addActivity(saved.activity);
        log(id, [`${me?.name ?? "Someone"} undid deleting this style`], me?.id ?? null);
      });
    },
    [store, fail, pushUndo, log, me]
  );

  const moveItem = useCallback(
    (id: string, groupId: string, beforeId?: string | null) => {
      const s = snapRef.current;
      const item = s.items.find((i) => i.id === id);
      if (!item) return;
      const inGroup = s.items.filter((i) => i.group_id === groupId && i.id !== id).sort((a, b) => a.position - b.position);
      let position: number;
      const idx = beforeId ? inGroup.findIndex((i) => i.id === beforeId) : -1;
      if (idx === -1) position = (inGroup.at(-1)?.position ?? 0) + 1;
      else position = idx === 0 ? inGroup[0].position - 1 : (inGroup[idx - 1].position + inGroup[idx].position) / 2;
      setSnap((cur) => ({ ...cur, items: cur.items.map((i) => (i.id === id ? { ...i, group_id: groupId, position } : i)) }));
      store.patchItem(id, { group_id: groupId, position }).catch(fail);
      const g = s.groups.find((x) => x.id === groupId);
      const back = { group_id: item.group_id, position: item.position };
      if (groupId !== item.group_id) {
        log(id, [`${me?.name ?? "Someone"} moved this style to ${g?.title}`], me?.id ?? null);
        const from = s.groups.find((x) => x.id === item.group_id);
        pushUndo(`move ${item.name} to ${g?.title}`, async () => {
          await restoreItemFields(id, back);
          log(id, [`${me?.name ?? "Someone"} undid the move (back to ${from?.title})`], me?.id ?? null);
        });
      } else {
        pushUndo(`reorder ${item.name}`, () => restoreItemFields(id, back));
      }
    },
    [store, me, log, fail, pushUndo, restoreItemFields]
  );

  const updateStep = useCallback(
    (id: string, patch: Partial<Step>) => {
      const prev = snapRef.current.steps.find((s) => s.id === id);
      if (!prev) return;
      setSnap((cur) => ({ ...cur, steps: cur.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
      store.patchStep(id, patch).catch(fail);
      const changed = Object.keys(patch).filter((k) => JSON.stringify(prev[k as keyof Step]) !== JSON.stringify(patch[k as keyof Step]));
      if (changed.length) {
        const before = pick(prev, changed);
        const itemName = snapRef.current.items.find((i) => i.id === prev.item_id)?.name ?? "";
        const what = changed.map((k) => FIELD_NAMES[k as keyof Step] ?? k).join(", ");
        pushUndo(`${prev.name} ${what.toLowerCase()} on ${itemName}`, async () => {
          await restoreStepFields(id, before);
          log(prev.item_id, [`${me?.name ?? "Someone"} undid: ${prev.name} → ${what}`], me?.id ?? null);
        });
      }
      const texts = Object.keys(patch)
        .filter((k) => FIELD_NAMES[k as keyof Step])
        .filter((k) => JSON.stringify(prev[k as keyof Step]) !== JSON.stringify(patch[k as keyof Step]))
        .map((k) => `${me?.name ?? "Someone"} changed ${prev.name} → ${FIELD_NAMES[k as keyof Step]}: ${describe(k, prev[k as keyof Step])} → ${describe(k, patch[k as keyof Step])}`);
      log(prev.item_id, texts, me?.id ?? null);
    },
    [store, me, describe, log, fail, pushUndo, restoreStepFields]
  );

  const addStep = useCallback(
    (itemId: string, name: string) => {
      const s = snapRef.current;
      const pos = Math.max(0, ...s.steps.filter((x) => x.item_id === itemId).map((x) => x.position)) + 1;
      const step: Step = { id: uuid(), item_id: itemId, name, position: pos, owners: [], status: "Not started", location: "In-house", due: null, sent_out: null, due_back: null, notes: null };
      setSnap((cur) => ({ ...cur, steps: [...cur.steps, step] }));
      store.upsertSteps([step]).catch(fail);
      pushUndo(`add step ${name}`, async () => {
        setSnap((cur) => ({ ...cur, steps: cur.steps.filter((x) => x.id !== step.id) }));
        await store.deleteStep(step.id);
      });
    },
    [store, fail, pushUndo]
  );

  const deleteStep = useCallback(
    (id: string) => {
      const step = snapRef.current.steps.find((s) => s.id === id);
      if (!step) return;
      setSnap((cur) => ({ ...cur, steps: cur.steps.filter((s) => s.id !== id) }));
      store.deleteStep(id).catch(fail);
      pushUndo(`delete step ${step.name}`, async () => {
        setSnap((cur) => ({ ...cur, steps: [...cur.steps, step] }));
        await store.upsertSteps([step]);
      });
    },
    [store, fail, pushUndo]
  );

  // ---- Trims stock ------------------------------------------------------
  const newTrim = (f: Partial<Trim> & { name: string }): Trim => ({
    id: uuid(), category: null, unit: "each", supplier: null, lead_time_days: null, reorder_point: null,
    notes: null, archived: false, created_at: nowIso(), ...f,
  });

  const addTrims = useCallback(
    (list: (Partial<Trim> & { name: string })[]) => {
      const trims = list.map(newTrim);
      setSnap((cur) => ({ ...cur, trims: [...cur.trims, ...trims] }));
      Promise.all(trims.map((t) => store.upsertTrim(t))).catch(fail);
      pushUndo(trims.length === 1 ? `add trim ${trims[0].name}` : `add ${trims.length} trims`, async () => {
        const ids = trims.map((t) => t.id);
        setSnap((cur) => ({ ...cur, trims: cur.trims.filter((t) => !ids.includes(t.id)), trimMoves: cur.trimMoves.filter((m) => !ids.includes(m.trim_id)) }));
        await Promise.all(ids.map((id) => store.deleteTrim(id)));
      });
    },
    [store, fail, pushUndo]
  );
  const addTrim = useCallback((f: Partial<Trim> & { name: string }) => addTrims([f]), [addTrims]);

  const updateTrim = useCallback(
    (id: string, patch: Partial<Trim>) => {
      const prev = snapRef.current.trims.find((t) => t.id === id);
      if (!prev) return;
      setSnap((cur) => ({ ...cur, trims: cur.trims.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
      store.patchTrim(id, patch).catch(fail);
      const before = pick(prev, Object.keys(patch));
      pushUndo(patch.archived ? `remove trim ${prev.name}` : `edit trim ${prev.name}`, async () => {
        setSnap((cur) => ({ ...cur, trims: cur.trims.map((t) => (t.id === id ? { ...t, ...before } : t)) }));
        await store.patchTrim(id, before);
      });
    },
    [store, fail, pushUndo]
  );
  const archiveTrim = useCallback((id: string) => updateTrim(id, { archived: true }), [updateTrim]);

  const addTrimMove = useCallback(
    (trimId: string, kind: TrimMove["kind"], qty: number, reason: string | null, itemId: string | null = null) => {
      const t = snapRef.current.trims.find((x) => x.id === trimId);
      const m: TrimMove = { id: uuid(), trim_id: trimId, kind, qty, reason, item_id: itemId, by_id: me?.id ?? null, created_at: nowIso() };
      setSnap((cur) => ({ ...cur, trimMoves: [...cur.trimMoves, m] }));
      store.addTrimMove(m).catch(fail);
      const verb = kind === "in" ? `receive ${qty}` : kind === "out" ? `use ${qty}` : `count ${qty}`;
      pushUndo(`${verb} ${t?.name ?? "trim"}`, async () => {
        setSnap((cur) => ({ ...cur, trimMoves: cur.trimMoves.filter((x) => x.id !== m.id) }));
        await store.deleteTrimMove(m.id);
      });
    },
    [store, fail, pushUndo, me]
  );

  const markAllRead = useCallback(() => {
    const ids = notifications.filter((n) => !n.read).map((n) => n.id);
    setNotifications((ns) => ns.map((n) => ({ ...n, read: true })));
    store.markRead(ids).catch(fail);
  }, [notifications, store, fail]);

  const runDailyCheck = useCallback(async () => {
    const { today, weekday } = saToday();
    const list = dailyRules(snapRef.current, today, weekday);
    await store.addNotifications(list);
    refreshNotifications();
    return list.length;
  }, [store, refreshNotifications]);

  const value = useMemo<Ctx>(
    () => ({
      store, snap, me, memberById, notifications, refreshNotifications, markAllRead,
      updateItem, addItem, duplicateItem, deleteItem, moveItem, updateStep, addStep, deleteStep,
      runDailyCheck, openItemId, setOpenItemId, activityVersion, error, undoLabels, undo, toast,
      addTrim, addTrims, updateTrim, archiveTrim, addTrimMove,
    }),
    [store, snap, me, memberById, notifications, refreshNotifications, markAllRead, updateItem, addItem, duplicateItem, deleteItem, moveItem, updateStep, addStep, deleteStep, runDailyCheck, openItemId, activityVersion, error, undoLabels, undo, toast, addTrim, addTrims, updateTrim, archiveTrim, addTrimMove]
  );
  return <BoardCtx.Provider value={value}>{children}</BoardCtx.Provider>;
}
