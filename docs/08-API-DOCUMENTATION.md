# API DOCUMENTATION

[Documentation index](README.md) ? Source audit: 2026-11-21

The canonical API map and existing OpenAPI registry provide endpoint purposes, permissions, validation, status codes and examples. The route export inventory below is extracted from current handlers. Registry descriptions remain documentation evidence, not fresh HTTP verification. Use Swagger only on the isolated test server for mutations.

Canonical detail/source: [API_MAP.md](../API_MAP.md).

Static function-export inventory: 113 operations (not a runtime test).

| Method | Route | Source |
|---|---|---|
| GET | /api/admin/blog-redirects | [handler](../app/api/admin/blog-redirects/route.ts) |
| POST | /api/admin/blog-redirects | [handler](../app/api/admin/blog-redirects/route.ts) |
| DELETE | /api/admin/blog-redirects | [handler](../app/api/admin/blog-redirects/route.ts) |
| GET | /api/admin/blog-team | [handler](../app/api/admin/blog-team/route.ts) |
| GET | /api/admin/blog-templates | [handler](../app/api/admin/blog-templates/route.ts) |
| POST | /api/admin/blog-templates | [handler](../app/api/admin/blog-templates/route.ts) |
| DELETE | /api/admin/blog-templates/[id] | [handler](../app/api/admin/blog-templates/[id]/route.ts) |
| PUT | /api/admin/blog-templates/[id] | [handler](../app/api/admin/blog-templates/[id]/route.ts) |
| GET | /api/admin/blogs/import-legacy | [handler](../app/api/admin/blogs/import-legacy/route.ts) |
| POST | /api/admin/blogs/import-legacy | [handler](../app/api/admin/blogs/import-legacy/route.ts) |
| GET | /api/admin/blogs/listing | [handler](../app/api/admin/blogs/listing/route.ts) |
| POST | /api/admin/blogs/permanent-delete | [handler](../app/api/admin/blogs/permanent-delete/route.ts) |
| GET | /api/admin/blogs | [handler](../app/api/admin/blogs/route.ts) |
| POST | /api/admin/blogs | [handler](../app/api/admin/blogs/route.ts) |
| POST | /api/admin/blogs/[id]/archive | [handler](../app/api/admin/blogs/[id]/archive/route.ts) |
| POST | /api/admin/blogs/[id]/duplicate | [handler](../app/api/admin/blogs/[id]/duplicate/route.ts) |
| POST | /api/admin/blogs/[id]/publish | [handler](../app/api/admin/blogs/[id]/publish/route.ts) |
| GET | /api/admin/blogs/[id] | [handler](../app/api/admin/blogs/[id]/route.ts) |
| PUT | /api/admin/blogs/[id] | [handler](../app/api/admin/blogs/[id]/route.ts) |
| DELETE | /api/admin/blogs/[id] | [handler](../app/api/admin/blogs/[id]/route.ts) |
| POST | /api/admin/blogs/[id]/unpublish | [handler](../app/api/admin/blogs/[id]/unpublish/route.ts) |
| GET | /api/admin/blogs/[id]/versions | [handler](../app/api/admin/blogs/[id]/versions/route.ts) |
| POST | /api/admin/blogs/[id]/workflow | [handler](../app/api/admin/blogs/[id]/workflow/route.ts) |
| GET | /api/admin/component-templates | [handler](../app/api/admin/component-templates/route.ts) |
| POST | /api/admin/component-templates | [handler](../app/api/admin/component-templates/route.ts) |
| DELETE | /api/admin/component-templates/[id] | [handler](../app/api/admin/component-templates/[id]/route.ts) |
| GET | /api/admin/content | [handler](../app/api/admin/content/route.ts) |
| POST | /api/admin/content | [handler](../app/api/admin/content/route.ts) |
| PATCH | /api/admin/content/[id] | [handler](../app/api/admin/content/[id]/route.ts) |
| DELETE | /api/admin/content/[id] | [handler](../app/api/admin/content/[id]/route.ts) |
| PATCH | /api/admin/content/[id]/top | [handler](../app/api/admin/content/[id]/top/route.ts) |
| GET | /api/admin/countries | [handler](../app/api/admin/countries/route.ts) |
| POST | /api/admin/countries | [handler](../app/api/admin/countries/route.ts) |
| GET | /api/admin/countries/[id]/page | [handler](../app/api/admin/countries/[id]/page/route.ts) |
| PUT | /api/admin/countries/[id]/page | [handler](../app/api/admin/countries/[id]/page/route.ts) |
| PATCH | /api/admin/countries/[id] | [handler](../app/api/admin/countries/[id]/route.ts) |
| DELETE | /api/admin/countries/[id] | [handler](../app/api/admin/countries/[id]/route.ts) |
| POST | /api/admin/countries/[id]/top | [handler](../app/api/admin/countries/[id]/top/route.ts) |
| GET | /api/admin/events/registrations | [handler](../app/api/admin/events/registrations/route.ts) |
| PATCH | /api/admin/events/registrations/[id] | [handler](../app/api/admin/events/registrations/[id]/route.ts) |
| GET | /api/admin/events | [handler](../app/api/admin/events/route.ts) |
| POST | /api/admin/events | [handler](../app/api/admin/events/route.ts) |
| POST | /api/admin/events/[id]/archive | [handler](../app/api/admin/events/[id]/archive/route.ts) |
| POST | /api/admin/events/[id]/cancel | [handler](../app/api/admin/events/[id]/cancel/route.ts) |
| POST | /api/admin/events/[id]/duplicate | [handler](../app/api/admin/events/[id]/duplicate/route.ts) |
| POST | /api/admin/events/[id]/publish | [handler](../app/api/admin/events/[id]/publish/route.ts) |
| GET | /api/admin/events/[id] | [handler](../app/api/admin/events/[id]/route.ts) |
| PUT | /api/admin/events/[id] | [handler](../app/api/admin/events/[id]/route.ts) |
| DELETE | /api/admin/events/[id] | [handler](../app/api/admin/events/[id]/route.ts) |
| POST | /api/admin/events/[id]/schedule | [handler](../app/api/admin/events/[id]/schedule/route.ts) |
| DELETE | /api/admin/events/[id]/schedule | [handler](../app/api/admin/events/[id]/schedule/route.ts) |
| POST | /api/admin/events/[id]/unpublish | [handler](../app/api/admin/events/[id]/unpublish/route.ts) |
| GET | /api/admin/gallery/albums | [handler](../app/api/admin/gallery/albums/route.ts) |
| POST | /api/admin/gallery/albums | [handler](../app/api/admin/gallery/albums/route.ts) |
| GET | /api/admin/gallery/albums/[id] | [handler](../app/api/admin/gallery/albums/[id]/route.ts) |
| PUT | /api/admin/gallery/albums/[id] | [handler](../app/api/admin/gallery/albums/[id]/route.ts) |
| DELETE | /api/admin/gallery/albums/[id] | [handler](../app/api/admin/gallery/albums/[id]/route.ts) |
| POST | /api/admin/gallery/albums/[id]/[action] | [handler](../app/api/admin/gallery/albums/[id]/[action]/route.ts) |
| POST | /api/admin/gallery/categories/reorder | [handler](../app/api/admin/gallery/categories/reorder/route.ts) |
| GET | /api/admin/gallery/categories | [handler](../app/api/admin/gallery/categories/route.ts) |
| POST | /api/admin/gallery/categories | [handler](../app/api/admin/gallery/categories/route.ts) |
| PUT | /api/admin/gallery/categories/[id] | [handler](../app/api/admin/gallery/categories/[id]/route.ts) |
| DELETE | /api/admin/gallery/categories/[id] | [handler](../app/api/admin/gallery/categories/[id]/route.ts) |
| GET | /api/admin/gallery/events | [handler](../app/api/admin/gallery/events/route.ts) |
| POST | /api/admin/internal-link-search | [handler](../app/api/admin/internal-link-search/route.ts) |
| GET | /api/admin/leads | [handler](../app/api/admin/leads/route.ts) |
| POST | /api/admin/leads/[id]/notify | [handler](../app/api/admin/leads/[id]/notify/route.ts) |
| GET | /api/admin/leads/[id] | [handler](../app/api/admin/leads/[id]/route.ts) |
| PATCH | /api/admin/leads/[id] | [handler](../app/api/admin/leads/[id]/route.ts) |
| POST | /api/admin/login | [handler](../app/api/admin/login/route.ts) |
| POST | /api/admin/logout | [handler](../app/api/admin/logout/route.ts) |
| GET | /api/admin/me | [handler](../app/api/admin/me/route.ts) |
| GET | /api/admin/media | [handler](../app/api/admin/media/route.ts) |
| POST | /api/admin/media | [handler](../app/api/admin/media/route.ts) |
| PATCH | /api/admin/media/[id] | [handler](../app/api/admin/media/[id]/route.ts) |
| DELETE | /api/admin/media/[id] | [handler](../app/api/admin/media/[id]/route.ts) |
| GET | /api/admin/overview | [handler](../app/api/admin/overview/route.ts) |
| GET | /api/admin/pages | [handler](../app/api/admin/pages/route.ts) |
| PUT | /api/admin/pages | [handler](../app/api/admin/pages/route.ts) |
| DELETE | /api/admin/pages | [handler](../app/api/admin/pages/route.ts) |
| GET | /api/admin/posts | [handler](../app/api/admin/posts/route.ts) |
| POST | /api/admin/posts | [handler](../app/api/admin/posts/route.ts) |
| POST | /api/admin/posts/[id]/duplicate | [handler](../app/api/admin/posts/[id]/duplicate/route.ts) |
| GET | /api/admin/posts/[id] | [handler](../app/api/admin/posts/[id]/route.ts) |
| PATCH | /api/admin/posts/[id] | [handler](../app/api/admin/posts/[id]/route.ts) |
| DELETE | /api/admin/posts/[id] | [handler](../app/api/admin/posts/[id]/route.ts) |
| PATCH | /api/admin/posts/[id]/status | [handler](../app/api/admin/posts/[id]/status/route.ts) |
| GET | /api/admin/posts/[id]/universities | [handler](../app/api/admin/posts/[id]/universities/route.ts) |
| POST | /api/admin/posts/[id]/universities | [handler](../app/api/admin/posts/[id]/universities/route.ts) |
| PATCH | /api/admin/posts/[id]/universities | [handler](../app/api/admin/posts/[id]/universities/route.ts) |
| DELETE | /api/admin/posts/[id]/universities/[universityId] | [handler](../app/api/admin/posts/[id]/universities/[universityId]/route.ts) |
| POST | /api/admin/signup | [handler](../app/api/admin/signup/route.ts) |
| GET | /api/admin/site-pages/[page] | [handler](../app/api/admin/site-pages/[page]/route.ts) |
| PUT | /api/admin/site-pages/[page] | [handler](../app/api/admin/site-pages/[page]/route.ts) |
| GET | /api/admin/universities | [handler](../app/api/admin/universities/route.ts) |
| POST | /api/admin/universities | [handler](../app/api/admin/universities/route.ts) |
| GET | /api/admin/universities/[id]/page | [handler](../app/api/admin/universities/[id]/page/route.ts) |
| PUT | /api/admin/universities/[id]/page | [handler](../app/api/admin/universities/[id]/page/route.ts) |
| GET | /api/admin/universities/[id] | [handler](../app/api/admin/universities/[id]/route.ts) |
| PATCH | /api/admin/universities/[id] | [handler](../app/api/admin/universities/[id]/route.ts) |
| DELETE | /api/admin/universities/[id] | [handler](../app/api/admin/universities/[id]/route.ts) |
| GET | /api/admin/university-workspace/countries | [handler](../app/api/admin/university-workspace/countries/route.ts) |
| GET | /api/admin/university-workspace/countries/[countryId]/universities | [handler](../app/api/admin/university-workspace/countries/[countryId]/universities/route.ts) |
| GET | /api/content/countries/[slug]/universities | [handler](../app/api/content/countries/[slug]/universities/route.ts) |
| GET | /api/content/[type] | [handler](../app/api/content/[type]/route.ts) |
| GET | /api/docs | [handler](../app/api/docs/route.ts) |
| GET | /api/docs/static/[...file] | [handler](../app/api/docs/static/[...file]/route.ts) |
| POST | /api/events/[slug]/register | [handler](../app/api/events/[slug]/register/route.ts) |
| POST | /api/internal/blog-scheduler | [handler](../app/api/internal/blog-scheduler/route.ts) |
| POST | /api/internal/event-scheduler | [handler](../app/api/internal/event-scheduler/route.ts) |
| POST | /api/internal/lead-notifications | [handler](../app/api/internal/lead-notifications/route.ts) |
| POST | /api/leads | [handler](../app/api/leads/route.ts) |
| GET | /api/openapi.json | [handler](../app/api/openapi.json/route.ts) |

