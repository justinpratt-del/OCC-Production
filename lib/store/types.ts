import type { Activity, Item, Member, NewNotification, Notification, Snapshot, Step, Trim, TrimMove, Update } from "../types";

export interface Store {
  mode: "demo" | "live";
  me(): Member | null;
  load(): Promise<Snapshot>;

  upsertItem(item: Item): Promise<void>;
  patchItem(id: string, patch: Partial<Item>): Promise<void>;
  deleteItem(id: string): Promise<void>;

  upsertSteps(steps: Step[]): Promise<void>;
  patchStep(id: string, patch: Partial<Step>): Promise<void>;
  deleteStep(id: string): Promise<void>;

  listUpdates(itemId: string): Promise<Update[]>;
  addUpdate(u: Update): Promise<void>;
  listActivity(itemId: string): Promise<Activity[]>;
  addActivity(a: Activity[]): Promise<void>;

  listNotifications(memberId: string): Promise<Notification[]>;
  addNotifications(n: NewNotification[]): Promise<void>;
  markRead(ids: string[]): Promise<void>;
  deleteNotifications(ids: string[]): Promise<void>;

  upsertTrim(t: Trim): Promise<void>;
  patchTrim(id: string, patch: Partial<Trim>): Promise<void>;
  deleteTrim(id: string): Promise<void>;
  addTrimMove(m: TrimMove): Promise<void>;
  deleteTrimMove(id: string): Promise<void>;

  uploadSpec(itemId: string, file: File): Promise<{ path: string; name: string }>;
  specUrl(path: string): Promise<string>;

  /** Called when someone else changes data. Returns an unsubscribe function. */
  subscribe(onChange: (table: string) => void): () => void;
}
