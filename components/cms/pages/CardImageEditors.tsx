"use client";

/**
 * Card image editing for the Total Countries inspector. Country card images (Countries carousel) and University card
 * logos (University cards) are edited here and saved to the existing Country / University records through their
 * existing admin APIs (Countries & Universities permissions). Choosing an image updates the live preview at once;
 * "Save image" writes the record. Save Draft and Publish of the page never change these records.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import MediaPicker from "@/components/cms/records/MediaPicker";
import { FALLBACK_COUNTRY_IMAGE, type CardImageEdits, type ImageOverride } from "@/lib/cms/site-pages/countries";
import { size } from "@/lib/cms/image-guidance";

type ImageKind = keyof CardImageEdits;
export type CardImageEditState = {
  /** Unsaved choices over saved ones: what the preview and the rows show. */
  edits: CardImageEdits;
  pending: CardImageEdits;
  canWrite: Record<ImageKind, boolean>;
  choose: (kind: ImageKind, id: string, override: ImageOverride) => void;
  discard: (kind: ImageKind, id: string) => void;
  markSaved: (kind: ImageKind, id: string, override: ImageOverride) => void;
};
export const CardImageContext = createContext<CardImageEditState | null>(null);

const EMPTY: CardImageEdits = { countries: {}, universities: {} };
const without = (map: Record<string, ImageOverride>, id: string) => {
  const next = { ...map };
  delete next[id];
  return next;
};

/** Edit state for the Total Countries editor; permissions only decide which controls are enabled (the APIs check again). */
export function useCardImageEditState(enabled: boolean): CardImageEditState | null {
  const [saved, setSaved] = useState<CardImageEdits>(EMPTY);
  const [pending, setPending] = useState<CardImageEdits>(EMPTY);
  const [permissions, setPermissions] = useState<string[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/api/admin/me", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (!cancelled) setPermissions(Array.isArray(payload?.data?.permissions) ? payload.data.permissions : []); })
      .catch(() => { if (!cancelled) setPermissions([]); });
    return () => { cancelled = true; };
  }, [enabled]);
  const choose = useCallback((kind: ImageKind, id: string, override: ImageOverride) => setPending((current) => ({ ...current, [kind]: { ...current[kind], [id]: override } })), []);
  const discard = useCallback((kind: ImageKind, id: string) => setPending((current) => ({ ...current, [kind]: without(current[kind], id) })), []);
  const markSaved = useCallback((kind: ImageKind, id: string, override: ImageOverride) => {
    setSaved((current) => ({ ...current, [kind]: { ...current[kind], [id]: override } }));
    setPending((current) => ({ ...current, [kind]: without(current[kind], id) }));
  }, []);
  const edits = useMemo<CardImageEdits>(() => ({
    countries: { ...saved.countries, ...pending.countries },
    universities: { ...saved.universities, ...pending.universities },
  }), [saved, pending]);
  if (!enabled) return null;
  const has = (permission: string) => permissions?.includes(permission) ?? false;
  return { edits, pending, canWrite: { countries: has("cms.countries.write"), universities: has("cms.universities.write") }, choose, discard, markSaved };
}

const button = "rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primary = "rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50";

function Thumb({ src, empty }: { src: string | null; empty: string }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element -- small editor-only thumbnail of a stored image path
    ? <img src={src} alt="" className="h-12 w-16 shrink-0 rounded object-cover" />
    : <span className="grid h-12 w-16 shrink-0 place-items-center rounded bg-slate-100 text-center text-[9px] leading-3 text-slate-500">{empty}</span>;
}

function useSaveImage() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Record<string, string>>({});
  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setError((current) => ({ ...current, [key]: "" }));
    try { await action(); }
    catch (cause) { setError((current) => ({ ...current, [key]: cause instanceof Error ? cause.message : "Unable to save the image" })); }
    finally { setBusy(null); }
  };
  return { busy, error, run };
}