## Source coverage matrix (static handler inventory)

Count method/path pairs, not route files: 113 exported handlers across 84 route files; distinct path templates 75; distinct method/path pairs 113. This inventory is source-linked, but it does not claim each body schema, response or database effect was reviewed.

| Method | Route template | Auth scan | Handler source |
|---|---|---|---|
| GET | /api/admin/blog-redirects | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-redirects/ route.ts) |
| POST | /api/admin/blog-redirects | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-redirects/ route.ts) |
| DELETE | /api/admin/blog-redirects | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-redirects/ route.ts) |
| GET | /api/admin/blog-team | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-team/ route.ts) |
| GET | /api/admin/blog-templates | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-templates/ route.ts) |
| POST | /api/admin/blog-templates | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-templates/ route.ts) |
| DELETE | /api/admin/blog-templates/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-templates/ [id]/ route.ts) |
| PUT | /api/admin/blog-templates/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blog-templates/ [id]/ route.ts) |
| GET | /api/admin/blogs/import-legacy | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ import-legacy/ route.ts) |
| POST | /api/admin/blogs/import-legacy | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ import-legacy/ route.ts) |
| GET | /api/admin/blogs/listing | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ listing/ route.ts) |
| POST | /api/admin/blogs/permanent-delete | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ permanent-delete/ route.ts) |
| GET | /api/admin/blogs | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ route.ts) |
| POST | /api/admin/blogs | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ route.ts) |
| POST | /api/admin/blogs/[id]/archive | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ archive/ route.ts) |
| POST | /api/admin/blogs/[id]/duplicate | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ duplicate/ route.ts) |
| POST | /api/admin/blogs/[id]/publish | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ publish/ route.ts) |
| GET | /api/admin/blogs/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ route.ts) |
| PUT | /api/admin/blogs/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ route.ts) |
| DELETE | /api/admin/blogs/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ route.ts) |
| POST | /api/admin/blogs/[id]/unpublish | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ unpublish/ route.ts) |
| GET | /api/admin/blogs/[id]/versions | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ versions/ route.ts) |
| POST | /api/admin/blogs/[id]/workflow | Admin guard present; inspect handler permission | [source](../app/api/ admin/ blogs/ [id]/ workflow/ route.ts) |
| GET | /api/admin/component-templates | Admin guard present; inspect handler permission | [source](../app/api/ admin/ component-templates/ route.ts) |
| POST | /api/admin/component-templates | Admin guard present; inspect handler permission | [source](../app/api/ admin/ component-templates/ route.ts) |
| DELETE | /api/admin/component-templates/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ component-templates/ [id]/ route.ts) |
| GET | /api/admin/content | Admin guard present; inspect handler permission | [source](../app/api/ admin/ content/ route.ts) |
| POST | /api/admin/content | Admin guard present; inspect handler permission | [source](../app/api/ admin/ content/ route.ts) |
| PATCH | /api/admin/content/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ content/ [id]/ route.ts) |
| DELETE | /api/admin/content/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ content/ [id]/ route.ts) |
| PATCH | /api/admin/content/[id]/top | Admin guard present; inspect handler permission | [source](../app/api/ admin/ content/ [id]/ top/ route.ts) |
| GET | /api/admin/countries | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ route.ts) |
| POST | /api/admin/countries | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ route.ts) |
| GET | /api/admin/countries/[id]/page | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ [id]/ page/ route.ts) |
| PUT | /api/admin/countries/[id]/page | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ [id]/ page/ route.ts) |
| PATCH | /api/admin/countries/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ [id]/ route.ts) |
| DELETE | /api/admin/countries/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ [id]/ route.ts) |
| POST | /api/admin/countries/[id]/top | Admin guard present; inspect handler permission | [source](../app/api/ admin/ countries/ [id]/ top/ route.ts) |
| GET | /api/admin/events/registrations | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ registrations/ route.ts) |
| PATCH | /api/admin/events/registrations/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ registrations/ [id]/ route.ts) |
| GET | /api/admin/events | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ route.ts) |
| POST | /api/admin/events | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ route.ts) |
| POST | /api/admin/events/[id]/archive | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ archive/ route.ts) |
| POST | /api/admin/events/[id]/cancel | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ cancel/ route.ts) |
| POST | /api/admin/events/[id]/duplicate | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ duplicate/ route.ts) |
| POST | /api/admin/events/[id]/publish | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ publish/ route.ts) |
| GET | /api/admin/events/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ route.ts) |
| PUT | /api/admin/events/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ route.ts) |
| DELETE | /api/admin/events/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ route.ts) |
| POST | /api/admin/events/[id]/schedule | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ schedule/ route.ts) |
| DELETE | /api/admin/events/[id]/schedule | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ schedule/ route.ts) |
| POST | /api/admin/events/[id]/unpublish | Admin guard present; inspect handler permission | [source](../app/api/ admin/ events/ [id]/ unpublish/ route.ts) |
| GET | /api/admin/gallery/albums | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ route.ts) |
| POST | /api/admin/gallery/albums | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ route.ts) |
| GET | /api/admin/gallery/albums/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ [id]/ route.ts) |
| PUT | /api/admin/gallery/albums/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ [id]/ route.ts) |
| DELETE | /api/admin/gallery/albums/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ [id]/ route.ts) |
| POST | /api/admin/gallery/albums/[id]/[action] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ albums/ [id]/ [action]/ route.ts) |
| POST | /api/admin/gallery/categories/reorder | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ categories/ reorder/ route.ts) |
| GET | /api/admin/gallery/categories | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ categories/ route.ts) |
| POST | /api/admin/gallery/categories | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ categories/ route.ts) |
| PUT | /api/admin/gallery/categories/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ categories/ [id]/ route.ts) |
| DELETE | /api/admin/gallery/categories/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ categories/ [id]/ route.ts) |
| GET | /api/admin/gallery/events | Admin guard present; inspect handler permission | [source](../app/api/ admin/ gallery/ events/ route.ts) |
| POST | /api/admin/internal-link-search | Admin guard present; inspect handler permission | [source](../app/api/ admin/ internal-link-search/ route.ts) |
| GET | /api/admin/leads | Admin guard present; inspect handler permission | [source](../app/api/ admin/ leads/ route.ts) |
| POST | /api/admin/leads/[id]/notify | Admin guard present; inspect handler permission | [source](../app/api/ admin/ leads/ [id]/ notify/ route.ts) |
| GET | /api/admin/leads/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ leads/ [id]/ route.ts) |
| PATCH | /api/admin/leads/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ leads/ [id]/ route.ts) |
| POST | /api/admin/login | No shared admin guard detected | [source](../app/api/ admin/ login/ route.ts) |
| POST | /api/admin/logout | No shared admin guard detected | [source](../app/api/ admin/ logout/ route.ts) |
| GET | /api/admin/me | No shared admin guard detected | [source](../app/api/ admin/ me/ route.ts) |
| GET | /api/admin/media | Admin guard present; inspect handler permission | [source](../app/api/ admin/ media/ route.ts) |
| POST | /api/admin/media | Admin guard present; inspect handler permission | [source](../app/api/ admin/ media/ route.ts) |
| PATCH | /api/admin/media/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ media/ [id]/ route.ts) |
| DELETE | /api/admin/media/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ media/ [id]/ route.ts) |
| GET | /api/admin/overview | Admin guard present; inspect handler permission | [source](../app/api/ admin/ overview/ route.ts) |
| GET | /api/admin/pages | Admin guard present; inspect handler permission | [source](../app/api/ admin/ pages/ route.ts) |
| PUT | /api/admin/pages | Admin guard present; inspect handler permission | [source](../app/api/ admin/ pages/ route.ts) |
| DELETE | /api/admin/pages | Admin guard present; inspect handler permission | [source](../app/api/ admin/ pages/ route.ts) |
| GET | /api/admin/posts | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ route.ts) |
| POST | /api/admin/posts | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ route.ts) |
| POST | /api/admin/posts/[id]/duplicate | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ duplicate/ route.ts) |
| GET | /api/admin/posts/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ route.ts) |
| PATCH | /api/admin/posts/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ route.ts) |
| DELETE | /api/admin/posts/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ route.ts) |
| PATCH | /api/admin/posts/[id]/status | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ status/ route.ts) |
| GET | /api/admin/posts/[id]/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ universities/ route.ts) |
| POST | /api/admin/posts/[id]/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ universities/ route.ts) |
| PATCH | /api/admin/posts/[id]/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ universities/ route.ts) |
| DELETE | /api/admin/posts/[id]/universities/[universityId] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ posts/ [id]/ universities/ [universityId]/ route.ts) |
| POST | /api/admin/signup | No shared admin guard detected | [source](../app/api/ admin/ signup/ route.ts) |
| GET | /api/admin/site-pages/[page] | No shared admin guard detected | [source](../app/api/ admin/ site-pages/ [page]/ route.ts) |
| PUT | /api/admin/site-pages/[page] | No shared admin guard detected | [source](../app/api/ admin/ site-pages/ [page]/ route.ts) |
| GET | /api/admin/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ route.ts) |
| POST | /api/admin/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ route.ts) |
| GET | /api/admin/universities/[id]/page | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ [id]/ page/ route.ts) |
| PUT | /api/admin/universities/[id]/page | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ [id]/ page/ route.ts) |
| GET | /api/admin/universities/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ [id]/ route.ts) |
| PATCH | /api/admin/universities/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ [id]/ route.ts) |
| DELETE | /api/admin/universities/[id] | Admin guard present; inspect handler permission | [source](../app/api/ admin/ universities/ [id]/ route.ts) |
| GET | /api/admin/university-workspace/countries | Admin guard present; inspect handler permission | [source](../app/api/ admin/ university-workspace/ countries/ route.ts) |
| GET | /api/admin/university-workspace/countries/[countryId]/universities | Admin guard present; inspect handler permission | [source](../app/api/ admin/ university-workspace/ countries/ [countryId]/ universities/ route.ts) |
| GET | /api/content/countries/[slug]/universities | No shared admin guard detected | [source](../app/api/ content/ countries/ [slug]/ universities/ route.ts) |
| GET | /api/content/[type] | No shared admin guard detected | [source](../app/api/ content/ [type]/ route.ts) |
| GET | /api/docs | No shared admin guard detected | [source](../app/api/ docs/ route.ts) |
| GET | /api/docs/static/[...file] | No shared admin guard detected | [source](../app/api/ docs/ static/ [...file]/ route.ts) |
| POST | /api/events/[slug]/register | No shared admin guard detected | [source](../app/api/ events/ [slug]/ register/ route.ts) |
| POST | /api/internal/blog-scheduler | No shared admin guard detected | [source](../app/api/ internal/ blog-scheduler/ route.ts) |
| POST | /api/internal/event-scheduler | No shared admin guard detected | [source](../app/api/ internal/ event-scheduler/ route.ts) |
| POST | /api/internal/lead-notifications | No shared admin guard detected | [source](../app/api/ internal/ lead-notifications/ route.ts) |
| POST | /api/leads | No shared admin guard detected | [source](../app/api/ leads/ route.ts) |
| GET | /api/openapi.json | No shared admin guard detected | [source](../app/api/ openapi.json/ route.ts) |
## Source-traced contracts: batch 1 (3 handlers)

