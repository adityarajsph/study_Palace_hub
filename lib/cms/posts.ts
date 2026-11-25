import { and, asc, eq, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPageRedirects, cmsPageUniversities, cmsPages, cmsSections, cmsSeo, countries, universities } from "@/drizzle/schema";

export async function getPostForAdmin(id: string) {
  const db = getDb();
  const [page] = await db.select({
    id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, shortDescription: cmsPages.description,
    featuredImage: cmsPages.featuredImage, status: cmsPages.status, publishedAt: cmsPages.publishedAt,
    countryId: cmsPages.countryId, countryName: countries.name, countrySlug: countries.slug,
    createdAt: cmsPages.createdAt, updatedAt: cmsPages.updatedAt,
    seoTitle: cmsSeo.metaTitle, seoDescription: cmsSeo.metaDescription, seoKeywords: cmsSeo.metaKeywords,
    canonicalUrl: cmsSeo.canonicalUrl, socialImage: cmsSeo.ogImage,
  }).from(cmsPages).leftJoin(countries, eq(cmsPages.countryId, countries.id))
    .leftJoin(cmsSeo, eq(cmsSeo.pageId, cmsPages.id))
    .where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).limit(1);
  if (!page) return null;
  const [sections, linkedUniversities] = await Promise.all([
    db.select().from(cmsSections).where(eq(cmsSections.pageId, id)).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id)),
    db.select({ id: universities.id, name: universities.name, slug: universities.slug, published: universities.published })
      .from(cmsPageUniversities).innerJoin(universities, eq(cmsPageUniversities.universityId, universities.id))
      .where(eq(cmsPageUniversities.pageId, id)).orderBy(asc(cmsPageUniversities.sortOrder), asc(universities.name)),
  ]);
  const [main] = sections.filter((section) => section.sectionType === "main-content");
  const [rich] = sections.filter((section) => section.sectionType === "rich-content");
  return {
    ...page,
    mainContent: typeof main?.content.body === "string" ? main.content.body : "",
    contentDocument: rich?.content.document && typeof rich.content.document === "object" ? rich.content.document : null,
    sections: sections.filter((section) => !["main-content", "rich-content"].includes(section.sectionType)).map((section) => ({
      id: section.id, type: section.sectionType, name: section.sectionName ?? section.sectionType,
      visible: section.isVisible, content: section.content,
    })),
    universities: linkedUniversities,
  };
}

export async function listPublishedPosts() {
  const db = getDb();
  const now = new Date();
  const rows = await db.select({
    id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, shortDescription: cmsPages.description,
    featuredImage: cmsPages.featuredImage, publishedAt: cmsPages.publishedAt, updatedAt: cmsPages.updatedAt,
    countryName: countries.name, countrySlug: countries.slug,
    universityCount: sql<number>`count(${universities.id})::int`,
  }).from(cmsPages).innerJoin(countries, eq(cmsPages.countryId, countries.id))
    .leftJoin(cmsPageUniversities, eq(cmsPageUniversities.pageId, cmsPages.id))
    .leftJoin(universities, and(eq(universities.id, cmsPageUniversities.universityId), eq(universities.published, true)))
    .where(and(eq(cmsPages.contentType, "post"), eq(cmsPages.status, "published"), eq(countries.isActive, true), or(sql`${cmsPages.publishedAt} IS NULL`, lte(cmsPages.publishedAt, now))))
    .groupBy(cmsPages.id, countries.id).orderBy(sql`coalesce(${cmsPages.publishedAt}, ${cmsPages.updatedAt}) desc`, asc(cmsPages.id));
  return rows;
}

