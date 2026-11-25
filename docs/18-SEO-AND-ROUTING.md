# SEO AND ROUTING

[Documentation index](README.md) ? Source audit: 2026-11-21

Public route families include countries, universities, mbbs-abroad, collections/blog, collections/events and gallery/images. Metadata and sitemap readers consume published content. Slug changes can create cms_page_redirects; gallery publication updates old targets. Missing/unpublished and fallback behavior varies by module. Inspect the specific page handler before changing canonical addresses.

Canonical detail/source: [lib/seo/site-sitemap.ts](../lib/seo/site-sitemap.ts).