All three are in `app/api/admin/blog-redirects/route.ts`; effective URL is `/api/admin/blog-redirects`. They are direct Drizzle handlers, not delegated to a separate service. Shared `authorizeAdmin` checks Origin for mutations, then a signed active session and RBAC permission. `requireAdmin` is repeated to obtain the admin id. No transaction wraps the redirect mutation and audit insert, so those are separate writes.

### GET /api/admin/blog-redirects

| Field | Source-traced behavior |
|---|---|
| Purpose | List blog redirects, newest first, capped at 500. |
| Authentication / permission | `authorizeAdmin(request, {mutating:false, permission:"cms.blog.write"})`; invalid/missing session returns 401, missing permission 403. No Origin check for GET. |
| Parameters/body | No query parameters or body read. |
| Validation | None beyond authorization. |
| Database/service | `cms_page_redirects` SELECT where `old_path LIKE '/collections/blog/%'`, order by `created_at DESC`, limit 500. No separate service. |
| Success | 200 JSON `{ data: [...] }`; each selected row is spread with `type:301` and `status:"active"`; `Cache-Control:no-store`. |
| Errors/side effects | Shared auth errors; database exceptions are not caught locally. No writes or audit. |
| Status | SOURCE VERIFIED for handler contract; runtime NOT VERIFIED. |
| Evidence | [route.ts](../app/api/admin/blog-redirects/route.ts#L17), [auth.ts](../lib/cms/auth.ts#L190), [schema](../drizzle/schema.ts). |

### POST /api/admin/blog-redirects

| Field | Source-traced behavior |
|---|---|
| Purpose | Add a manual local-path redirect for a blog article. |
| Authentication / permission | Mutation Origin check, valid admin session, `cms.blog.publish`; then `requireAdmin` obtains admin id. |
| Parameters/body | JSON strict object with exactly `oldPath` and `newPath`, both trimmed local paths (max 500; begin with one `/`; allowed path characters only). |
| Validation | `localPath`; source must be `/collections/blog/<single-segment-slug>`; normalized source cannot equal destination. Rejects source slug still used by `cms_blog_posts` (409) and destination already used as an old redirect (409 chain/loop). DB unique conflict becomes 409. |
| Database/service | SELECT `cms_blog_posts` by slug; SELECT `cms_page_redirects` by old_path; INSERT `cms_page_redirects`; then INSERT `cms_audit_logs` action `blog_redirect.created`. Direct Drizzle; no transaction, so audit failure can follow a successful redirect insert. |
| Success | 201 `{ data: row }`, where row is the inserted redirect record. |
| Errors/side effects | 400 malformed body/path/self-loop; 401 auth; 403 Origin/permission; 409 active article, chain or insert conflict. Other DB errors are not caught except insert block (which maps any insert/audit exception to the duplicate-source 409). Audit is a separate write. |
| Status | SOURCE VERIFIED for implemented branches; runtime NOT VERIFIED. Catch block conflates audit/DB failures with duplicate conflict. |
| Evidence | [route.ts](../app/api/admin/blog-redirects/route.ts#L22), [auth.ts](../lib/cms/auth.ts#L190), [blogs API helper](../lib/cms/blogs/api.ts), [schema](../drizzle/schema.ts). |

### DELETE /api/admin/blog-redirects?id=<uuid>

| Field | Source-traced behavior |
|---|---|
| Purpose | Delete one redirect in the blog path namespace only. |
| Authentication / permission | Mutation Origin check, valid session, `cms.blog.publish`; repeated `requireAdmin` obtains audit actor. |
| Parameters/body | Query parameter `id`; no body read. `isUuid` validates the identifier. |
| Database/service | SELECT `cms_page_redirects` by id; ensure `old_path` starts with `/collections/blog/`; DELETE that row; INSERT `cms_audit_logs` action `blog_redirect.deleted` with old/new paths. Direct Drizzle; no transaction. |
| Success | 200 `{ data: { deleted: true } }`. |
| Errors/side effects | 401/403 from auth; 404 malformed UUID, missing row or non-blog redirect. DB failures are not caught locally. Audit insert follows deletion separately. |
| Status | SOURCE VERIFIED for handler contract; runtime NOT VERIFIED. |
| Evidence | [route.ts](../app/api/admin/blog-redirects/route.ts#L43), [auth.ts](../lib/cms/auth.ts#L190), [isUuid](../lib/cms/blogs/api.ts), [schema](../drizzle/schema.ts). |

Batch boundary: exact first three inventory rows (GET, POST, DELETE on `/api/admin/blog-redirects`). Next entries: GET `/api/admin/blog-team`, GET `/api/admin/blog-templates`, POST `/api/admin/blog-templates`.

## Source-traced contracts: batch 2 (handlers 4–6)

### GET /api/admin/blog-team

| Field | Contract |
|---|---|
| Purpose | Return active admins assigned a role granting Blog write permission for writer/editor/reviewer selection. |
| Authentication / permission | `authorizeAdmin(request,{mutating:false,permission:"cms.blog.publish"})`: valid session plus publisher permission; 401/403. GET has no Origin check. |
| Parameters/body | None. |
| Validation | None beyond authorization. |
| Call/data path | Direct Drizzle join: `admin_users` ? `admin_user_roles` ? `admin_roles` ? `admin_role_permissions` ? `admin_permissions`; filters active users and permission key `cms.blog.write`; distinct rows ordered by email. In-memory Map groups roles by admin id. |
| Success | 200 `{data:[{id,email,roles:string[]},...]}`; no-store. `roles` contains joined role names. |
| Errors/side effects | Auth 401/403; DB errors propagate (no local catch); read-only, no audit. |
| Transaction | None; one SELECT. |
| Status | SOURCE VERIFIED; runtime NOT VERIFIED. |
| Sources | [route](../app/api/admin/blog-team/route.ts), [authorizeAdmin](../lib/cms/auth.ts), [schema](../drizzle/schema.ts). |

### GET /api/admin/blog-templates

| Field | Contract |
|---|---|
| Purpose | List built-in starter layouts followed by saved custom Blog templates. |
| Authentication / permission | `authorizeAdmin` requires valid session and `cms.blog.write`; 401/403. No Origin check on GET. |
| Parameters/body | None. |
| Validation | No request schema. Built-ins are mapped from `STARTER_TEMPLATES`; stored rows are selected newest `updated_at` first. |
| Call/data path | Direct SELECT from `cms_blog_templates`; maps source-defined starters to `id:"builtin:<key>"` and `builtIn:true`, custom rows with `type:"Custom"`, empty description, `builtIn:false`. `STARTER_TEMPLATES` includes default plus eight additional layouts (nine total). |
| Success | 200 `{data:[...built-ins,...custom rows]}`; no-store. |
| Errors/side effects | Auth 401/403; DB errors propagate; no writes/audit. |
| Transaction | None; one SELECT. |
| Status | SOURCE VERIFIED; runtime NOT VERIFIED. |
| Sources | [route](../app/api/admin/blog-templates/route.ts), [starters](../lib/cms/blogs/starter-templates.ts), [schema](../drizzle/schema.ts), [auth](../lib/cms/auth.ts). |

### POST /api/admin/blog-templates

| Field | Contract |
|---|---|
| Purpose | Create a custom reusable Blog template. |
| Authentication / permission | Mutation `authorizeAdmin` checks valid same-site Origin, valid session and `cms.blog.write`; then `requireAdmin` obtains actor id. 401/403. |
| Parameters/body | No path/query params. Strict JSON object `{name,components}`. `name`: trimmed string length 1–160. `components`: array of at most 120 `blogComponentSchema` entries. |
| Validation | Component schemas require UUID id, supported block type, record content/style/responsive and visibility; strict object shapes, defaults for style/responsive/visible. Refinements validate safe links/images, supported styles, video URLs/options, gallery images, rich-text references, table sizes and layout nesting/unique child IDs. Media references including inline rich-text images must exist in Media Library. |
| Call/data path | `inlineRichTextImages` extracts embedded image refs; `cmsMediaReferencesExist` collects CMS URLs and SELECTs `cms_media` under `FOR KEY SHARE`. Then INSERT `cms_blog_templates` with `createdBy`; INSERT `cms_audit_logs` action `blog_template.created`. All inside `getDb().transaction`, preceded by transaction advisory lock `hashtext('cms_media_references'),1`. |
| Success | 201 `{data: inserted row}`. |
| Errors/side effects | 400 invalid schema/issues; 400 missing Media Library image; 401 auth; 403 origin/permission; catch returns 409 “template with this name already exists”. Catch is broad and can mislabel DB/audit failures as uniqueness conflicts. Transaction rolls back both template and audit if either throws; missing refs return null before writes and commit a read-only transaction. |
| Transaction | Yes: advisory-locked transaction covers media existence check, template insert and audit insert. |
| Status | SOURCE VERIFIED; runtime NOT VERIFIED. |
| Sources | [route/schema](../app/api/admin/blog-templates/route.ts), [component validation](../lib/cms/blogs/validation.ts), [media reference check](../lib/cms/media-references.ts), [URL collection](../lib/cms/media.ts), [inline image extraction](../lib/cms/blogs/rich-text.ts), [starter layouts](../lib/cms/blogs/starter-templates.ts), [auth](../lib/cms/auth.ts), [table](../drizzle/schema.ts). |

No separate template service is called. No browser or HTTP runtime behavior was tested. The team endpoint is a read-only assignment picker; its permission is `cms.blog.publish` even though the returned admins are filtered by `cms.blog.write`.

## Source-traced contracts: batch 3 (handlers 7–9)

### DELETE /api/admin/blog-templates/[id]

| Field | Contract |
|---|---|
| Purpose | Permanently delete a custom Blog template. Built-ins cannot be deleted. |
| Authentication / permission | Mutation Origin + session + `cms.blog.write` via `authorizeAdmin`; then `requireAdmin` for audit actor. |
| Parameters/validation | Route param `id` is awaited; UUID check via `isUuid`. `builtin:*` receives 409; other invalid ids 404. No body/query. |
| Database | Direct DELETE `cms_blog_templates` by id returning id/name. If found, separate INSERT `cms_audit_logs` (`blog_template.deleted`, old name). |
| Success/errors | 200 `{data:{deleted:true}}`; 401/403 auth; 409 built-in; 404 invalid/missing template. DB errors propagate. |
| Transaction/concurrency | No transaction or lock. Delete and audit are separate; audit failure can occur after permanent deletion. Concurrent calls: only the request whose DELETE returns a row writes audit and returns 200; later/missing result 404. |
| References/side effects | Schema has no blog-template FK/reference. Stored component JSON is deleted with the row; existing blog records are not updated by this route. No media deletion is called; media records/files remain. |
| Status/evidence | SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blog-templates/[id]/route.ts), [UUID helper](../lib/cms/blogs/api.ts), [schema](../drizzle/schema.ts), [auth](../lib/cms/auth.ts). |

### PUT /api/admin/blog-templates/[id]

| Field | Contract |
|---|---|
| Purpose | Replace a custom template's name and component list. |
| Authentication / permission | Mutation Origin + session + `cms.blog.write`; repeated `requireAdmin`. |
| Parameters/validation | `id` awaited and UUID checked (built-in id 409, other invalid id 404). Strict body `{name,components}`; trimmed name 1–160 chars; max 120 components validated by `blogComponentSchema`. No query parameters. |
| Component/media validation | Shared component schema validates block types, UUIDs, nested layout restrictions, supported style/responsive keys, safe links/images, video settings, rich-text references and table/gallery limits. Inline rich-text image URLs are extracted; media URLs are checked against `cms_media`. |
| Database/call chain | `inlineRichTextImages` + `cmsMediaReferencesExist`; helper collects CMS media URLs and SELECTs `cms_media` with `FOR KEY SHARE`. Within transaction, take transaction advisory lock `cms_media_references`, check references, UPDATE `cms_blog_templates` by id, then INSERT `cms_audit_logs` (`blog_template.updated`) if a row was returned. |
| Success/errors | 200 `{data: updated row}`; 400 invalid body/issues or missing media; 401/403; 409 broad catch says duplicate template name; 404 if valid UUID has no row. |
| Transaction/concurrency | Advisory-locked transaction includes media check/update/audit. Missing media returns null before writes. Missing template returns undefined and no audit. DB unique name constraint is enforced by UPDATE. No expected-version predicate; concurrent updates serialize only around the shared advisory lock, later update can replace earlier content. |
| Risk | Broad catch maps any thrown transaction/DB/audit error to duplicate-name 409, not only uniqueness. Transaction rollback protects update and audit together on thrown failure. |
| Status/evidence | SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blog-templates/[id]/route.ts), [validation](../lib/cms/blogs/validation.ts), [media check](../lib/cms/media-references.ts), [URL collector](../lib/cms/media.ts), [rich-text extraction](../lib/cms/blogs/rich-text.ts), [schema](../drizzle/schema.ts), [auth](../lib/cms/auth.ts). |

Compared with POST template: both use the same strict schema, auth permission, media advisory lock/check and transaction for writes/audit. PUT additionally validates the route id and updates conditionally; POST inserts. Both broadly map thrown failures to duplicate-name 409. PUT audits only when a row is updated.

### GET /api/admin/blogs/import-legacy

| Field | Contract |
|---|---|
| Purpose | Dry-run import plan; GET does not import or write. |
| Authentication / permission | Session plus `cms.blog.publish` through `authorizeAdmin`; GET does not require Origin. |
| Parameters/body | No query/path parameters or body. |
| Source and transformations | `legacyImportPlan()` selects published Website Pages blog-grid data via `getPublishedComponentData("blog","blogs-grid")`; if absent, uses `BUILT_IN_BLOG_POSTS`. Calls `readDeletionMarkers()` and reads current Blog CMS slugs/legacy keys. Returns each source post's slug/title, `action` import/skip, optional reason, published/archived status, whether body is shared legacy body, and featured flag. Deleted markers and existing slug/legacy key produce skip; no article content is returned. |
| Database/service | `getPublishedComponentData` follows published site-page reader; `readDeletionMarkers` SELECTs `cms_audit_logs` for `blog.permanently_deleted`; plan SELECTs slug/legacyKey from `cms_blog_posts`. No writes, audit or revalidation. |
| Success/errors | 200 `{data: ImportPlanItem[]}`, no-store. 401/403 auth. `DeletionMarkersUnavailableError` becomes 503 with fail-closed message. Other errors are rethrown (framework handling not specified here). |
| Transaction/concurrency | No transaction; independent reads can observe changes between queries. No import side effect. |
| Security/data exposure | Protected publisher-only endpoint. Response exposes source article titles/slugs/status/action metadata to authorized publishers, not body content. |
| Status/evidence | SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/import-legacy/route.ts), [plan/source selection](../lib/cms/blogs/legacy.ts), [marker reader](../lib/cms/blogs/store.ts), [published page helper](../lib/cms/site-pages/page.ts), [auth](../lib/cms/auth.ts). |

