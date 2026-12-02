"use client";

export function AdminPage() {
  const planned = [
    { t: "Development styles", d: "New styles from idea to “ready for production”. When approved they move onto the Production board automatically." },
    { t: "Events & drops", d: "Launches, markets, shoots and LIV Village events, with the stock to pull aside and the styles they depend on." },
    { t: "Tasks & follow-ups", d: "Everyone's to-dos with owners and due dates, and reminders when there's no update." },
    { t: "Meetings", d: "Mon/Wed/Fri check-ins and the actions agreed in them." },
  ];
  return (
    <div className="max-w-3xl pb-24">
      <p className="mb-5 rounded-lg bg-canvas px-4 py-3 text-[14px] text-ink-soft">Coming next. This is the Admin board we planned; it will live here.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {planned.map((p) => (
          <div key={p.t} className="rounded-xl border border-line p-4">
            <h3 className="font-semibold">{p.t}</h3>
            <p className="mt-1 text-[14px] text-ink-soft">{p.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
