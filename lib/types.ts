import type { GroupKey, Role } from "./config";

export type Member = {
  id: string;
  name: string;
  email: string;
  color: string;
  role: Role | null;
};

export type Group = {
  id: string;
  key: GroupKey;
  title: string;
  color: string;
  position: number;
};

export type Item = {
  id: string;
  group_id: string;
  name: string;
  position: number;
  owners: string[];
  current_step: string | null;
  on_track: string | null;
  qty: number | null;
  size_range: string | null;
  size_curve: string | null;
  date_to_complete: string | null; // YYYY-MM-DD
  current_completion: string | null; // YYYY-MM-DD
  blocked_by: string[];
  spec_path: string | null;
  spec_name: string | null;
  created_at: string;
  updated_at: string;
};

export type Step = {
  id: string;
  item_id: string;
  name: string;
  position: number;
  owners: string[];
  status: string | null;
  location: string | null;
  due: string | null;
  sent_out: string | null;
  due_back: string | null;
  notes: string | null;
};

export type Update = {
  id: string;
  item_id: string;
  author_id: string | null;
  body: string;
  created_at: string;
};

export type Activity = {
  id: string;
  item_id: string;
  actor_id: string | null; // null = automation
  text: string;
  created_at: string;
};

export type Notification = {
  id: string;
  member_id: string;
  item_id: string | null;
  title: string;
  body: string;
  read: boolean;
  created_at: string;
};

export type Trim = {
  id: string;
  name: string;
  category: string | null;
  unit: string;
  supplier: string | null;
  lead_time_days: number | null;
  reorder_point: number | null;
  notes: string | null;
  archived: boolean;
  created_at: string;
};

/** in = received, out = used/removed, count = a physical count (sets the level). */
export type TrimMove = {
  id: string;
  trim_id: string;
  kind: "in" | "out" | "count";
  qty: number;
  reason: string | null;
  item_id: string | null;
  by_id: string | null;
  created_at: string;
};

export type Snapshot = {
  members: Member[];
  groups: Group[];
  items: Item[];
  steps: Step[];
  trims: Trim[];
  trimMoves: TrimMove[];
};

export type NewNotification = Omit<Notification, "id" | "read" | "created_at"> & { id?: string };