### POST /api/admin/blogs/import-legacy

**Purpose:** Import original articles absent from Blog CMS records; existing or deletion-marked articles are skipped. This is the mutating operation; the adjacent GET only previews a plan.

| Field | Source-traced contract |
|---|---|
| Authentication / permission | `authorizeAdmin` requires valid admin session, same-site Origin and `cms.blog.publish`; `requireAdmin` obtains actor id. 401/403. |
| Parameters/body | No path/query parameters; request body is not read. |
| Service flow | Route calls `importLegacyBlogs(admin.id)` in `lib/cms/blogs/legacy.ts`, then revalidates `/collections/blog` and each imported article path. |
| Source selection/transformation | Uses published Website Pages blog-grid data if present; otherwise `BUILT_IN_BLOG_POSTS`. Converts source blocks to known Blog block types (unknown types become rich-text), substitutes static image path cases, and uses approved shared-body blocks for empty legacy bodies. Does not invent article text; marks shared-body imports for review. |
| Database operations | Reads `cms_audit_logs` deletion markers before writes; per source article opens transaction, takes advisory transaction lock `cms_blog_legacy_import`, checks `cms_blog_posts` by `legacyKey OR slug`, then optionally creates category/tag taxonomy rows, inserts `cms_blog_posts`, `cms_blog_post_tags`, `cms_blog_versions`, `cms_audit_logs` (`blog.legacy_imported`), and `cms_blog_review_events` via `recordEvent`. |
| Transaction/concurrency | One transaction per article, not one transaction for the entire import. Earlier article transactions remain committed if a later article fails; route’s “nothing was partially imported for the failing article” is per failing article, not whole batch. Advisory lock plus in-transaction existence check serializes this import path. Existing records are skipped and not overwritten. |
| Success | 200 `{data: ImportPlanItem[]}`; each item includes slug, title, action (`import`/`skip`), optional reason, status, legacyBody, featured. No-store. Public listing and imported detail paths revalidated after service returns. |
| Errors/side effects | 401/403 auth; deletion marker read failure becomes 503 and is checked before writes. Other caught errors log a sanitized message and return 500. Error text states failing article was not partially imported. Revalidation occurs after import completes; a thrown import prevents revalidation. |
| Audit | Per imported article audit row is inserted in that article transaction; skip outcomes do not create audit rows. Audit failure rolls back that article only. |
| Status | SOURCE VERIFIED; runtime NOT VERIFIED. |
| Evidence | [route](../app/api/admin/blogs/import-legacy/route.ts), [import service](../lib/cms/blogs/legacy.ts), [deletion marker reader](../lib/cms/blogs/store.ts), [event writer](../lib/cms/blogs/workflow.ts), [published site-page reader](../lib/cms/site-pages/page.ts), [schema](../drizzle/schema.ts), [auth](../lib/cms/auth.ts). |

