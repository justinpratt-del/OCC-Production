// Builds supabase/seed.sql from lib/seed-data.mjs. Run: node scripts/make-seed-sql.mjs
import { writeFileSync } from "node:fs";
import { buildSeed } from "../lib/seed-data.mjs";

const { members, groups, items, steps } = buildSeed();
const q = (v) =>
  v === null || v === undefined ? "null"
  : typeof v === "number" ? String(v)
  : `'${String(v).replace(/'/g, "''")}'`;
const arr = (a, type) => `array[${a.map(q).join(",")}]::${type}[]`;

let sql = `-- Starting data copied from monday.com. Run AFTER schema.sql.
-- IMPORTANT: change the emails below to each person's real login email first.

`;
for (const m of members)
  sql += `insert into members (id,name,email,color,role) values (${q(m.id)},${q(m.name)},${q(m.email)},${q(m.color)},${q(m.role)}) on conflict (id) do nothing;\n`;
sql += "\n";
for (const g of groups)
  sql += `insert into groups (id,key,title,color,position) values (${q(g.id)},${q(g.key)},${q(g.title)},${q(g.color)},${g.position}) on conflict (id) do nothing;\n`;
sql += "\n";
for (const i of items)
  sql += `insert into items (id,group_id,name,position,owners,current_step,on_track,qty,size_range,size_curve,date_to_complete,current_completion,blocked_by) values (${q(i.id)},${q(i.group_id)},${q(i.name)},${i.position},${arr(i.owners, "uuid")},${q(i.current_step)},${q(i.on_track)},${q(i.qty)},${q(i.size_range)},${q(i.size_curve)},${q(i.date_to_complete)},${q(i.current_completion)},${arr(i.blocked_by, "text")}) on conflict (id) do nothing;\n`;
sql += "\n";
for (const s of steps)
  sql += `insert into steps (id,item_id,name,position,owners,status,location) values (${q(s.id)},${q(s.item_id)},${q(s.name)},${s.position},${arr(s.owners, "uuid")},${q(s.status)},${q(s.location)}) on conflict (id) do nothing;\n`;

writeFileSync(new URL("../supabase/seed.sql", import.meta.url), sql);
console.log(`seed.sql: ${members.length} members, ${groups.length} groups, ${items.length} items, ${steps.length} steps`);
