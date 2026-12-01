import type { Member } from "@/lib/types";
import { initials } from "@/lib/util";

export function Avatar({ m, size = 26, ring = false }: { m?: Member; size?: number; ring?: boolean }) {
  return (
    <span
      title={m?.name}
      style={{ width: size, height: size, background: m?.color ?? "#c4c4c4", fontSize: size * 0.42 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${ring ? "ring-2 ring-white" : ""}`}
    >
      {m ? initials(m.name) : "?"}
    </span>
  );
}

export function EmptyPerson({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="text-[#c5c7d0]">
      <circle cx="12" cy="12" r="12" fill="currentColor" />
      <circle cx="12" cy="9.5" r="3.6" fill="#fff" />
      <path d="M5.5 19.2c1.4-3 3.8-4.4 6.5-4.4s5.1 1.4 6.5 4.4" fill="#fff" />
    </svg>
  );
}