## Source-traced contracts: batch 4 (handlers 11–13)

### GET /api/admin/blogs/listing

- **Purpose:** Published articles/cards for the Website Pages Blog listing designer, with legacy suppression metadata.
- **Auth/RBAC:** `authorizeAdmin` default `cms.dashboard.view`; valid signed admin session and permission. No mutation Origin check. This differs from Blog management GET, which explicitly requires `cms.blog.write`.
- **Inputs:** no query/body.
- **Call chain/data:** concurrently calls `getPublishedBlogs()` and `getLegacyVisibility()`. Published reader selects `cms_blog_posts` published rows, left joins the matching `cms_blog_versions` revision and loads active `cms_blog_authors`; catches DB errors and returns `[]`. Visibility reads `cms_blog_posts` and deletion markers in `cms_audit_logs`; on read error returns `verified:false`.
- **Response:** 200 `{data:{articles,cards,suppressed,legacyRemaining}}`; `articles` maps published entries to id/slug/title/category/author/coverImg/featured/featuredOrder/publishedAt; cards use `articleToBlogPost`; suppressed is hidden slug array; legacyRemaining counts built-in source posts not hidden or published. no-store.
- **Errors/side effects:** 401/403 auth; 503 if visibility cannot be verified. Published-read failures are swallowed by service into empty articles, so response can be 200 with empty published list while visibility succeeds. No writes/audit/revalidation. No transaction across parallel reads.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/listing/route.ts), [store](../lib/cms/blogs/store.ts), [public mapper](../lib/cms/blogs/public.ts), [legacy source](../lib/cms/site-pages/blog.ts), [auth](../lib/cms/auth.ts).

