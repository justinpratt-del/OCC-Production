"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dailyRules, itemRules, saToday } from "@/lib/automations";
import type { Store } from "@/lib/store/types";
import type { Activity, Item, Member, Notification, Snapshot, Step } from "@/lib/types";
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
};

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

      const texts = Object.keys(patch)
        .filter((k) => FIELD_NAMES[k as keyof Item])
        .filter((k) => JSON.stringify(prev[k as keyof Item]) !== JSON.stringify(patch[k as keyof Item]))
        .map((k) => `${me?.name ?? "Someone"} changed ${FIELD_NAMES[k as keyof Item]}: ${describe(k, prev[k as keyof Item])} → ${describe(k, patch[k as keyof Item])}`);
      log(id, texts, me?.id ?? null);
      if (fx.log.length) log(id, fx.log, null);
      if (fx.notifications.length) store.addNotifications(fx.notifications).then(refreshNotifications).catch(fail);
    },
    [store, me, describe, log, fail, refreshNotifications]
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
      return id;
    },
    [store, me, log, fail]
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
    },
    [store, fail]
  );

  const deleteItem = useCallback(
    (id: string) => {
      setSnap((cur) => ({ ...cur, items: cur.items.filter((i) => i.id !== id), steps: cur.steps.filter((s) => s.item_id !== id) }));
      if (openItemId === id) setOpenItemId(null);
      store.deleteItem(id).catch(fail);
    },
    [store, fail, openItemId]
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
      if (groupId !== item.group_id) {
        const g = s.groups.find((x) => x.id === groupId);
        log(id, [`${me?.name ?? "Someone"} moved this style to ${g?.title}`], me?.id ?? null);
      }
    },
    [store, me, log, fail]
  );

  const updateStep = useCallback(
    (id: string, patch: Partial<Step>) => {
      const prev = snapRef.current.steps.find((s) => s.id === id);
      if (!prev) return;
      setSnap((cur) => ({ ...cur, steps: cur.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
      store.patchStep(id, patch).catch(fail);
      const texts = Object.keys(patch)
        .filter((k) => FIELD_NAMES[k as keyof Step])
        .filter((k) => JSON.stringify(prev[k as keyof Step]) !== JSON.stringify(patch[k as keyof Step]))
        .map((k) => `${me?.name ?? "Someone"} changed ${prev.name} → ${FIELD_NAMES[k as keyof Step]}: ${describe(k, prev[k as keyof Step])} → ${describe(k, patch[k as keyof Step])}`);
      log(prev.item_id, texts, me?.id ?? null);
    },
    [store, me, describe, log, fail]
  );

  const addStep = useCallback(
    (itemId: string, name: string) => {
      const s = snapRef.current;
      const pos = Math.max(0, ...s.steps.filter((x) => x.item_id === itemId).map((x) => x.position)) + 1;
      const step: Step = { id: uuid(), item_id: itemId, name, position: pos, owners: [], status: "Not started", location: "In-house", due: null, sent_out: null, due_back: null, notes: null };
      setSnap((cur) => ({ ...cur, steps: [...cur.steps, step] }));
      store.upsertSteps([step]).catch(fail);
    },
    [store, fail]
  );

  const deleteStep = useCallback(
    (id: string) => {
      setSnap((cur) => ({ ...cur, steps: cur.steps.filter((s) => s.id !== id) }));
      store.deleteStep(id).catch(fail);
    },
    [store, fail]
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
      runDailyCheck, openItemId, setOpenItemId, activityVersion, error,
    }),
    [store, snap, me, memberById, notifications, refreshNotifications, markAllRead, updateItem, addItem, duplicateItem, deleteItem, moveItem, updateStep, addStep, deleteStep, runDailyCheck, openItemId, activityVersion, error]
  );
  return <BoardCtx.Provider value={value}>{children}</BoardCtx.Provider>;
}
