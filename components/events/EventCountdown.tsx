"use client";

import { useEffect, useState } from "react";

/** Counts down to the event start. Renders the start date only until hydration (no time-dependent server markup). */
export default function EventCountdown({ startAt, label }: { startAt: string; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // Deferred so the first client value is set after hydration (no server/client mismatch in the markup).
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  const start = new Date(startAt).getTime();
  if (now === null || Number.isNaN(start)) return null;
  const remaining = start - now;
  if (remaining <= 0) return <p className="text-sm font-semibold text-emerald-800">{label}</p>;
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return <div role="timer" aria-label={`${days} days, ${hours} hours and ${minutes} minutes to go`} className="grid grid-cols-3 gap-3 text-center">
    {[[days, "Days"], [hours, "Hours"], [minutes, "Minutes"]].map(([value, unit]) => <div key={String(unit)} className="rounded-xl border border-slate-200 bg-white px-3 py-3">
      <p className="text-2xl font-bold tabular-nums text-slate-900">{String(value).padStart(2, "0")}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{String(unit)}</p>
    </div>)}
  </div>;
}
