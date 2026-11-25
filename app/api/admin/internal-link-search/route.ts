/**
 * Internal link search endpoint: find published pages by title.
 * Returns universities, countries, blog articles, events and Gallery albums at their canonical root-level URL
 * `/{slug}` (lib/cms/root-slugs); a record whose slug is shared with another record gets its previous address.
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/drizzle';
import { universities, countries, cmsBlogPosts, cmsEvents, cmsGalleryAlbums } from '@/drizzle/schema';
import { ambiguousRootSlugs } from '@/lib/cms/root-slugs/registry';
import { publicPathFor } from '@/lib/cms/root-slugs/rules';
import { ilike, and, eq } from 'drizzle-orm';
import { authorizeAdmin, apiError } from '@/lib/cms/auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: 'cms.posts.read' });
  if (denied) return denied;

  try {
    const { query, limit = 15 } = await request.json();
    if (!query || typeof query !== 'string') {
      return NextResponse.json([]);
    }

    const searchTerm = `%${query.trim()}%`;
    const results: Array<{ title: string; url: string; type: string; slug: string }> = [];
    const db = getDb();
    const ambiguous = await ambiguousRootSlugs();

    // Search universities
    try {
      const unis = await db
        .select({ name: universities.name, slug: universities.slug })
        .from(universities)
        .where(and(ilike(universities.name, searchTerm), eq(universities.published, true)))
        .limit(Math.ceil(limit / 5));
      results.push(...unis.map((u) => ({ title: u.name, url: publicPathFor('university', u.slug, ambiguous), type: 'university', slug: u.slug })));
    } catch {}

    // Search countries
    try {
      const ctries = await db
        .select({ name: countries.name, slug: countries.slug })
        .from(countries)
        .where(and(ilike(countries.name, searchTerm), eq(countries.isActive, true)))
        .limit(Math.ceil(limit / 5));
      results.push(...ctries.map((c) => ({ title: c.name, url: publicPathFor('country', c.slug, ambiguous), type: 'country', slug: c.slug })));
    } catch {}

    // Search blog articles
    try {
      const blogPosts = await db
        .select({ title: cmsBlogPosts.title, slug: cmsBlogPosts.slug })
        .from(cmsBlogPosts)
        .where(and(ilike(cmsBlogPosts.title, searchTerm), eq(cmsBlogPosts.status, 'published')))
        .limit(Math.ceil(limit / 5));
      results.push(...blogPosts.map((b) => ({ title: b.title, url: publicPathFor('blog', b.slug, ambiguous), type: 'blog', slug: b.slug })));
    } catch {}

    // Search events
    try {
      const eventList = await db
        .select({ title: cmsEvents.title, slug: cmsEvents.slug })
        .from(cmsEvents)
        .where(and(ilike(cmsEvents.title, searchTerm), eq(cmsEvents.status, 'published')))
        .limit(Math.ceil(limit / 5));
      results.push(...eventList.map((e) => ({ title: e.title, url: publicPathFor('event', e.slug, ambiguous), type: 'event', slug: e.slug })));
    } catch {}

    // Search Gallery albums
    try {
      const albums = await db
        .select({ title: cmsGalleryAlbums.title, slug: cmsGalleryAlbums.slug })
        .from(cmsGalleryAlbums)
        .where(and(ilike(cmsGalleryAlbums.title, searchTerm), eq(cmsGalleryAlbums.status, 'published')))
        .limit(Math.ceil(limit / 5));
      results.push(...albums.map((a) => ({ title: a.title, url: publicPathFor('gallery-album', a.slug, ambiguous), type: 'gallery', slug: a.slug })));
    } catch {}

    // Add homepage
    if ('home'.includes(query.toLowerCase()) || 'study palace'.includes(query.toLowerCase())) {
      results.unshift({ title: 'Home', url: '/', type: 'homepage', slug: '' });
    }

    // Remove duplicates and limit
    const unique = Array.from(new Map(results.map(r => [r.url, r])).values()).slice(0, limit);
    return NextResponse.json(unique);
  } catch (error) {
    return apiError('Search failed', 500);
  }
}
