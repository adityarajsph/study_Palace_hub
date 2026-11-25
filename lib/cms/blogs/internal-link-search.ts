/**
 * Internal link search service: query published website pages (universities, countries,
 * blog articles, events, galleries) for linking within Blog content.
 */

export interface PublishedPage {
  title: string;
  url: string;
  type: 'university' | 'country' | 'blog' | 'event' | 'gallery' | 'homepage';
  slug?: string;
}

/** Canonical routes for published pages: individual records live at the root URL `/{slug}` (lib/cms/root-slugs). */
function routeOf(page: PublishedPage): string {
  switch (page.type) {
    case 'homepage': return '/';
    case 'university': case 'country': case 'blog': case 'event': case 'gallery': return page.slug ? `/${page.slug}` : '';
    default: return '';
  }
}

/** Search published pages by title/keyword */
export async function searchPublishedPages(query: string, limit = 15): Promise<PublishedPage[]> {
  if (!query.trim()) return [];

  try {
    const response = await fetch('/api/admin/internal-link-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.trim(), limit }),
    });

    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Validate internal link destination */
export function safeInternalLink(url: string): boolean {
  if (!url.startsWith('/')) return false;
  if (url.startsWith('//')) return false;
  if (url.includes('\\')) return false;
  if (url.includes('javascript:')) return false;
  if (url.includes('data:')) return false;
  return true;
}
