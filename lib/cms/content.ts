import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsContent, cmsPageOverrides } from "@/drizzle/schema";
import type { ContentType, Entry, Section } from "@/types/types";
import { countryEntryDataSchema, countrySectionsSchema, isSafeCountryImage } from "@/lib/cms/validation";

/** `{ [sectionType]: { [field]: string | string[] } }` */
export type PageOverrides = Record<string, Record<string, unknown>>;

/**
 * Public-site readers. They never throw: if the database is missing or not
 * migrated yet, pages fall back to the built-in (code-defined) content, so the
 * public site keeps working without the CMS.
 */
export async function getPageOverrides(type: ContentType, slug: string): Promise<PageOverrides> {
  try {
    const [row] = await getDb()
      .select({ data: cmsPageOverrides.data })
      .from(cmsPageOverrides)
      .where(and(eq(cmsPageOverrides.type, type), eq(cmsPageOverrides.slug, slug)))
      .limit(1);
    return row?.data ?? {};
  } catch (error) {
    console.error("getPageOverrides failed", error instanceof Error ? error.message : error);
    return {};
  }
}

export async function getPublishedEntry(type: ContentType, slug: string): Promise<Entry | null> {
  try {
    const [row] = await getDb()
      .select()
      .from(cmsContent)
      .where(and(eq(cmsContent.type, type), eq(cmsContent.slug, slug), eq(cmsContent.status, "published")))
      .limit(1);
    if (!row) return null;
    let data = row.data;
    if (type === "countries") {
      const parsed = countryEntryDataSchema.safeParse(row.data);
      if (!parsed.success) {
        console.error("getPublishedEntry rejected malformed country content", { slug });
        return null;
      }
      data = parsed.data;
    }
    return {
      id: row.id,
      type: row.type as ContentType,
      slug: row.slug,
      title: row.title,
      status: "published",
      sortOrder: row.sortOrder,
      data,
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch (error) {
    console.error("getPublishedEntry failed", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Sections of a composed entry (`data.sections`), or []. */
export function entrySections(entry: Pick<Entry, "data">, type?: ContentType): Section[] {
  if (type === "countries") {
    const parsed = countrySectionsSchema.safeParse(entry.data.sections ?? []);
    return parsed.success ? parsed.data : [];
  }
  if (!Array.isArray(entry.data.sections)) return [];
  return entry.data.sections.filter((section): section is Section =>
    typeof section === "object" && section !== null &&
    typeof (section as Section).id === "string" && typeof (section as Section).type === "string" &&
    typeof (section as Section).label === "string" && typeof (section as Section).visible === "boolean" &&
    typeof (section as Section).data === "object" && (section as Section).data !== null,
  );
}

/** What listings (Countries page, navbar dropdown) need from a published entry. */
export type PublishedSummary = {
  slug: string;
  title: string;
  description: string;
  /** safe image path/URL for cards, or null (caller picks a fallback) */
  image: string | null;
  /** 2-letter ISO code for the navbar flag, or null */
  flagCode: string | null;
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** Only local paths or https URLs: the value is admin-typed and ends up in <Image src>. */
const safeImage = (value: string | null): string | null =>
  value && isSafeCountryImage(value) ? value : null;

export async function listPublished(type: ContentType): Promise<PublishedSummary[]> {
  try {
    const rows = await getDb()
      .select({ slug: cmsContent.slug, title: cmsContent.title, data: cmsContent.data, sortOrder: cmsContent.sortOrder, createdAt: cmsContent.createdAt, id: cmsContent.id })
      .from(cmsContent)
      .where(and(eq(cmsContent.type, type), eq(cmsContent.status, "published")))
      .orderBy(asc(cmsContent.sortOrder), asc(cmsContent.createdAt), asc(cmsContent.id));
    return rows.flatMap((row) => {
      let data = row.data;
      if (type === "countries") {
        const parsed = countryEntryDataSchema.safeParse(row.data);
        if (!parsed.success) {
          console.error("listPublished skipped malformed country content", { slug: row.slug });
          return [];
        }
        data = parsed.data;
      }
      const flag = text(data.flagCode)?.toLowerCase() ?? null;
      return [{
        slug: row.slug,
        title: row.title,
        description: text(data.description) ?? "",
        image: safeImage(text(data.cardImage)) ?? safeImage(text(data.heroImage)),
        flagCode: flag && /^[a-z]{2}$/.test(flag) ? flag : null,
      }];
    });
  } catch (error) {
    console.error("listPublished failed", error instanceof Error ? error.message : error);
    return [];
  }
}
