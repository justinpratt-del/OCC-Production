// Demo mode: runs with no database. Data is kept in this browser only (localStorage).
// Used automatically when the Supabase keys aren't set, so the app can be tried out safely.

import { buildSeed } from "../seed-data.mjs";
import type { Activity, Item, Member, NewNotification, Notification, Snapshot, Step, Update } from "../types";
import { nowIso, uuid } from "../util";
import type { Store } from "./types";

type DB = Snapshot & { updates: Update[]; activity: Activity[]; notifications: Notification[]; specs: Record<string, string> };
const KEY = "occ-demo-v1";

function read(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const seed = buildSeed() as Snapshot;
  return { ...seed, updates: [], activity: [], notifications: [], specs: {} };
}

export class DemoStore implements Store {
  mode = "demo" as const;
  private db: DB;
  private listeners = new Set<(t: string) => void>();
  constructor() {
    this.db = read();
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.db));
    } catch {}
  }
  me(): Member | null {
    return this.db.members.find((m) => m.role === "systems") ?? this.db.members[0] ?? null;
  }
  async load(): Promise<Snapshot> {
    const { members, groups, items, steps } = this.db;
    return structuredClone({ members, groups, items, steps });
  }
  async upsertItem(item: Item) {
    const i = this.db.items.findIndex((x) => x.id === item.id);
    if (i >= 0) this.db.items[i] = item;
    else this.db.items.push(item);
    this.save();
  }
  async patchItem(id: string, patch: Partial<Item>) {
    this.db.items = this.db.items.map((x) => (x.id === id ? { ...x, ...patch, updated_at: nowIso() } : x));
    this.save();
  }
  async deleteItem(id: string) {
    this.db.items = this.db.items.filter((x) => x.id !== id);
    this.db.steps = this.db.steps.filter((s) => s.item_id !== id);
    this.save();
  }
  async upsertSteps(steps: Step[]) {
    for (const s of steps) {
      const i = this.db.steps.findIndex((x) => x.id === s.id);
      if (i >= 0) this.db.steps[i] = s;
      else this.db.steps.push(s);
    }
    this.save();
  }
  async patchStep(id: string, patch: Partial<Step>) {
    this.db.steps = this.db.steps.map((x) => (x.id === id ? { ...x, ...patch } : x));
    this.save();
  }
  async deleteStep(id: string) {
    this.db.steps = this.db.steps.filter((x) => x.id !== id);
    this.save();
  }
  async listUpdates(itemId: string) {
    return this.db.updates.filter((u) => u.item_id === itemId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async addUpdate(u: Update) {
    this.db.updates.push(u);
    this.save();
  }
  async listActivity(itemId: string) {
    return this.db.activity.filter((a) => a.item_id === itemId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async addActivity(a: Activity[]) {
    this.db.activity.push(...a);
    this.save();
  }
  async listNotifications(memberId: string) {
    return this.db.notifications
      .filter((n) => n.member_id === memberId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 100);
  }
  async addNotifications(list: NewNotification[]) {
    this.db.notifications.push(...list.map((n) => ({ ...n, id: n.id ?? uuid(), read: false, created_at: nowIso() })));
    this.save();
    this.listeners.forEach((l) => l("notifications"));
  }
  async deleteNotifications(ids: string[]) {
    this.db.notifications = this.db.notifications.filter((n) => !ids.includes(n.id));
    this.save();
    this.listeners.forEach((l) => l("notifications"));
  }
  async markRead(ids: string[]) {
    this.db.notifications = this.db.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n));
    this.save();
  }
  async uploadSpec(itemId: string, file: File) {
    const path = `${itemId}/${Date.now()}-${file.name}`;
    this.db.specs[path] = URL.createObjectURL(file); // this browser session only
    return { path, name: file.name };
  }
  async specUrl(path: string) {
    return this.db.specs[path] ?? "";
  }
  subscribe(onChange: (t: string) => void) {
    this.listeners.add(onChange);
    return () => {
      this.listeners.delete(onChange);
    };
  }
}

export function resetDemo() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
