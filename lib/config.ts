// Everything the board "is" lives here: labels, colours, groups and the automation step lists.
// Change a label or colour here and it changes everywhere in the app.

export type LabelDef = { label: string; color: string };

export const CURRENT_STEP: LabelDef[] = [
  { label: "Pattern", color: "#9d50dd" },
  { label: "Sample & fit", color: "#037f4c" },
  { label: "Cut", color: "#579bfc" },
  { label: "Sew", color: "#fdab3d" },
  { label: "Out – wash", color: "#007eb5" },
  { label: "Out – buttonholes", color: "#df2f4a" },
  { label: "Out – print", color: "#333333" },
  { label: "Finishing", color: "#cab641" },
  { label: "Final QC", color: "#ffcb00" },
  { label: "Done", color: "#00c875" },
];

export const ON_TRACK: LabelDef[] = [
  { label: "Not started", color: "#c4c4c4" },
  { label: "Green", color: "#00c875" },
  { label: "Amber", color: "#fdab3d" },
  { label: "Red", color: "#df2f4a" },
  { label: "Done", color: "#757575" },
];

export const STEP_STATUS: LabelDef[] = [
  { label: "Not started", color: "#c4c4c4" },
  { label: "Working on it", color: "#fdab3d" },
  { label: "Waiting", color: "#579bfc" },
  { label: "Stuck", color: "#df2f4a" },
  { label: "Done", color: "#00c875" },
];

export const LOCATIONS = ["In-house", "Wash house", "Buttonholer", "Printer / embroidery"];

export const BLOCKED_BY = [
  "Fabric",
  "Trims",
  "Wash house",
  "Buttonholer",
  "Printer / embroidery",
  "Decision from Curtis",
  "Capacity",
];

export const SIZE_RANGES = ["Tops XS–XL", "Bottoms 28–38"];
export const SIZE_CURVE_BLANK: Record<string, string> = {
  "Tops XS–XL": "XS – | S – | M – | L – | XL –",
  "Bottoms 28–38": "28 – | 30 – | 32 – | 34 – | 36 – | 38 –",
};

// Groups are identified by a fixed key so automations can find them even if renamed.
export type GroupKey = "up_next" | "in_production" | "out_at_supplier" | "on_hold" | "done" | "templates";

// Automation step lists (Current step column).
export const IN_HOUSE_STEPS = ["Pattern", "Sample & fit", "Cut", "Sew", "Finishing", "Final QC"];
export const OUT_STEPS = ["Out – wash", "Out – buttonholes", "Out – print"];

// Who the automations notify, by role (set on each team member).
export type Role = "systems" | "owner" | "production" | "driver";

export const MEETING_DAYS = [1, 3, 5]; // Mon, Wed, Fri

export function labelColor(list: LabelDef[], label: string | null | undefined) {
  return list.find((l) => l.label === label)?.color ?? "#c4c4c4";
}
