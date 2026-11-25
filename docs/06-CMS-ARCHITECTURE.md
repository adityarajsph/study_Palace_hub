# CMS ARCHITECTURE

[Documentation index](README.md) ? Source audit: 2026-11-21

Generic pages use cms_pages, sections, SEO and versions. Blogs, events and albums have separate draft/published models. Media is immediate and leads have no publication lifecycle. Unpublish can restore built-in website-page fallback content, whereas albums leave public listings. The linked operation matrix preserves these differences.

Canonical detail/source: [CMS_WORKFLOW.md](../CMS_WORKFLOW.md).