export async function getPublishedPost(slug: string) {
  const db = getDb();
  const now = new Date();
  const [post] = await db.select({
    id: cmsPages.id, title: cmsPages.title, slug: cmsPages.slug, shortDescription: cmsPages.description,
    featuredImage: cmsPages.featuredImage, publishedAt: cmsPages.publishedAt, updatedAt: cmsPages.updatedAt,
    countryId: countries.id, countryName: countries.name, countrySlug: countries.slug,
    seoTitle: cmsSeo.metaTitle, seoDescription: cmsSeo.metaDescription, seoKeywords: cmsSeo.metaKeywords,
    canonicalUrl: cmsSeo.canonicalUrl, socialImage: cmsSeo.ogImage,
  }).from(cmsPages).innerJoin(countries, eq(cmsPages.countryId, countries.id))
    .leftJoin(cmsSeo, eq(cmsSeo.pageId, cmsPages.id))
    .where(and(eq(cmsPages.contentType, "post"), eq(cmsPages.status, "published"), eq(cmsPages.slug, slug), eq(countries.isActive, true), or(sql`${cmsPages.publishedAt} IS NULL`, lte(cmsPages.publishedAt, now)))).limit(1);
  if (!post) return null;
  const [sections, linkedUniversities] = await Promise.all([
    db.select().from(cmsSections).where(and(eq(cmsSections.pageId, post.id), eq(cmsSections.isVisible, true))).orderBy(asc(cmsSections.sortOrder), asc(cmsSections.id)),
    db.select({ id: universities.id, name: universities.name, slug: universities.slug, description: universities.description, featuredImage: universities.featuredImage, city: universities.city, universityType: universities.universityType })
      .from(cmsPageUniversities).innerJoin(universities, eq(cmsPageUniversities.universityId, universities.id))
      .where(and(eq(cmsPageUniversities.pageId, post.id), eq(universities.published, true))).orderBy(asc(cmsPageUniversities.sortOrder), asc(universities.name)),
  ]);
  const [main] = sections.filter((section) => section.sectionType === "main-content");
  const [rich] = sections.filter((section) => section.sectionType === "rich-content");
  return {
    ...post,
    mainContent: typeof main?.content.body === "string" ? main.content.body : "",
    contentDocument: rich?.content.document && typeof rich.content.document === "object" ? rich.content.document : null,
    sections: sections.filter((section) => !["main-content", "rich-content"].includes(section.sectionType)),
    universities: linkedUniversities,
  };
}

export async function getPublishedUniversityInPost(postSlug: string, universitySlug: string) {
  const now = new Date();
  const [row] = await getDb().select({
    postId: cmsPages.id, postTitle: cmsPages.title, postSlug: cmsPages.slug, countryId: countries.id,
    countryName: countries.name, countrySlug: countries.slug, postSeoTitle: cmsSeo.metaTitle,
    postSeoDescription: cmsSeo.metaDescription, postSocialImage: cmsSeo.ogImage,
    universityId: universities.id, universityName: universities.name, universitySlug: universities.slug,
    universityDescription: universities.description, universityFeaturedImage: universities.featuredImage,
    universityCity: universities.city, universityType: universities.universityType, universityWebsite: universities.website,
    tuitionFee: universities.tuitionFee, universitySeoTitle: universities.seoTitle, universitySeoDescription: universities.seoDescription,
  }).from(cmsPageUniversities)
    .innerJoin(cmsPages, eq(cmsPages.id, cmsPageUniversities.pageId))
    .innerJoin(countries, eq(countries.id, cmsPages.countryId))
    .innerJoin(universities, eq(universities.id, cmsPageUniversities.universityId))
    .leftJoin(cmsSeo, eq(cmsSeo.pageId, cmsPages.id))
    .where(and(
      eq(cmsPages.contentType, "post"), eq(cmsPages.status, "published"), eq(cmsPages.slug, postSlug),
      eq(countries.isActive, true), eq(universities.slug, universitySlug), eq(universities.published, true),
      or(sql`${cmsPages.publishedAt} IS NULL`, lte(cmsPages.publishedAt, now)),
    )).limit(1);
  return row ?? null;
}

export async function getCmsRedirect(oldPath: string) {
  const [row] = await getDb().select({ newPath: cmsPageRedirects.newPath }).from(cmsPageRedirects)
    .where(eq(cmsPageRedirects.oldPath, oldPath)).limit(1);
  return row?.newPath ?? null;
}

export async function resolveCmsRedirectPath(oldPath: string) {
  const visited = new Set([oldPath]);
  let current = oldPath;
  for (let hop = 0; hop < 5; hop += 1) {
    const next = await getCmsRedirect(current);
    if (!next || visited.has(next)) return next ?? current;
    visited.add(next);
    current = next;
  }
  return current;
}
