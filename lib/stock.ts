import type { Trim, TrimMove } from "./types";

export const TRIM_CATEGORIES = ["Labels", "Swing tags", "Buttons & rivets", "Zips", "Thread", "Packaging", "Other"];
export const TRIM_UNITS = ["each", "pack", "roll", "cone", "metre", "box"];

/** On hand = the latest count, plus everything received and minus everything used since then. */
export function onHand(trimId: string, moves: TrimMove[]): number | null {
  const list = moves.filter((m) => m.trim_id === trimId).sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (!list.length) return null;
  let qty = 0;
  for (const m of list) {
    if (m.kind === "count") qty = m.qty;
    else if (m.kind === "in") qty += m.qty;
    else qty -= m.qty;
  }
  return qty;
}

export function lastCounted(trimId: string, moves: TrimMove[]): string | null {
  const c = moves.filter((m) => m.trim_id === trimId && m.kind === "count").map((m) => m.created_at).sort();
  return c.at(-1) ?? null;
}

export type StockLevel = "none" | "out" | "low" | "ok";
export function level(t: Trim, qty: number | null): StockLevel {
  if (qty === null) return "none";
  if (qty <= 0) return "out";
  if (t.reorder_point !== null && qty <= t.reorder_point) return "low";
  return "ok";
}

/** A starter list from the OCC brief; quantities are left for a first count. */
export const STARTER_TRIMS: Pick<Trim, "name" | "category" | "unit">[] = [
  { name: "Main woven label", category: "Labels", unit: "each" },
  { name: "Size label XS", category: "Labels", unit: "each" },
  { name: "Size label S", category: "Labels", unit: "each" },
  { name: "Size label M", category: "Labels", unit: "each" },
  { name: "Size label L", category: "Labels", unit: "each" },
  { name: "Size label XL", category: "Labels", unit: "each" },
  { name: "Care label", category: "Labels", unit: "each" },
  { name: "Swing tag", category: "Swing tags", unit: "each" },
  { name: "Swing tag string / pin", category: "Swing tags", unit: "pack" },
  { name: "Shank button (jeans)", category: "Buttons & rivets", unit: "each" },
  { name: "Rivets", category: "Buttons & rivets", unit: "each" },
  { name: "Shirt buttons 1.2 cm", category: "Buttons & rivets", unit: "each" },
  { name: "Fly zip", category: "Zips", unit: "each" },
  { name: "Thread – black", category: "Thread", unit: "cone" },
  { name: "Thread – white", category: "Thread", unit: "cone" },
  { name: "Poly bag", category: "Packaging", unit: "each" },
  { name: "Mailer bag", category: "Packaging", unit: "each" },
];
