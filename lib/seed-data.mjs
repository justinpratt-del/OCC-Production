// Starting data, copied from the OCC Production board in monday.com (6 Nov 2026).
// Used by demo mode and by scripts/make-seed-sql.mjs to build supabase/seed.sql.

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

export function buildSeed() {
  n = 0;
  const now = "2026-11-06T09:00:00.000Z";

  // Edit the emails before running seed.sql: they must match each person's login email.
  const members = [
    { id: uid(), name: "Justin", email: "justin.grm.pratt@gmail.com", color: "#0073ea", role: "systems" },
    { id: uid(), name: "Curtis", email: "curtis@change.me", color: "#e2445c", role: "owner" },
    { id: uid(), name: "Clifton", email: "clifton@change.me", color: "#00a359", role: "production" },
    { id: uid(), name: "TT", email: "tt@change.me", color: "#a25ddc", role: "driver" },
  ];
  const [justin, curtis, clifton, tt] = members.map((m) => m.id);

  const groupDefs = [
    ["up_next", "Up next", "#579bfc"],
    ["in_production", "In production", "#fdab3d"],
    ["out_at_supplier", "Out at supplier", "#784bd1"],
    ["on_hold", "On hold", "#df2f4a"],
    ["done", "Done", "#00c875"],
    ["templates", "Templates (duplicate, don't edit)", "#c4c4c4"],
  ];
  const groups = groupDefs.map(([key, title, color], i) => ({ id: uid(), key, title, color, position: i }));
  const g = Object.fromEntries(groups.map((x) => [x.key, x.id]));

  const denimSteps = [
    ["Pattern", [clifton], "In-house"],
    ["Sample & fit", [clifton], "In-house"],
    ["Spec sign-off", [justin, clifton, curtis], "In-house"],
    ["Cut", [clifton], "In-house"],
    ["Sew", [clifton], "In-house"],
    ["Drop at wash house", [tt, clifton], "Wash house"],
    ["Wash", [clifton], "Wash house"],
    ["Collect from wash", [tt, clifton], "Wash house"],
    ["Buttonholes (outside)", [clifton], "Buttonholer"],
    ["Finish & trims", [clifton], "In-house"],
    ["Final QC", [justin], "In-house"],
    ["Into stock / Shopify", [tt], "In-house"],
  ];
  const knitSteps = [
    ["Pattern", [clifton], "In-house"],
    ["Sample & fit", [clifton], "In-house"],
    ["Spec sign-off", [justin, clifton, curtis], "In-house"],
    ["Cut", [clifton], "In-house"],
    ["Sew", [clifton], "In-house"],
    ["Print / embroidery (outside, if needed)", [clifton], "Printer / embroidery"],
    ["Wash", [clifton], "Wash house"],
    ["Finish & trims", [clifton], "In-house"],
    ["Final QC", [justin], "In-house"],
    ["Into stock / Shopify", [tt], "In-house"],
  ];

  const curve = "28 – 1 | 30 – 4 | 32 – 6 | 34 – 6 | 36 – 2 | 38 – 1";
  const blankBottoms = "28 – | 30 – | 32 – | 34 – | 36 – | 38 –";
  const itemDefs = [
    { name: "Carpenter pant Replen - Navy", group: "up_next", qty: 20, size_range: "Bottoms 28–38", size_curve: curve, on_track: "Not started", steps: denimSteps },
    { name: "Carpenter pant Replen - Black", group: "up_next", qty: 20, size_range: "Bottoms 28–38", size_curve: curve, on_track: "Not started", steps: denimSteps },
    { name: "Carpenter pant Replen - Tobacco", group: "up_next", qty: 20, size_range: "Bottoms 28–38", size_curve: curve, on_track: "Not started", date_to_complete: "2026-11-25", steps: denimSteps },
    { name: "Canvas Jort Simplified", group: "up_next", qty: 60, size_range: "Bottoms 28–38", size_curve: curve, on_track: "Not started", steps: denimSteps },
    {
      name: "Denim Shorts – Run 1", group: "out_at_supplier", qty: null, size_range: "Bottoms 28–38", size_curve: blankBottoms,
      on_track: "Amber", current_step: "Out – wash", steps: denimSteps,
      stepStatus: { Pattern: "Done", "Sample & fit": "Done", "Spec sign-off": "Done", Cut: "Done", Sew: "Done", "Drop at wash house": "Done", Wash: "Working on it" },
    },
    { name: "TEMPLATE – Denim / woven", group: "templates", qty: null, size_range: "Bottoms 28–38", size_curve: blankBottoms, on_track: null, steps: denimSteps },
    { name: "TEMPLATE – Knit tee / sweat", group: "templates", qty: null, size_range: "Tops XS–XL", size_curve: "XS – | S – | M – | L – | XL –", on_track: null, steps: knitSteps },
  ];

  const items = [];
  const steps = [];
  const posInGroup = {};
  for (const d of itemDefs) {
    const id = uid();
    posInGroup[d.group] = (posInGroup[d.group] ?? 0) + 1;
    items.push({
      id, group_id: g[d.group], name: d.name, position: posInGroup[d.group], owners: [],
      current_step: d.current_step ?? null, on_track: d.on_track, qty: d.qty,
      size_range: d.size_range, size_curve: d.size_curve,
      date_to_complete: d.date_to_complete ?? null, current_completion: null,
      blocked_by: [], spec_path: null, spec_name: null, created_at: now, updated_at: now,
    });
    d.steps.forEach(([name, owners, location], i) => {
      steps.push({
        id: uid(), item_id: id, name, position: i + 1, owners,
        status: d.stepStatus?.[name] ?? "Not started", location,
        due: null, sent_out: null, due_back: null, notes: null,
      });
    });
  }
  return { members, groups, items, steps };
}