### POST /api/admin/blogs/permanent-delete

- **Purpose:** Permanently delete selected CMS Blog articles, max 50 per request.
- **Auth/RBAC:** same-site Origin + signed active session + `cms.blog.publish`; `requireAdmin` obtains actor id.
- **Body:** JSON `ids`; must be array length 1–50, every item UUID string, no duplicates. Malformed/missing JSON becomes 400.
- **Database / transaction:** One transaction locks selected `cms_blog_posts` rows `FOR UPDATE`. If selected count differs from requested count, returns a missing outcome and makes no changes. Derives paths from row slug and published JSON slug. Deletes `cms_page_redirects` whose `new_path` targets those paths; deletes `cms_blog_versions`, `cms_blog_review_events`, `cms_blog_post_tags`, then `cms_blog_posts`; inserts one `cms_audit_logs` marker per row (`blog.permanently_deleted`) retaining legacyKey and metadata. All DB operations are in same transaction; a thrown DB/audit error rolls back DB deletion and markers.
- **Removed vs retained:** removes selected article rows, revision snapshots, review history, tag join links and inbound redirects targeting those slugs. Retains authors, categories, tags, Media Library rows/files and historical audit rows (including newly written durable deletion markers). It does not delete outbound redirects sourced by the article unless their `new_path` matches a deleted article path. Redirect count is total removed target redirects, repeated in each article audit metadata.
- **Concurrency/side effects:** row locks serialize overlapping deletes; missing records cause all-or-none no-op. After transaction commits, revalidates each row slug plus listing, dynamic article/author pages and homepage. Revalidation occurs outside transaction; a revalidation exception can produce request failure after committed deletion. No email/media cleanup.
- **Responses/errors:** 200 `{data:{deleted,publishedDeleted,redirectsRemoved}}`; 400 invalid ids/count/duplicates; 401/403; 404 missing selection with explicit no-delete message. No local catch around transaction/revalidation, so unexpected failures use framework handling; DB transaction rolls back only errors before commit.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/permanent-delete/route.ts), [auth](../lib/cms/auth.ts), [UUID helper](../lib/cms/blogs/api.ts), [path helper](../lib/cms/blogs/seo.ts), [schema](../drizzle/schema.ts), [marker reader](../lib/cms/blogs/store.ts).

### GET /api/admin/blogs

- **Purpose:** Blog admin listing with filters, pagination, sort and global status counts.
- **Auth/RBAC:** valid session plus `cms.blog.write`; no Origin check.
- **Query:** `status` all/draft/published/scheduled/in_review/archived (default all); `page` positive fallback 1; `pageSize` clamped 1–100, default 20; `q` trimmed and truncated to 120; `categoryId`, `authorId`, `countryId`, `tagId` UUID or category/author/country value `none` for null; `sort` updated/published/title. Unknown status is 400; unsupported sort values fall through to updated ordering.
- **Database:** Three parallel queries on `cms_blog_posts`: filtered/page result (title/slug ILIKE; filters; deterministic id tiebreak), filtered total, and unfiltered aggregate counts. Tag filtering uses subquery on `cms_blog_post_tags`. No transaction: results/counts may reflect different snapshots. No writes/audit.
- **Response/errors:** 200 `{data:rows,counts,pagination:{page,pageSize,total}}`, no-store. 400 invalid status or UUID filter; 401/403; caught query errors log generic detail and return 503 `{error:{message:"Blog articles could not be loaded"}}` via apiError.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/route.ts), [auth](../lib/cms/auth.ts), [UUID helper](../lib/cms/blogs/api.ts), [schema](../drizzle/schema.ts).

