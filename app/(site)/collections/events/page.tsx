import type { Metadata } from "next";
import Link from "next/link";
import OptionalImage from "@/components/ui/OptionalImage";
import { listPublishedEvents } from "@/lib/cms/events/store";
import { DEFAULT_EVENT_TIMEZONE, eventLifecycle, formatEventWhen, LIFECYCLE_LABELS } from "@/lib/cms/events/dates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Events | Study Palace Hub",
  description: "Upcoming, ongoing and past MBBS admission events and counselling sessions by Study Palace Hub.",
  alternates: { canonical: "/collections/events" },
};

const RANGES = [
  { value: "upcoming", label: "Upcoming" }, { value: "ongoing", label: "Ongoing" }, { value: "past", label: "Past" }, { value: "all", label: "All" },
] as const;

/** Public listing of PUBLISHED events. Filters: range (upcoming, ongoing, past, all), category, city. */
export default async function EventsListingPage({ searchParams }: { searchParams: Promise<{ range?: string; category?: string; city?: string }> }) {
  const params = await searchParams;
  const range = RANGES.some((item) => item.value === params.range) ? params.range! : "upcoming";
  const now = new Date();
  const all = await listPublishedEvents();
  const categories = [...new Set(all.map((item) => item.event.category).filter(Boolean))].sort();
  const cities = [...new Set(all.map((item) => item.event.city).filter(Boolean))].sort();
  const rows = all
    .map((item) => ({ ...item, lifecycle: eventLifecycle(item.event, now) }))
    .filter((item) => item.lifecycle !== "cancelled" || range === "all")
    .filter((item) => {
      if (range === "upcoming") return item.lifecycle === "upcoming" || item.lifecycle === "postponed";
      if (range === "ongoing") return item.lifecycle === "ongoing";
      if (range === "past") return item.lifecycle === "completed";
      return true;
    })
    .filter((item) => !params.category || item.event.category === params.category)
    .filter((item) => !params.city || item.event.city === params.city)
    .sort((a, b) => {
      const left = a.event.startAt ? new Date(a.event.startAt).getTime() : 0;
      const right = b.event.startAt ? new Date(b.event.startAt).getTime() : 0;
      return range === "past" ? right - left : left - right;
    });
  const href = (next: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    const merged = { range, category: params.category, city: params.city, ...next };
    for (const [key, value] of Object.entries(merged)) if (value) query.set(key, value);
    return `/collections/events?${query.toString()}`;
  };

  return <div className="min-h-screen bg-white text-slate-900">
    <header className="bg-emerald-950 px-4 pb-12 pt-28 text-white sm:px-8 sm:pt-32">
      <div className="mx-auto max-w-[1200px]">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-emerald-200">Study Palace Hub</p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Events</h1>
        <p className="mt-3 max-w-2xl text-white/85">Admission events, counselling sessions and information days for students planning to study MBBS abroad.</p>
      </div>
    </header>
    <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-8 lg:px-10">
      <nav aria-label="Event range" className="flex flex-wrap gap-2">
        {RANGES.map((item) => <Link key={item.value} href={href({ range: item.value })} aria-current={range === item.value ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm font-semibold ${range === item.value ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{item.label}</Link>)}
      </nav>
      <form method="get" className="mt-5 flex flex-wrap items-end gap-3" aria-label="Filter events">
        <input type="hidden" name="range" value={range} />
        <label className="text-xs font-semibold text-slate-700">Category<select name="category" defaultValue={params.category ?? ""} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-700">City<select name="city" defaultValue={params.city ?? ""} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="">All cities</option>{cities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Apply</button>
        {(params.category || params.city) && <Link href={href({ category: undefined, city: undefined })} className="text-sm font-semibold text-emerald-800 underline">Clear filters</Link>}
      </form>

      {rows.length === 0 ? <p className="mt-10 rounded-2xl bg-slate-50 p-8 text-center text-slate-600">No events match these filters right now. Please check back soon.</p> : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((item) => {
            const zone = item.event.timezone || DEFAULT_EVENT_TIMEZONE;
            return <li key={item.slug}>
              <Link href={`/collections/events/${item.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-emerald-300 hover:shadow-md">
                <div className="relative aspect-[16/9] bg-slate-100">
                  {item.event.featuredImage && <OptionalImage src={item.event.featuredImage} alt={item.event.featuredImageAlt || item.event.title} fill className="object-cover transition duration-500 group-hover:scale-[1.03]" sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 88px) / 2), (max-width: 1199px) calc((100vw - 128px) / 3), 357px" />}
                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">{LIFECYCLE_LABELS[item.lifecycle]}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  {item.event.category && <span className="w-fit rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">{item.event.category}</span>}
                  <h2 className="line-clamp-2 min-h-[2.8em] text-base font-semibold leading-snug text-slate-900">{item.event.title}</h2>
                  {item.event.startAt && <p className="text-xs text-slate-600">{formatEventWhen(item.event.startAt, zone)}</p>}
                  <p className="mt-auto text-xs text-slate-500">{[item.event.venueName, item.event.city].filter(Boolean).join(", ")}</p>
                </div>
              </Link>
            </li>;
          })}
        </ul>
      )}
    </main>
  </div>;
}
