import type { SupabaseClient } from "@supabase/supabase-js";
import type { Activity, Item, Member, NewNotification, Notification, Snapshot, Step, Trim, TrimMove, Update } from "../types";
import type { Store } from "./types";

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export class SupabaseStore implements Store {
  mode = "live" as const;
  private member: Member | null = null;
  constructor(private sb: SupabaseClient, private email: string) {}

  me() {
    return this.member;
  }

  async load(): Promise<Snapshot> {
    const [members, groups, items, steps, trims, trimMoves] = await Promise.all([
      this.sb.from("members").select("*").order("name"),
      this.sb.from("groups").select("*").order("position"),
      this.sb.from("items").select("*").order("position"),
      this.sb.from("steps").select("*").order("position"),
      this.sb.from("trims").select("*").order("name"),
      this.sb.from("trim_moves").select("*").order("created_at").limit(10000),
    ]);
    const snap = {
      members: check(members) as Member[],
      groups: check(groups),
      items: check(items),
      steps: check(steps),
      trims: check(trims) ?? [],
      trimMoves: (check(trimMoves) ?? []).map((m: TrimMove) => ({ ...m, qty: Number(m.qty) })),
    } as Snapshot;
    this.member = snap.members.find((m) => m.email.toLowerCase() === this.email.toLowerCase()) ?? null;
    return snap;
  }

  async upsertItem(item: Item) {
    check(await this.sb.from("items").upsert(item));
  }
  async patchItem(id: string, patch: Partial<Item>) {
    check(await this.sb.from("items").update(patch).eq("id", id));
  }
  async deleteItem(id: string) {
    check(await this.sb.from("items").delete().eq("id", id));
  }
  async upsertSteps(steps: Step[]) {
    if (steps.length) check(await this.sb.from("steps").upsert(steps));
  }
  async patchStep(id: string, patch: Partial<Step>) {
    check(await this.sb.from("steps").update(patch).eq("id", id));
  }
  async deleteStep(id: string) {
    check(await this.sb.from("steps").delete().eq("id", id));
  }
  async listUpdates(itemId: string) {
    return check(await this.sb.from("updates").select("*").eq("item_id", itemId).order("created_at", { ascending: false })) as Update[];
  }
  async addUpdate(u: Update) {
    check(await this.sb.from("updates").insert(u));
  }
  async listActivity(itemId: string) {
    return check(await this.sb.from("activity").select("*").eq("item_id", itemId).order("created_at", { ascending: false }).limit(200)) as Activity[];
  }
  async addActivity(a: Activity[]) {
    if (a.length) check(await this.sb.from("activity").insert(a));
  }
  async listNotifications(memberId: string) {
    return (check(await this.sb.from("notifications").select("*").eq("member_id", memberId).order("created_at", { ascending: false }).limit(100)) ?? []) as Notification[];
  }
  async addNotifications(n: NewNotification[]) {
    if (n.length) check(await this.sb.from("notifications").insert(n));
  }
  async deleteNotifications(ids: string[]) {
    if (ids.length) check(await this.sb.from("notifications").delete().in("id", ids));
  }
  async markRead(ids: string[]) {
    if (ids.length) check(await this.sb.from("notifications").update({ read: true }).in("id", ids));
  }
  async upsertTrim(t: Trim) {
    check(await this.sb.from("trims").upsert(t));
  }
  async patchTrim(id: string, patch: Partial<Trim>) {
    check(await this.sb.from("trims").update(patch).eq("id", id));
  }
  async deleteTrim(id: string) {
    check(await this.sb.from("trims").delete().eq("id", id));
  }
  async addTrimMove(m: TrimMove) {
    check(await this.sb.from("trim_moves").insert(m));
  }
  async deleteTrimMove(id: string) {
    check(await this.sb.from("trim_moves").delete().eq("id", id));
  }
  async uploadSpec(itemId: string, file: File) {
    const safe = file.name.replace(/[^\w.\- ]+/g, "_");
    const path = `${itemId}/${Date.now()}-${safe}`;
    check(await this.sb.storage.from("specs").upload(path, file, { contentType: "application/pdf" }));
    return { path, name: file.name };
  }
  async specUrl(path: string) {
    const res = await this.sb.storage.from("specs").createSignedUrl(path, 60 * 60);
    if (res.error) throw new Error(res.error.message);
    return res.data.signedUrl;
  }
  subscribe(onChange: (t: string) => void) {
    const ch = this.sb
      .channel("board")
      .on("postgres_changes", { event: "*", schema: "public" }, (p) => onChange(p.table))
      .subscribe();
    return () => {
      this.sb.removeChannel(ch);
    };
  }
}
