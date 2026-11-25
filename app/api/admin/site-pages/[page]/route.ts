import { revalidatePath } from "next/cache";
import { apiError } from "@/lib/cms/auth";
import { createCmsDocumentHandlers } from "@/lib/cms/homepage/store";
import { PLACEHOLDER_MARK, SITE_PAGES, sitePage, sitePageComponents, sitePageSlug } from "@/lib/cms/site-pages/registry";

/**
 * Website Pages CMS API: /api/admin/site-pages/<page key> (keys in lib/cms/site-pages/registry.ts).
 * Same contract and safeguards as /api/admin/homepage (permission `cms.pages.write`, Origin/CSRF
 * check, strict per-component validation, advisory lock, `expectedVersion` concurrency, Media
 * Library reference check, atomic publish, audit log `site_page.*`). Publishing or unpublishing
 * revalidates the page route and its dependent routes; drafts never change the public page. A page
 * that still contains "[TO BE PROVIDED: …]" placeholder text cannot be published.
 */
export const runtime = "nodejs";

// Immutable per-page handler table, built once from the registry (no mutable module state).
const HANDLERS = new Map(SITE_PAGES.map((page) => [page.key, createCmsDocumentHandlers({
  slug: sitePageSlug(page.key),
  title: page.title,
  noun: "site_page",
  label: "page",
  entityType: "cms_site_page",
  components: sitePageComponents(page),
  maxSections: 40,
  // Placeholder text ("[TO BE PROVIDED: …]") may be saved in drafts but never published.
  refineSections: (sections, addIssue, action) => {
    if (page.key === "upcoming-events") {
      const eventIds = new Set<string>();
      const register = (event: Record<string, unknown>) => {
        if (typeof event._id !== "string") return;
        if (eventIds.has(event._id)) addIssue("Each shared event must have a unique stable ID");
        eventIds.add(event._id);
      };
      const upcoming = sections.find((section) => section.type === "upcoming-events");
      if (Array.isArray(upcoming?.data.events)) for (const event of upcoming.data.events) if (event && typeof event === "object") register(event as Record<string, unknown>);
      const previous = sections.find((section) => section.type === "previous-events");
      if (Array.isArray(previous?.data.groups)) for (const group of previous.data.groups) {
        if (group && typeof group === "object" && Array.isArray((group as Record<string, unknown>).events)) {
          for (const event of (group as { events: unknown[] }).events) if (event && typeof event === "object") register(event as Record<string, unknown>);
        }
      }
    }
    if (action === "publish" && page.key === "upcoming-events") {
      const upcoming = sections.find((section) => section.type === "upcoming-events");
      const events = Array.isArray(upcoming?.data.events) ? upcoming.data.events as Array<Record<string, unknown>> : [];
      events.forEach((event, index) => {
        if (event.archived === true) return;
        const position = `Upcoming event ${index + 1}`;
        const date = typeof event.date === "string" ? event.date.trim() : "";
        const month = typeof event.month === "string" ? event.month.trim() : "";
        const time = typeof event.time === "string" ? event.time.trim() : "";
        if (!date || !/^[A-Za-z0-9][A-Za-z0-9\s,./-]{0,39}$/.test(date)) addIssue(`${position}: enter a valid day/date without inventing a year`);
        if (!month || !/^[A-Za-z .'-]{2,24}$/.test(month)) addIssue(`${position}: enter a valid month`);
        if (!time || time.length > 80 || !/\d/.test(time) || !/(?:AM|PM|\d{1,2}:\d{2})/i.test(time)) addIssue(`${position}: enter a time such as 12:00 PM ONWARDS`);
        for (const key of ["city", "venue", "address"]) if (typeof event[key] !== "string" || !String(event[key]).trim()) addIssue(`${position}: ${key} is required`);
      });
      const previous = sections.find((section) => section.type === "previous-events");
      const groups = Array.isArray(previous?.data.groups) ? previous.data.groups as Array<Record<string, unknown>> : [];
      groups.forEach((group, groupIndex) => {
        const pastEvents = Array.isArray(group.events) ? group.events as Array<Record<string, unknown>> : [];
        if (pastEvents.some((event) => event.archived !== true) && !/^\d{4}$/.test(typeof group.year === "string" ? group.year.trim() : "")) addIssue(`Previous event group ${groupIndex + 1}: enter a four-digit year`);
        pastEvents.forEach((event, eventIndex) => {
          if (event.archived === true) return;
          const position = `Previous event ${eventIndex + 1} in group ${groupIndex + 1}`;
          const date = typeof event.date === "string" ? event.date.trim() : "";
          if (!date || !/^[A-Za-z0-9][A-Za-z0-9\s,./-]{0,39}$/.test(date)) addIssue(`${position}: enter a valid date; the group year remains separate`);
          for (const key of ["city", "venue", "address"]) if (typeof event[key] !== "string" || !String(event[key]).trim()) addIssue(`${position}: ${key} is required`);
        });
      });
    }
    if (action !== "publish") return;
    if (sections.some((section) => section.visible && JSON.stringify(section.data).includes(PLACEHOLDER_MARK))) {
      addIssue(`Replace every ${PLACEHOLDER_MARK}: …] placeholder with approved wording before publishing`);
    }
  },
  revalidate: () => {
    revalidatePath(page.route);
    for (const [path, type] of page.revalidate ?? []) revalidatePath(path, type);
  },
})]));

type Context = { params: Promise<{ page: string }> };

export async function GET(request: Request, context: Context) {
  const { page } = await context.params;
  const handlers = sitePage(page) ? HANDLERS.get(page) : undefined;
  return handlers ? handlers.GET(request) : apiError("Page not found", 404);
}

export async function PUT(request: Request, context: Context) {
  const { page } = await context.params;
  const handlers = sitePage(page) ? HANDLERS.get(page) : undefined;
  return handlers ? handlers.PUT(request) : apiError("Page not found", 404);
}