const mediaFolder = "/pages/countries/";
const readError = async (response: Response, fallback: string) => {
  const payload = await response.json().catch(() => null);
  return payload?.error?.message ?? fallback;
};

type CountryRow = { id: string; name: string; slug: string; countryCode: string | null; flag: string | null; description: string | null; shortDescription: string | null; featuredImage: string | null; isActive: boolean; sortOrder: number; seoTitle: string | null; seoDescription: string | null };

/** Countries carousel: one image per active Country (the same image field as Countries management). */
export function CountryCardImages() {
  const state = useContext(CardImageContext);
  const [rows, setRows] = useState<CountryRow[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const { busy, error, run } = useSaveImage();
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/countries?status=active&pageSize=100&sort=order", { cache: "no-store" })
      .then(async (response) => { const payload = await response.json().catch(() => null); if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load countries"); return payload; })
      .then((payload) => { if (!cancelled) setRows(payload.data as CountryRow[]); })
      .catch((cause) => { if (!cancelled) setLoadError(cause instanceof Error ? cause.message : "Unable to load countries"); });
    return () => { cancelled = true; };
  }, []);
  if (!state) return null;
  const { edits, pending, canWrite, choose, discard, markSaved } = state;

  const save = (row: CountryRow) => {
    const override = pending.countries[row.id];
    if (!override) return;
    void run(`countries:${row.id}`, async () => {
      // Re-read the record so the update keeps every other field as it is now (the API replaces the whole record).
      const listed = await fetch(`/api/admin/countries?q=${encodeURIComponent(row.slug)}&status=all&pageSize=10`, { cache: "no-store" });
      if (!listed.ok) throw new Error(await readError(listed, "Unable to read the country"));
      const fresh = ((await listed.json()).data as CountryRow[] | undefined)?.find((item) => item.id === row.id);
      if (!fresh) throw new Error("This country no longer exists");
      const response = await fetch(`/api/admin/countries/${row.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fresh.name, slug: fresh.slug, countryCode: fresh.countryCode ?? "", flag: fresh.flag ?? "",
          description: fresh.description ?? "", shortDescription: fresh.shortDescription ?? "", featuredImage: override.record ?? "",
          isActive: fresh.isActive, sortOrder: fresh.sortOrder, seoTitle: fresh.seoTitle ?? "", seoDescription: fresh.seoDescription ?? "",
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "Unable to save the country image"));
      markSaved("countries", row.id, override);
    });
  };

  return <section data-testid="country-card-images" className="space-y-3 border-t border-slate-200 pt-4">
    <div>
      <p className="text-xs font-semibold text-slate-700">Country card images</p>
      <p className="mt-1 text-[11px] leading-4 text-slate-500">Each country’s card image comes from its Countries record. “Save image” updates that record immediately; Save Draft and Publish do not change it. The same image is the banner at the top of the country’s own page.</p>
      {!canWrite.countries && <p className="mt-1 text-[11px] font-semibold text-amber-800">You need Countries management permission to change card images.</p>}
    </div>
    {loadError && <p role="alert" className="text-xs text-rose-700">{loadError}</p>}
    {!rows && !loadError && <p className="text-xs text-slate-500">Loading countries…</p>}
    <ul className="space-y-2">{rows?.map((row) => {
      const override = edits.countries[row.id];
      const isPending = Boolean(pending.countries[row.id]);
      const record = override ? override.record : row.featuredImage;
      const display = override ? override.display : (row.featuredImage ?? FALLBACK_COUNTRY_IMAGE);
      const key = `countries:${row.id}`;
      return <li key={row.id} data-country-card={row.slug} className="space-y-2 rounded-lg border border-slate-200 p-2">
        <div className="flex items-center gap-3">
          <Thumb src={display} empty="Default" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-800">{row.name}</p>
            <p className="text-[10px] text-slate-500">{isPending ? <span className="font-semibold text-amber-800">Unsaved image change</span> : record ? "Own image" : "No image: shows the default building photo"}</p>
          </div>
        </div>
        <MediaPicker label={`Card image for ${row.name}`} recommended={size(1600, 810)} value={record ?? ""} folder={mediaFolder} onChange={(url) => url ? choose("countries", row.id, { record: url, display: url }) : choose("countries", row.id, { record: null, display: FALLBACK_COUNTRY_IMAGE })} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={!canWrite.countries || !isPending || busy === key} onClick={() => save(row)} className={primary}>{busy === key ? "Saving…" : "Save image"}</button>
          <button type="button" disabled={!isPending || busy === key} onClick={() => discard("countries", row.id)} className={button}>Discard</button>
          <button type="button" disabled={!canWrite.countries || busy === key || (record === null && !isPending)} onClick={() => choose("countries", row.id, { record: null, display: FALLBACK_COUNTRY_IMAGE })} className={button}>Remove image</button>
        </div>
        {error[key] && <p role="alert" className="text-[11px] text-rose-700">{error[key]}</p>}
      </li>;
    })}</ul>
  </section>;
}

type UniversityRow = { id: string; name: string; slug: string; countryId: string; description: string | null; featuredImage: string | null; logo: string | null; establishedYear: number | null; universityType: string | null; city: string | null; website: string | null; tuitionFee: number | null; published: boolean; sortOrder: number; seoTitle: string | null; seoDescription: string | null };
type CountryOption = { id: string; name: string; slug: string; isActive: boolean };
const PAGE_SIZE = 10;

/** University cards: the card logo of one University (its own `logo` field; the card falls back to its featured image). */
export function UniversityCardImages() {
  const state = useContext(CardImageContext);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [chosenCountryId, setCountryId] = useState("");
  // Russia first (the country the public Top Universities block shows); otherwise the first country in the list.
  const countryId = chosenCountryId || (countries.find((country) => country.slug === "mbbs-in-russia") ?? countries[0])?.id || "";
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<UniversityRow[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const { busy, error, run } = useSaveImage();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    let cancelled = false;
    // The first request has no country yet; its response also carries the country list for the dropdown.
    const params = new URLSearchParams({ q: search, page: String(page), pageSize: String(PAGE_SIZE), status: "all", sort: "order" });
    if (countryId) params.set("countryId", countryId);
    fetch(`/api/admin/universities?${params}`, { cache: "no-store" })
      .then(async (response) => { const payload = await response.json().catch(() => null); if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load universities"); return payload; })
      .then((payload) => {
        if (cancelled) return;
        setRows(payload.data as UniversityRow[]);
        setTotal(payload.pagination?.total ?? 0);
        setLoadError("");
        if (Array.isArray(payload.countries)) setCountries((current) => current.length ? current : payload.countries as CountryOption[]);
      })
      .catch((cause) => { if (!cancelled) setLoadError(cause instanceof Error ? cause.message : "Unable to load universities"); });
    return () => { cancelled = true; };
  }, [countryId, search, page]);
  if (!state) return null;
  const { edits, pending, canWrite, choose, discard, markSaved } = state;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const save = (row: UniversityRow) => {
    const override = pending.universities[row.id];
    if (!override) return;
    void run(`universities:${row.id}`, async () => {
      // Re-read the full record: the API replaces every field, so the other fields must be sent back unchanged.
      const current = await fetch(`/api/admin/universities/${row.id}`, { cache: "no-store" });
      if (!current.ok) throw new Error(await readError(current, "Unable to read the university"));
      const fresh = (await current.json()).data as UniversityRow;
      const response = await fetch(`/api/admin/universities/${row.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fresh.name, slug: fresh.slug, countryId: fresh.countryId, description: fresh.description ?? "",
          featuredImage: fresh.featuredImage ?? "", logo: override.record ?? "", establishedYear: fresh.establishedYear ?? null,
          universityType: fresh.universityType ?? "", city: fresh.city ?? "", website: fresh.website ?? "",
          tuitionFee: fresh.tuitionFee ?? null, published: fresh.published, sortOrder: fresh.sortOrder,
          seoTitle: fresh.seoTitle ?? "", seoDescription: fresh.seoDescription ?? "",
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "Unable to save the university logo"));
      markSaved("universities", row.id, override);
    });
  };

  return <section data-testid="university-card-images" className="space-y-3 border-t border-slate-200 pt-4">
    <div>
      <p className="text-xs font-semibold text-slate-700">University card logos</p>
      <p className="mt-1 text-[11px] leading-4 text-slate-500">Choose a country, then a university. “Save image” updates that University record immediately; Save Draft and Publish do not change it. A university without a logo keeps its featured image on the card.</p>
      <p className="mt-1 text-[11px] leading-4 text-slate-500">The public Top Universities block lists Russia’s published universities, so only those cards appear in this preview.</p>
      {!canWrite.universities && <p className="mt-1 text-[11px] font-semibold text-amber-800">You need Universities management permission to change card logos.</p>}
    </div>
    <label className="block"><span className="text-xs font-semibold text-slate-600">Country</span>
      <select value={countryId} onChange={(event) => { setCountryId(event.target.value); setPage(1); }} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
        {countries.map((country) => <option key={country.id} value={country.id}>{country.name}{country.isActive ? "" : " (inactive)"}</option>)}
      </select>
    </label>
    <label className="block"><span className="text-xs font-semibold text-slate-600">Search universities</span>
      <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Name, slug or city" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
    </label>
    {loadError && <p role="alert" className="text-xs text-rose-700">{loadError}</p>}
    {rows && rows.length === 0 && !loadError && <p className="text-xs text-slate-500">No universities match.</p>}
    <ul className="space-y-2">{rows?.map((row) => {
      const override = edits.universities[row.id];
      const isPending = Boolean(pending.universities[row.id]);
      const record = override ? override.record : row.logo;
      const display = override ? override.display : (row.logo || row.featuredImage);
      const key = `universities:${row.id}`;
      return <li key={row.id} data-university-card={row.slug} className="space-y-2 rounded-lg border border-slate-200 p-2">
        <div className="flex items-center gap-3">
          <Thumb src={display} empty="No logo" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-800">{row.name}</p>
            <p className="text-[10px] text-slate-500">{isPending ? <span className="font-semibold text-amber-800">Unsaved logo change</span> : record ? "Own logo" : row.featuredImage ? "Uses its featured image" : "No logo or featured image"}{row.published ? "" : " · not published"}</p>
          </div>
        </div>
        <MediaPicker label={`Logo for ${row.name}`} recommended={size(96, 96)} value={record ?? ""} folder={mediaFolder} onChange={(url) => url ? choose("universities", row.id, { record: url, display: url }) : choose("universities", row.id, { record: null, display: row.featuredImage })} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={!canWrite.universities || !isPending || busy === key} onClick={() => save(row)} className={primary}>{busy === key ? "Saving…" : "Save image"}</button>
          <button type="button" disabled={!isPending || busy === key} onClick={() => discard("universities", row.id)} className={button}>Discard</button>
          <button type="button" disabled={!canWrite.universities || busy === key || (record === null && !isPending)} onClick={() => choose("universities", row.id, { record: null, display: row.featuredImage })} className={button}>Remove logo</button>
        </div>
        {error[key] && <p role="alert" className="text-[11px] text-rose-700">{error[key]}</p>}
      </li>;
    })}</ul>
    {total > PAGE_SIZE && <div className="flex items-center justify-between text-xs text-slate-600">
      <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className={button}>Previous</button>
      <span>Page {page} of {pages} · {total} universities</span>
      <button type="button" disabled={page >= pages} onClick={() => setPage((current) => current + 1)} className={button}>Next</button>
    </div>}
  </section>;
}
