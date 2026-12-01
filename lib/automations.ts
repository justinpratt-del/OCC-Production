// The board's automations, written as plain rules so they're easy to read and change.
// "Instant" rules run whenever a style is changed in the app.
// "Daily" rules run once a day (Vercel cron → /api/cron), or from the Automations panel.

import { IN_HOUSE_STEPS, MEETING_DAYS, OUT_STEPS, type GroupKey, type Role } from "./config";
import type { Group, Item, Member, NewNotification, Snapshot } from "./types";

export const AUTOMATION_LIST = [
  { when: "Current step changes to Pattern, Sample & fit, Cut, Sew, Finishing or Final QC", then: "Move the style to In production" },
  { when: "Current step changes to Out – wash, Out – buttonholes or Out – print", then: "Move the style to Out at supplier" },
  { when: "On track? changes to Done", then: "Move the style to Done" },
  { when: "On track? changes to Red", then: "Notify Justin and Curtis" },
  { when: "Every day, if the Current completion date has passed and the style isn't Done", then: "Notify Justin and the style's owners" },
  { when: "Every day, if a step's Due back date has arrived and the step isn't Done", then: "Notify TT and the step's owners to collect" },
  { when: "Mon, Wed and Fri mornings", then: "Remind Clifton to update his styles before the meeting" },
];

const byRole = (members: Member[], ...roles: Role[]) =>
  members.filter((m) => m.role && roles.includes(m.role)).map((m) => m.id);

const groupByKey = (groups: Group[], key: GroupKey) => groups.find((g) => g.key === key);

export type ItemEffects = {
  moveTo?: Group;
  notifications: NewNotification[];
  log: string[];
};

/** Instant rules: compare a style before and after a change. */
export function itemRules(prev: Item, next: Item, snap: Snapshot): ItemEffects {
  const fx: ItemEffects = { notifications: [], log: [] };
  const templates = groupByKey(snap.groups, "templates");
  if (templates && prev.group_id === templates.id) return fx; // templates never move

  let target: GroupKey | null = null;
  if (next.current_step !== prev.current_step && next.current_step) {
    if (IN_HOUSE_STEPS.includes(next.current_step)) target = "in_production";
    else if (OUT_STEPS.includes(next.current_step)) target = "out_at_supplier";
  }
  if (next.on_track !== prev.on_track && next.on_track === "Done") target = "done";

  if (target) {
    const g = groupByKey(snap.groups, target);
    if (g && g.id !== next.group_id) {
      fx.moveTo = g;
      fx.log.push(`Automation moved this style to ${g.title}`);
    }
  }

  if (next.on_track !== prev.on_track && next.on_track === "Red") {
    for (const id of byRole(snap.members, "systems", "owner")) {
      fx.notifications.push({
        member_id: id,
        item_id: next.id,
        title: `${next.name} is Red`,
        body: next.blocked_by.length ? `Blocked by: ${next.blocked_by.join(", ")}` : "Check Blocked by and the style's updates.",
      });
    }
  }
  return fx;
}

/** Daily rules. `today` is YYYY-MM-DD in South African time; `weekday` 0 = Sunday. */
export function dailyRules(snap: Snapshot, today: string, weekday: number): NewNotification[] {
  const out: NewNotification[] = [];
  const templates = groupByKey(snap.groups, "templates")?.id;
  const done = groupByKey(snap.groups, "done")?.id;
  const live = snap.items.filter((i) => i.group_id !== templates && i.group_id !== done);
  const justin = byRole(snap.members, "systems");
  const tt = byRole(snap.members, "driver");
  const clifton = byRole(snap.members, "production");

  for (const it of live) {
    if (it.current_completion && it.current_completion < today && it.on_track !== "Done") {
      for (const id of new Set([...justin, ...it.owners])) {
        out.push({
          member_id: id,
          item_id: it.id,
          title: `${it.name} is overdue`,
          body: `It was due to be completed on ${it.current_completion}. Agree a new date at the next meeting.`,
        });
      }
    }
  }

  for (const s of snap.steps) {
    const it = live.find((i) => i.id === s.item_id);
    if (!it || !s.due_back || s.due_back > today || s.status === "Done") continue;
    for (const id of new Set([...tt, ...s.owners])) {
      out.push({
        member_id: id,
        item_id: it.id,
        title: `Collect: ${it.name}`,
        body: `${s.name} is due back${s.location ? ` from ${s.location.toLowerCase()}` : ""} (${s.due_back}).`,
      });
    }
  }

  if (MEETING_DAYS.includes(weekday)) {
    const inProd = snap.groups.filter((g) => g.key === "in_production" || g.key === "out_at_supplier").map((g) => g.id);
    const mine = live.filter((i) => inProd.includes(i.group_id));
    for (const id of clifton) {
      out.push({
        member_id: id,
        item_id: null,
        title: "Production meeting today",
        body: mine.length
          ? `Please update your styles before the meeting: ${mine.map((i) => i.name).join(", ")}.`
          : "Please update your styles before the meeting.",
      });
    }
  }
  return out;
}

/** South African date + weekday for "now". */
export function saToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { today: `${get("year")}-${get("month")}-${get("day")}`, weekday };
}
