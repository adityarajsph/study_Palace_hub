/**
 * Event dates and lifecycle, shared by the editor, the server and the public pages (pure module).
 * Stored timestamps are absolute (ISO 8601 with offset, e.g. "2026-05-16T12:00:00+05:30"); the display
 * timezone is the event's own IANA zone (default Asia/Kolkata) so international events are never forced
 * to Indian time. The time-derived lifecycle is computed from the published window; explicit
 * cancelled/postponed overrides always win.
 */
export const DEFAULT_EVENT_TIMEZONE = "Asia/Kolkata";
export const EVENT_TIMEZONES = [
  { value: "Asia/Kolkata", label: "India (Asia/Kolkata)" },
  { value: "Asia/Dubai", label: "UAE (Asia/Dubai)" },
  { value: "Asia/Almaty", label: "Kazakhstan (Asia/Almaty)" },
  { value: "Asia/Tashkent", label: "Uzbekistan (Asia/Tashkent)" },
  { value: "Europe/Moscow", label: "Russia (Europe/Moscow)" },
  { value: "Europe/London", label: "United Kingdom (Europe/London)" },
  { value: "America/New_York", label: "US East (America/New_York)" },
  { value: "UTC", label: "UTC" },
];

export type EventLifecycle = "upcoming" | "ongoing" | "completed" | "cancelled" | "postponed";

/** "YYYY-MM-DDTHH:mm" from a datetime-local input → a full ISO timestamp interpreted in `timezone`. */
export function localToIso(value: string, timezone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number) as unknown as number[];
  // Resolve the wall-clock time in the zone via Intl (offset at that instant), then verify stability.
  const asUtc = (offsetMs: number) => new Date(Date.UTC(year, month - 1, day, hour, minute) - offsetMs);
  const offset = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "longOffset" }).formatToParts(date);
    const name = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT+00:00";
    const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
    if (!match) return 0;
    const sign = match[1] === "-" ? -1 : 1;
    return sign * (Number(match[2]) * 60 + Number(match[3])) * 60_000;
  };
  const first = asUtc(offset(asUtc(0)));
  const second = asUtc(offset(first));
  return first.getTime() === second.getTime() ? first.toISOString() : second.toISOString();
}

/** ISO timestamp → "YYYY-MM-DDTHH:mm" in the event's timezone (datetime-local input value). */
export function isoToLocal(value: string | null | undefined, timezone: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  if (get("hour") === "24") return `${get("year")}-${get("month")}-${get("day")}T00:${get("minute")}`;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function zonedParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), weekday: get("weekday") };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "16 May" / "16 May 2026" (year when `withYear` and not the current year). */
export function formatEventDay(date: Date, timezone: string, withYear = false): string {
  const { day, month, year } = zonedParts(date, timezone);
  return `${Number(day)} ${MONTHS[Number(month) - 1]}${withYear ? ` ${year}` : ""}`;
}

/** "12:00 PM" (or "12:00" style 24h for non-English locales is avoided; cards use AM/PM). */
export function formatEventTime(date: Date, timezone: string): string {
  const { hour, minute } = zonedParts(date, timezone);
  const h = Number(hour) % 24;
  const suffix = h < 12 ? "AM" : "PM";
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:${minute} ${suffix}`;
}

/** "Saturday, 16 May · 12:00 PM" — the hero/quick-info line. */
export function formatEventWhen(startIso: string, timezone: string): string {
  const date = new Date(startIso);
  if (Number.isNaN(date.getTime())) return "";
  const { weekday } = zonedParts(date, timezone);
  return `${DAYS[DAYS.findIndex((day) => day.startsWith(weekday))]}, ${formatEventDay(date, timezone)} · ${formatEventTime(date, timezone)}`;
}

/** Card date parts: "16," + "May" (existing UpcomingEventsGrid design). */
export function cardDateParts(startIso: string, timezone: string): { date: string; month: string } {
  const date = new Date(startIso);
  if (Number.isNaN(date.getTime())) return { date: "", month: "" };
  const { day, month } = zonedParts(date, timezone);
  return { date: `${Number(day)},`, month: MONTHS[Number(month) - 1].slice(0, 3) };
}

/**
 * Time-derived lifecycle of a published event at `now` (default: current time). The override
 * ("cancelled"/"postponed") always wins; without a start timestamp the event stays "upcoming".
 */
export function eventLifecycle(event: { startAt?: string | null; endAt?: string | null; lifecycleOverride?: string | null; timezone?: string | null }, now: Date = new Date()): EventLifecycle {
  if (event.lifecycleOverride === "cancelled") return "cancelled";
  if (event.lifecycleOverride === "postponed") return "postponed";
  const start = event.startAt ? new Date(event.startAt) : null;
  if (!start || Number.isNaN(start.getTime())) return "upcoming";
  if (now.getTime() < start.getTime()) return "upcoming";
  const end = event.endAt ? new Date(event.endAt) : null;
  if (end && !Number.isNaN(end.getTime())) return now.getTime() < end.getTime() ? "ongoing" : "completed";
  // No end time: the same calendar day in the event's timezone counts as ongoing, then completed.
  const startDay = zonedParts(start, event.timezone || DEFAULT_EVENT_TIMEZONE);
  const nowDay = zonedParts(now, event.timezone || DEFAULT_EVENT_TIMEZONE);
  return startDay.year === nowDay.year && startDay.month === nowDay.month && startDay.day === nowDay.day ? "ongoing" : "completed";
}

export const LIFECYCLE_LABELS: Record<EventLifecycle, string> = {
  upcoming: "Upcoming", ongoing: "Ongoing", completed: "Completed", cancelled: "Cancelled", postponed: "Postponed",
};