## Source-traced contracts: batch 5 (handlers 14–16)

### POST /api/admin/blogs

- **Purpose:** Create a new draft Blog article.
- **Authentication/permission:** same-site Origin, active signed session and `cms.blog.write` via `authorizeAdmin`; `requireAdmin` supplies actor id.
- **Body:** JSON parsed by `articleSchema` (strict). Required title, valid lowercase slug, featuredImage string, components array; remaining article fields and nested SEO/page/TOC fields have explicit defaults/constraints in `lib/cms/blogs/validation.ts`. Maximum article serialized size 500 KB; component IDs unique (up to 400 including children); block refinements constrain links, images, videos, tables and layout nesting. Invalid JSON/schema returns 400 with Zod issues.
- **Flow/database:** forces `legacySource:""` (client cannot import/claim legacy source); transaction checks slug via `slugProblem` (reserved, CMS duplicates, built-in/static listing conflicts), acquires `cms_media_references` advisory transaction lock, validates selected and inline rich-text images against `cms_media`, then `syncArticleRelations` checks author/category/country/tag IDs and normalizes display names. Inserts draft `cms_blog_posts`, relation columns/tag links, version 1, `cms_audit_logs` action `blog.created`, review event `created`, then reads row back. No publish operation; row starts draft and is not featured by client (workflow values govern).
- **Atomicity/media:** all DB checks/writes/audit/event in one transaction; thrown failure rolls back article and associations. Advisory lock plus media key-share lookup coordinates reference checks. No media binaries are created/deleted.
- **Success/errors:** 201 `{data:row}` no-store. 400 schema/media/relation issues; 401/403 auth; 409 slug problem or any caught transaction failure (broad message conflates duplicate URL and other failures). No revalidation on draft creation.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/route.ts), [article schema](../lib/cms/blogs/validation.ts), [slug helper](../lib/cms/blogs/api.ts), [media check](../lib/cms/media-references.ts), [rich text](../lib/cms/blogs/rich-text.ts), [workflow relations/events](../lib/cms/blogs/workflow.ts), [schema](../drizzle/schema.ts), [auth](../lib/cms/auth.ts).

### POST /api/admin/blogs/[id]/archive

- **Purpose:** Archive a Blog, remove it from public publication, retain its draft and historical records.
- **Authentication/permission:** mutation Origin + session + `cms.blog.publish`; actor id from `requireAdmin`.
- **Input:** UUID route parameter; no body/query. Invalid UUID and absent row return 404.
- **Database:** transaction selects `cms_blog_posts` `FOR UPDATE`; updates status archived, clears published JSON/version/date, featured and schedule fields, writes `cms_audit_logs` (`blog.archived`) and `cms_blog_review_events` via `recordEvent`. Draft, versions, tags and media references remain.
- **Concurrency/side effects:** row lock serializes concurrent archive against same row; no explicit prior-state guard. Revalidates listing and article path after commit. Failure during revalidation may follow committed archive.
- **Success/errors:** 200 `{data:updated row}`; 401/403, 404; transaction failures are uncaught and framework-handled. Audit/event are atomic with update.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/archive/route.ts), [auth](../lib/cms/auth.ts), [UUID](../lib/cms/blogs/api.ts), [event helper](../lib/cms/blogs/workflow.ts), [path](../lib/cms/blogs/seo.ts), [schema](../drizzle/schema.ts).

### POST /api/admin/blogs/[id]/duplicate

- **Purpose:** Create an independent draft copy of a source article's current draft.
- **Authentication/permission:** mutation Origin + session + `cms.blog.write`; actor via `requireAdmin`.
- **Input:** UUID route param, no body/query. Invalid/missing source returns 404.
- **Copy rules:** clones source draft JSON; title adds “(copy)” capped at 255; slug adds random eight-character suffix; featured false/order 0 and legacySource empty; top-level component IDs refreshed. It does not copy publication/schedule state. Source scalar subtitle/category/author/image/SEO are copied into the new row.
- **Database:** source SELECT is outside transaction. Transaction inserts new `cms_blog_posts` draft, `syncArticleRelations` validates and rebuilds author/category/country/tag relations, inserts version 1, audit `blog.duplicated`, and review event `duplicated`. No media existence check is called; media refs in copied draft remain shared URLs. No source update.
- **Atomicity/concurrency:** new row, relations, version, audit and event are transactional. No source row lock/snapshot isolation requested; source may change between read and copy. Error catch returns 409 for any failure, including relation or DB/audit errors.
- **Success/errors:** 201 `{data:new row}`; 401/403, 404; catch maps all transactional failures to 409. No cache revalidation because created copy is draft.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/duplicate/route.ts), [auth](../lib/cms/auth.ts), [UUID](../lib/cms/blogs/api.ts), [relations/event](../lib/cms/blogs/workflow.ts), [schema](../drizzle/schema.ts).

## Source-traced contracts: batch 6 (handlers 17–19)

### GET /api/admin/blogs/[id]

- **Purpose/version selection:** Authenticated editor detail endpoint returns the full `cms_blog_posts` row, which contains both draft and published JSON/scalar state; it does not choose one version based on publication status. It separately returns up to 100 version snapshots and up to 100 review events. It does not load author/category/tag relations into separate objects.
- **Authentication/RBAC:** `authorizeAdmin` requires session and `cms.blog.write`; no Origin check for GET. Any holder of that permission can read returned draft and published content; no writer ownership check.
- **Input:** async route param `id`, UUID checked by `isUuid`; no query/body.
- **Database:** SELECT post by id; parallel SELECT versions ordered version desc, left join creator email; SELECT review events ordered createdAt desc, left join admin email. No writes/audit.
- **Response/errors:** 200 `{data:{...row,versions,events}}`, no-store; 401/403 auth; 404 malformed/missing. DB errors unhandled locally. No transaction across three reads, so data can span snapshots.
- **Status:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/route.ts), [auth](../lib/cms/auth.ts), [UUID](../lib/cms/blogs/api.ts), [schema](../drizzle/schema.ts).

### PUT /api/admin/blogs/[id]

- **Purpose:** Save a new draft revision; published revision remains unchanged until explicit publication workflow.
- **Auth/RBAC:** mutation Origin + active session + `cms.blog.write`; `requireAdmin` obtains actor. No resource ownership restriction here.
- **Input/schema:** UUID path; body `{article,expectedVersion}`; `article` validated by strict `articleSchema`; expectedVersion must be integer (no explicit nonnegative check). Invalid returns 400.
- **Flow:** transaction acquires `cms_media_references` advisory lock, locks post row `FOR UPDATE`, checks expected draftVersion; keeps server-owned `legacySource`; calls `slugProblem` (reserved/current CMS/static/site-listing conflicts), validates media refs (including rich-text images), calls `syncArticleRelations` to validate author/category/country/tags and replace relational tag links. Increments draftVersion; if post status is published, scalar slug remains current public slug while draft JSON may contain new slug. Updates draft/scalars/workflow status, inserts `cms_blog_versions`, audit `blog.draft_saved`; if prior workflow was approved, resets to draft and records `approval_reset_by_edit`. Pending review remains pending.
- **Atomicity/concurrency:** lock and all database work are transactional. Conditional update repeats expectedVersion; stale concurrent save returns 409. Failures roll back content, relations, revision, audit and event together. Advisory lock serializes this media-reference-sensitive update path.
- **Responses/errors:** 200 `{data:savedRow}`; 400 schema/media/non-slug relation issues; 409 slug conflict, stale version, or broad catch for any thrown save error; 404 missing row; 401/403 auth. No cache revalidation; draft save only.
- **Status:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/route.ts), [schema](../lib/cms/blogs/validation.ts), [slug helper](../lib/cms/blogs/api.ts), [media check](../lib/cms/media-references.ts), [rich-text refs](../lib/cms/blogs/rich-text.ts), [relations/events](../lib/cms/blogs/workflow.ts), [auth](../lib/cms/auth.ts), [tables](../drizzle/schema.ts).

### DELETE /api/admin/blogs/[id]

- **Purpose:** Permanently delete only a never-published non-imported draft. Published (or any row with published JSON/version) is rejected for separate archive/unpublish flow; imported legacy rows are rejected for archive instead.
- **Auth/RBAC:** mutation Origin + session + `cms.blog.write`; then `requireAdmin`. Also queries `hasAdminPermission(cms.blog.publish)`: publisher may delete any eligible draft; otherwise only `writerId === current admin`.
- **Input:** UUID path; no query/body. Invalid returns 404.
- **Transaction/database:** transaction locks selected post `FOR UPDATE`; checks existence/publication/legacy eligibility and ownership. Inserts `cms_audit_logs` (`blog.deleted`, old slug/title), then DELETEs `cms_blog_posts`. Schema cascades remove that post's `cms_blog_post_tags`, `cms_blog_versions`, and `cms_blog_review_events`; referenced taxonomy, media and audit remain. No media deletion or cache revalidation.
- **Atomicity/concurrency:** audit and post deletion are in one transaction; cascade effects are database-enforced and occur with delete. Row lock serializes competing row operations. No durable `blog.permanently_deleted` marker is written; endpoint excludes legacyKey rows.
- **Responses/errors:** 200 `{data:{deleted:true}}`; 401/403; 404 invalid/missing; 409 eligible-state errors: imported article, or article has been published and must be unpublished first. Unexpected DB errors are not caught locally.
- **Comparison:** Unlike `POST /api/admin/blogs/permanent-delete`, this single-item route only deletes never-published, nonlegacy drafts; the bulk route can permanently delete published/archived records, explicitly removes dependent history/tag links/redirects and writes durable deletion markers in its transaction.
- **Status:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/route.ts), [auth](../lib/cms/auth.ts), [UUID/permission](../lib/cms/blogs/api.ts), [workflow helper](../lib/cms/blogs/workflow.ts), [schema/FK cascades](../drizzle/schema.ts), [bulk delete comparison](../app/api/admin/blogs/permanent-delete/route.ts).

## Source-traced contracts: batch 7 (handlers 20–22)

### POST /api/admin/blogs/[id]/unpublish

- **Auth/RBAC:** mutation Origin + session + `cms.blog.publish`; actor from `requireAdmin`. UUID path; no body/query.
- **Behavior:** row-locked `cms_blog_posts` transaction. Sets status draft; clears published JSON, publishedVersion/date, featured, all scheduled fields/error and sets workflowStatus draft. Draft JSON/version and revision history remain. Inserts audit `blog.unpublished` and review event `unpublished` with previous workflow state and publishedVersion. Atomic update/audit/event.
- **Visibility/side effects:** no longer qualifies as public published article. After commit revalidates blog listing and current slug detail path. Revalidation failure can occur after committed unpublish.
- **Responses:** 200 `{data:updated row}`; 401/403; 404 invalid/missing id; unexpected DB errors uncaught. No explicit status eligibility guard: any existing row is set to draft.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/unpublish/route.ts), [auth](../lib/cms/auth.ts), [UUID](../lib/cms/blogs/api.ts), [event helper](../lib/cms/blogs/workflow.ts), [path](../lib/cms/blogs/seo.ts), [schema](../drizzle/schema.ts).

### GET /api/admin/blogs/[id]/versions

- **Auth/RBAC:** valid session plus `cms.blog.write`; GET has no Origin check. This is not publisher-only. No UUID validation or explicit article existence check.
- **Inputs/data:** awaits `id`; selects every `cms_blog_versions` row with matching postId, ordered `version DESC`. No limit/pagination and no join to publishedVersion.
- **Response/errors:** 200 `{data:rows}` no-store, including stored snapshot JSON and creator identifiers/timestamps present in table; thus historical content is exposed to any authorized Blog writer. Unknown id gives empty array. 401/403; DB errors uncaught. No writes/audit/transaction.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/versions/route.ts), [auth](../lib/cms/auth.ts), [schema](../drizzle/schema.ts).

### POST /api/admin/blogs/[id]/workflow

- **Auth/RBAC:** mutation Origin and base `cms.blog.write`; session actor required. Separately checks `cms.blog.publish` for schedule, cancel_schedule, assign, restore, and transition actions whose `TRANSITIONS` permission is publish (request_changes/approve). `submit_review` needs only write. `restore_revision` needs only write. No writer ownership check.
- **Body:** strict discriminated union on action. Supported values: `submit_review`, `request_changes`, `approve` (note max 2000 default empty, integer expectedVersion); `schedule` (offset ISO datetime, integer expectedVersion, timezone max 80 default empty); `cancel_schedule`; `assign` (writer/editor/reviewer UUID or null, optional); `restore`; `restore_revision` (version integer >=1 and integer expectedVersion). Unknown keys/actions reject with 400. Expected version is checked against current draftVersion when supplied.
- **Transitions:** `TRANSITIONS` permits submit_review from draft/changes_requested/approved ? in_review under write; request_changes from in_review/approved ? changes_requested under publish; approve from in_review ? approved under publish. These change workflow metadata only; they do not copy draft to published or make article public. Publishing is a separate route/scheduler operation.
- **Other actions:** schedule checks time > now+30s, validates current draft with articleSchema, requires category/author text and valid slug, then records scheduledFor/scheduledVersion. Cancel requires existing schedule. Assign validates provided IDs refer to active admin_users (does not check their role/permission); omitted fields remain unchanged. Restore only archived rows and changes status/workflow to draft. Restore_revision reads selected snapshot; validates with articleSchema, preserves server-owned legacySource, syncs relations (if invalid relations, implementation clears author/category/tag IDs as fallback), creates a NEW draft version, resets workflow to draft; published JSON/version remain untouched.
- **Database/atomicity:** one transaction locks cms_blog_posts row FOR UPDATE; action writes, audit (`cms_audit_logs` action `blog.<action>`), review events via `recordEvent`, and final row read are transactional. Tables include cms_blog_posts, cms_blog_review_events, cms_audit_logs; schedule reads/updates article JSON, assignment reads admin_users; revision restore reads/writes cms_blog_versions and relations helper may touch author/category/country/tag and cms_blog_post_tags. No advisory lock. Row lock plus expectedVersion protects only actions carrying expectedVersion; assignment/cancel/restore have no version token but serialize on row lock.
- **Responses/errors:** 200 `{data:updated row}` no-store. 400 invalid union, required change note, future schedule, invalid draft/required fields, invalid assignment ids, invalid revision. 401/403 auth/permission. 404 missing article or revision. 409 stale expectedVersion, invalid transition, not scheduled, restore on non-archived. Unexpected transaction errors are not caught locally. No cache revalidation in this route, including schedule/restore; scheduler/publication paths handle later publication separately.
- **Status/evidence:** SOURCE VERIFIED; runtime NOT VERIFIED. [route](../app/api/admin/blogs/[id]/workflow/route.ts), [TRANSITIONS/relations/events/versionSnapshot](../lib/cms/blogs/workflow.ts), [article schema](../lib/cms/blogs/validation.ts), [slug helper](../lib/cms/blogs/api.ts), [auth](../lib/cms/auth.ts), [schema](../drizzle/schema.ts).
