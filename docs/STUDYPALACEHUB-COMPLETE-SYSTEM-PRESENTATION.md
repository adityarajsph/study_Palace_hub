# StudyPalaceHub — Complete System Presentation

**Audience:** management, technical leads and developers. **Presentation time:** approximately 20–30 minutes, with technical appendices.

## Executive presentation guide

| Sequence | Topic | Speaker note |
|---|---|---|
| 1 | Purpose | SPH informs prospective MBBS-abroad students and gives staff a CMS for site content and enquiries. |
| 2 | Architecture | Public pages and admin editors share one Next.js application, server-side services, PostgreSQL and media storage. |
| 3 | Technology | Next.js/React render the site; TypeScript and Drizzle structure server code and database access; Zod validates inputs. |
| 4 | Authentication | Admin sessions are signed and database-backed; permissions are checked on the server. |
| 5 | Data model | Catalog, pages, blogs, events, galleries, leads and audit data have separate table families. |
| 6 | Publishing | Draft and public representations differ; each feature has its own publication rules. |
| 7 | Example | Follow an article from editor save through publication to the visitor-facing page. |
| 8 | Operations | Isolated test infrastructure exists; production services still require owner verification. |

## 1. Project overview

StudyPalaceHub is a single-organization MBBS-abroad education consultancy website. Visitors browse countries, universities, articles, events and galleries, and submit enquiries. Staff use the Admin CMS to manage structured records and public content without changing application code. Public pages render published content; administrators work with drafts and operational records behind authenticated routes.

```mermaid
flowchart TB
 SPH[StudyPalaceHub] --> Public[Public website]
 SPH --> Admin[Admin CMS]
 Public --> App[Next.js application]
 Admin --> App
 App --> API[Route handlers and services]
 API --> DB[(PostgreSQL)]
 API --> Media[Local development / S3 media]
 App --> YouTube[YouTube embeds]
 API --> Email[SMTP notification outbox]
```

Implemented modules include Homepage, Website Pages, Countries, Universities, Country Posts, Blogs, Events, Gallery, Media Library, Leads, Navbar and Footer. Admin user/role management has tables and permission enforcement but no management UI. Web Stories remain mostly hardcoded placeholder content. Production readiness is not established.

## 2. System architecture

```mermaid
flowchart LR
 Visitor --> Page[Next.js public route]
 Page --> Reader[Server-side content reader]
 Reader --> Drizzle[Drizzle data access]
 Admin --> Login[Admin login]
 Login --> Session[Signed DB session]
 Session --> Editor[Dashboard and React editor]
 Editor --> Handler[Protected API handler]
 Handler --> Guard[RBAC + validation]
 Guard --> Service[Feature service]
 Service --> Drizzle
 Drizzle --> PG[(PostgreSQL)]
 Service --> Cache[Path revalidation]
 Cache --> Page
 Service --> Store[Media adapter]
```

`app/(site)` contains public routes; route-group parentheses do not appear in URLs. `app/admin` contains protected screens, and `app/api` contains HTTP handlers. Server components can call server-side readers directly; they do not all need to call the application’s own HTTP API. Browser editors use same-origin API routes. `components` contains UI and renderers; `lib` contains auth, validation, services and storage; `drizzle` is the schema/migration layer. `getDb()` in `drizzle/index.ts` supplies a lazily created pooled client.

## 3. Technology and project structure

The package manifest declares Next.js 16, React 19, TypeScript 5, Tailwind CSS 4, Drizzle ORM, PostgreSQL drivers, Zod, Tiptap, Zustand, AWS S3 SDK, Nodemailer, Playwright and ESLint. Docker Compose targets PostgreSQL 17 for local development. See `package.json`, `docker-compose.yml`, `next.config.ts` and `drizzle.config.ts` for exact declarations.

| Directory | Responsibility |
|---|---|
| `app/` | Public/admin pages, layouts and API routes |
| `components/` | Public sections, CMS editors and shared UI |
| `lib/` | Authentication, CMS services, leads, SEO, storage and validation |
| `drizzle/` | Database schema and migrations |
| `scripts/` | Test, seed, audit and maintenance utilities |
| `public/` | Static assets and public local uploads |
| `storage/` | Private local media originals |
| `store/` | Client preview state |
| `docs/` | Project maps, guides and this presentation |

## 4. Database schema

`drizzle/schema.ts` declares 38 PostgreSQL tables. The following inventory is extracted from the schema-derived [database guide](07-DATABASE-DOCUMENTATION.md); the schema file is authoritative for exact types, defaults and constraints. Live PostgreSQL metadata was not inspected.

Column declarations extracted from schema.ts; constraints and composite keys remain in the canonical table map and schema callbacks. This is not introspection of the deployed database.

## countries

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `text("name").notNull(),` |
| slug | `text("slug").notNull(),` |
| countryCode | `text("country_code"),` |
| flag | `text("flag"),` |
| description | `text("description"),` |
| shortDescription | `text("short_description"),` |
| featuredImage | `text("featured_image"),` |
| isActive | `boolean("is_active").default(true).notNull(),` |
| sortOrder | `integer("sort_order").default(0).notNull(),` |
| seoTitle | `text("seo_title"),` |
| seoDescription | `text("seo_description"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## universities

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `text("name").notNull(),` |
| slug | `text("slug").notNull(),` |
| country | `text("country").notNull(),` |
| countryId | `uuid("country_id").notNull().references(() => countries.id, { onDelete: "restrict", onUpdate: "cascade" }),` |
| description | `text("description"),` |
| featuredImage | `text("featured_image"),` |
| logo | `text("logo"),` |
| establishedYear | `integer("established_year"),` |
| universityType | `text("university_type"),` |
| city | `text("city"),` |
| website | `text("website"),` |
| tuitionFee | `integer("tuition_fee"),` |
| published | `boolean("published").default(false).notNull(),` |
| sortOrder | `integer("sort_order").default(0).notNull(),` |
| seoTitle | `text("seo_title"),` |
| seoDescription | `text("seo_description"),` |
| createdAt | `timestamp("created_at").defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at").defaultNow().notNull(),` |

## users

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| email | `text("email").notNull(),` |
| password | `text("password").notNull(),` |
| createdAt | `timestamp("created_at").defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at").defaultNow().notNull(),` |

## admin_users

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| fullName | `varchar("full_name", { length: 150 }),` |
| email | `varchar("email", { length: 255 }).notNull(),` |
| passwordHash | `text("password_hash").notNull(),` |
| isActive | `boolean("is_active").default(true),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow(),` |

## admin_roles

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `varchar("name", { length: 100 }).notNull(),` |
| description | `text("description"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow(),` |

## admin_permissions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| permissionKey | `varchar("permission_key", { length: 150 }).notNull(),` |
| description | `text("description"),` |

## admin_user_roles

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| userId | `uuid("user_id").notNull(),` |
| roleId | `uuid("role_id").notNull(),` |

## admin_role_permissions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| roleId | `uuid("role_id").notNull(),` |
| permissionId | `uuid("permission_id").notNull(),` |

## cms_media

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| fileName | `varchar("file_name", { length: 255 }).notNull(),` |
| fileUrl | `text("file_url").notNull(),` |
| mimeType | `varchar("mime_type", { length: 100 }),` |
| fileSize | `bigint("file_size", { mode: "number" }),` |
| uploadedBy | `uuid("uploaded_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow(),` |
| originalName | `varchar("original_name", { length: 255 }),` |
| altText | `text("alt_text").notNull().default(""),` |
| caption | `text("caption"),` |
| folder | `varchar("folder", { length: 255 }).notNull().default("/"),` |
| storageKey | `text("storage_key"),` |
| storageProvider | `varchar("storage_provider", { length: 20 }).notNull().default("local"),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |
| width | `integer("width"),` |
| height | `integer("height"),` |
| originalSize | `bigint("original_size", { mode: "number" }),` |
| originalMimeType | `varchar("original_mime_type", { length: 100 }),` |
| optimization | `jsonb("optimization").$type<Record<string, unknown>>(),` |

## cms_content

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| type | `text("type").notNull(),` |
| slug | `text("slug").notNull(),` |
| title | `text("title").notNull(),` |
| status | `text("status").default("draft").notNull(),` |
| data | `jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),` |
| sortOrder | `integer("sort_order").notNull().default(0),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_page_overrides

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| type | `text("type").notNull(),` |
| slug | `text("slug").notNull(),` |
| data | `jsonb("data").$type<Record<string, Record<string, unknown>>>().default({}).notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_pages

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| title | `varchar("title", { length: 255 }).notNull(),` |
| slug | `varchar("slug", { length: 255 }).notNull(),` |
| description | `text("description"),` |
| status | `varchar("status", { length: 20 }).default("draft").notNull(),` |
| createdBy | `uuid("created_by"),` |
| updatedBy | `uuid("updated_by"),` |
| publishedAt | `timestamp("published_at", { withTimezone: true }),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |
| countryId | `uuid("country_id"),` |
| featuredImage | `text("featured_image"),` |
| contentType | `varchar("content_type", { length: 20 }).default("post").notNull(),` |
| universityId | `uuid("university_id"),` |

## cms_sections

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| pageId | `uuid("page_id").notNull(),` |
| sectionType | `varchar("section_type", { length: 100 }).notNull(),` |
| sectionName | `varchar("section_name", { length: 150 }),` |
| content | `jsonb("content").$type<Record<string, unknown>>().default({}).notNull(),` |
| sortOrder | `integer("sort_order").default(0).notNull(),` |
| isVisible | `boolean("is_visible").default(true).notNull(),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_seo

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| pageId | `uuid("page_id").notNull(),` |
| metaTitle | `varchar("meta_title", { length: 255 }),` |
| metaDescription | `text("meta_description"),` |
| metaKeywords | `text("meta_keywords"),` |
| canonicalUrl | `text("canonical_url"),` |
| ogImage | `text("og_image"),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_page_versions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| pageId | `uuid("page_id").notNull(),` |
| versionNumber | `integer("version_number").notNull(),` |
| snapshot | `jsonb("snapshot").$type<Record<string, unknown>>().notNull(),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_blog_authors

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull().unique(),` |
| name | `varchar("name", { length: 200 }).notNull(),` |
| designation | `varchar("designation", { length: 200 }).notNull().default(""),` |
| bio | `text("bio").notNull().default(""),` |
| qualifications | `text("qualifications").notNull().default(""),` |
| photo | `text("photo").notNull().default(""),` |
| social | `jsonb("social").$type<Record<string, string>>().notNull().default({}),` |
| status | `varchar("status", { length: 20 }).notNull().default("active"),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_blog_categories

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull().unique(),` |
| name | `varchar("name", { length: 160 }).notNull(),` |
| description | `text("description").notNull().default(""),` |
| kind | `varchar("kind", { length: 20 }).notNull().default("topic"),` |
| countryId | `uuid("country_id"),` |
| status | `varchar("status", { length: 20 }).notNull().default("active"),` |
| sortOrder | `integer("sort_order").notNull().default(0),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_blog_tags

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull().unique(),` |
| name | `varchar("name", { length: 120 }).notNull(),` |
| status | `varchar("status", { length: 20 }).notNull().default("active"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_blog_posts

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull().unique(),` |
| title | `varchar("title", { length: 255 }).notNull(),` |
| category | `varchar("category", { length: 120 }).notNull().default(""),` |
| author | `varchar("author", { length: 200 }).notNull().default(""),` |
| subtitle | `text("subtitle").notNull().default(""),` |
| featuredImage | `text("featured_image").notNull().default(""),` |
| status | `varchar("status", { length: 20 }).notNull().default("draft"),` |
| draft | `jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),` |
| published | `jsonb("published").$type<Record<string, unknown>>(),` |
| draftVersion | `integer("draft_version").notNull().default(1),` |
| publishedVersion | `integer("published_version"),` |
| seo | `jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),` |
| createdBy | `uuid("created_by"), updatedBy: uuid("updated_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |
| publishedAt | `timestamp("published_at", { withTimezone: true }),` |
| authorId | `uuid("author_id"),` |
| categoryId | `uuid("category_id"),` |
| countryId | `uuid("country_id"),` |
| featured | `boolean("featured").notNull().default(false),` |
| featuredOrder | `integer("featured_order").notNull().default(0),` |
| workflowStatus | `varchar("workflow_status", { length: 30 }).notNull().default("draft"),` |
| writerId | `uuid("writer_id"), editorId: uuid("editor_id"), reviewerId: uuid("reviewer_id"),` |
| reviewNotes | `text("review_notes").notNull().default(""),` |
| scheduledFor | `timestamp("scheduled_for", { withTimezone: true }),` |
| scheduledVersion | `integer("scheduled_version"),` |
| scheduledBy | `uuid("scheduled_by"),` |
| scheduleError | `text("schedule_error"),` |
| legacyKey | `varchar("legacy_key", { length: 160 }).unique(),` |

## cms_blog_post_tags

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| postId | `uuid("post_id").notNull(),` |
| tagId | `uuid("tag_id").notNull(),` |

## cms_blog_review_events

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| postId | `uuid("post_id").notNull(),` |
| adminId | `uuid("admin_id"),` |
| action | `varchar("action", { length: 40 }).notNull(),` |
| fromStatus | `varchar("from_status", { length: 30 }),` |
| toStatus | `varchar("to_status", { length: 30 }),` |
| version | `integer("version"),` |
| note | `text("note").notNull().default(""),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_blog_versions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| postId | `uuid("post_id").notNull(),` |
| version | `integer("version").notNull(),` |
| snapshot | `jsonb("snapshot").$type<Record<string, unknown>>().notNull(),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_events

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull().unique(),` |
| title | `varchar("title", { length: 255 }).notNull(),` |
| subtitle | `text("subtitle").notNull().default(""),` |
| category | `varchar("category", { length: 120 }).notNull().default(""),` |
| city | `varchar("city", { length: 120 }).notNull().default(""),` |
| state | `varchar("state", { length: 120 }).notNull().default(""),` |
| country | `varchar("country", { length: 120 }).notNull().default("India"),` |
| venueName | `varchar("venue_name", { length: 200 }).notNull().default(""),` |
| venueAddress | `text("venue_address").notNull().default(""),` |
| startAt | `timestamp("start_at", { withTimezone: true }),` |
| endAt | `timestamp("end_at", { withTimezone: true }),` |
| timezone | `varchar("timezone", { length: 60 }).notNull().default("Asia/Kolkata"),` |
| featuredImage | `text("featured_image").notNull().default(""),` |
| eventMode | `varchar("event_mode", { length: 20 }).notNull().default("offline"),` |
| registrationOpen | `boolean("registration_open").notNull().default(true),` |
| lifecycleOverride | `varchar("lifecycle_override", { length: 20 }).notNull().default("none"),` |
| status | `varchar("status", { length: 20 }).notNull().default("draft"),` |
| draft | `jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),` |
| published | `jsonb("published").$type<Record<string, unknown>>(),` |
| draftVersion | `integer("draft_version").notNull().default(1),` |
| publishedVersion | `integer("published_version"),` |
| seo | `jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),` |
| scheduledFor | `timestamp("scheduled_for", { withTimezone: true }),` |
| scheduledVersion | `integer("scheduled_version"),` |
| scheduledBy | `uuid("scheduled_by"),` |
| scheduleError | `text("schedule_error"),` |
| createdBy | `uuid("created_by"), updatedBy: uuid("updated_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |
| publishedAt | `timestamp("published_at", { withTimezone: true }),` |

## cms_event_versions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| eventId | `uuid("event_id").notNull(),` |
| version | `integer("version").notNull(),` |
| snapshot | `jsonb("snapshot").$type<Record<string, unknown>>().notNull(),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_event_review_events

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| eventId | `uuid("event_id").notNull(),` |
| adminId | `uuid("admin_id"),` |
| action | `varchar("action", { length: 40 }).notNull(),` |
| fromStatus | `varchar("from_status", { length: 30 }),` |
| toStatus | `varchar("to_status", { length: 30 }),` |
| version | `integer("version"),` |
| note | `text("note").notNull().default(""),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_event_registrations

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| eventId | `uuid("event_id").notNull(),` |
| fullName | `varchar("full_name", { length: 200 }).notNull(),` |
| email | `varchar("email", { length: 254 }).notNull(),` |
| phone | `varchar("phone", { length: 40 }).notNull(),` |
| city | `varchar("city", { length: 120 }).notNull().default(""),` |
| courseInterest | `varchar("course_interest", { length: 150 }).notNull().default(""),` |
| message | `text("message").notNull().default(""),` |
| status | `varchar("status", { length: 20 }).notNull().default("new"),` |
| consent | `boolean("consent").notNull().default(false),` |
| idempotencyKey | `uuid("idempotency_key").notNull(),` |
| ipHash | `varchar("ip_hash", { length: 64 }),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_blog_templates

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `varchar("name", { length: 160 }).notNull().unique(),` |
| components | `jsonb("components").$type<Record<string, unknown>[]>().notNull().default([]),` |
| createdBy | `uuid("created_by"), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_page_universities

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| pageId | `uuid("page_id").notNull(),` |
| universityId | `uuid("university_id").notNull(),` |
| sortOrder | `integer("sort_order").default(0).notNull(),` |

## cms_page_redirects

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| oldPath | `text("old_path").notNull(),` |
| newPath | `text("new_path").notNull(),` |
| pageId | `uuid("page_id"),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_audit_logs

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| adminId | `uuid("admin_id"),` |
| action | `varchar("action", { length: 100 }).notNull(),` |
| entityType | `varchar("entity_type", { length: 100 }),` |
| entityId | `uuid("entity_id"),` |
| oldValues | `jsonb("old_values").$type<Record<string, unknown>>(),` |
| newValues | `jsonb("new_values").$type<Record<string, unknown>>(),` |
| ipAddress | `inet("ip_address"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_component_templates

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `varchar("name", { length: 150 }).notNull(),` |
| sectionType | `varchar("section_type", { length: 100 }).notNull(),` |
| label | `varchar("label", { length: 150 }).notNull(),` |
| content | `jsonb("content").$type<Record<string, unknown>>().default({}).notNull(),` |
| createdBy | `uuid("created_by"),` |
| approvedBy | `uuid("approved_by"),` |
| approvedAt | `timestamp("approved_at", { withTimezone: true }).defaultNow().notNull(),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## leads

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| leadNumber | `bigint("lead_number", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),` |
| leadType | `varchar("lead_type", { length: 30 }).notNull(),` |
| formKey | `varchar("form_key", { length: 50 }).notNull(),` |
| sourceLabel | `varchar("source_label", { length: 200 }),` |
| sourcePage | `varchar("source_page", { length: 500 }),` |
| fullName | `varchar("full_name", { length: 200 }),` |
| email | `varchar("email", { length: 254 }),` |
| phone | `varchar("phone", { length: 40 }),` |
| interestedCountry | `varchar("interested_country", { length: 150 }),` |
| interestedUniversity | `varchar("interested_university", { length: 250 }),` |
| course | `varchar("course", { length: 150 }),` |
| message | `text("message"),` |
| details | `jsonb("details").$type<Record<string, string &#124; boolean>>().default({}).notNull(),` |
| status | `varchar("status", { length: 20 }).default("new").notNull(),` |
| adminNotes | `text("admin_notes"),` |
| assignedTo | `uuid("assigned_to"),` |
| idempotencyKey | `uuid("idempotency_key").notNull(),` |
| ipHash | `varchar("ip_hash", { length: 64 }),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## lead_notifications

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| leadId | `uuid("lead_id").notNull(),` |
| channel | `varchar("channel", { length: 20 }).default("email").notNull(),` |
| status | `varchar("status", { length: 20 }).default("pending").notNull(),` |
| attempts | `integer("attempts").default(0).notNull(),` |
| lastError | `varchar("last_error", { length: 300 }),` |
| nextAttemptAt | `timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),` |
| lockedAt | `timestamp("locked_at", { withTimezone: true }),` |
| sentAt | `timestamp("sent_at", { withTimezone: true }),` |
| messageId | `varchar("message_id", { length: 300 }),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),` |

## admin_sessions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| adminId | `uuid("admin_id").notNull(),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |
| expiresAt | `timestamp("expires_at", { withTimezone: true }).notNull(),` |
| revokedAt | `timestamp("revoked_at", { withTimezone: true }),` |

## admin_login_attempts

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| emailHash | `varchar("email_hash", { length: 64 }).notNull(),` |
| ipHash | `varchar("ip_hash", { length: 64 }),` |
| succeeded | `boolean("succeeded").default(false).notNull(),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),` |

## cms_gallery_categories

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| name | `varchar("name", { length: 120 }).notNull(),` |
| slug | `varchar("slug", { length: 120 }).notNull(),` |
| description | `text("description").notNull().default(""),` |
| sortOrder | `integer("sort_order").notNull().default(0),` |
| isVisible | `boolean("is_visible").notNull().default(true),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |

## cms_gallery_albums

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| slug | `varchar("slug", { length: 160 }).notNull(),` |
| title | `varchar("title", { length: 255 }).notNull(),` |
| categoryId | `uuid("category_id").notNull(),` |
| albumDate | `date("album_date"),` |
| location | `varchar("location", { length: 200 }).notNull().default(""),` |
| coverUrl | `text("cover_url").notNull().default(""),` |
| photoCount | `integer("photo_count").notNull().default(0),` |
| status | `varchar("status", { length: 20 }).notNull().default("draft"),` |
| featured | `boolean("featured").notNull().default(false),` |
| draft | `jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),` |
| published | `jsonb("published").$type<Record<string, unknown>>(),` |
| draftVersion | `integer("draft_version").notNull().default(1),` |
| publishedVersion | `integer("published_version"),` |
| seo | `jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),` |
| createdBy | `uuid("created_by"), updatedBy: uuid("updated_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |
| updatedAt | `timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),` |
| publishedAt | `timestamp("published_at", { withTimezone: true }),` |

## cms_gallery_versions

| Property | Declaration (type, nullability, default and inline references) |
|---|---|
| id | `uuid("id").defaultRandom().primaryKey(),` |
| albumId | `uuid("album_id").notNull(),` |
| versionNumber | `integer("version_number").notNull(),` |
| content | `jsonb("content").$type<Record<string, unknown>>().notNull(),` |
| seo | `jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),` |
| createdBy | `uuid("created_by"),` |
| createdAt | `timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),` |

```mermaid
erDiagram
  countries ||--o{ universities : contains
  universities |o--o| cms_pages : owns
  cms_pages ||--o{ cms_sections : contains
  cms_pages ||--o{ cms_page_versions : versions
  cms_gallery_categories ||--o{ cms_gallery_albums : groups
  cms_gallery_albums ||--o{ cms_gallery_versions : versions
  admin_users ||--o{ admin_sessions : owns
  cms_events ||--o{ cms_event_registrations : receives
  leads ||--o{ lead_notifications : queues
```

Additional FK relationships and application-level JSON references: [canonical database map](../DATABASE_MAP.md).

## 5. Data storage and relationships

The preceding table-by-table inventory includes source-extracted column declarations for every declared table. `DATABASE_MAP.md` documents key constraints and delete behavior. A foreign key points from child to parent; CASCADE is directional. Some content/media relationships are JSON URLs checked by application services, not PostgreSQL foreign keys.

```mermaid
erDiagram
 admin_users ||--o{ admin_user_roles : assigned
 admin_roles ||--o{ admin_user_roles : grants
 admin_roles ||--o{ admin_role_permissions : grants
 admin_permissions ||--o{ admin_role_permissions : assigned
 admin_users ||--o{ admin_sessions : owns
 countries ||--o{ universities : contains
 countries ||--o{ cms_pages : relates
 universities ||--o| cms_pages : composed_page
 cms_pages ||--o{ cms_sections : contains
 cms_pages ||--o{ cms_page_versions : revisions
 cms_blog_posts ||--o{ cms_blog_versions : revisions
 cms_blog_posts ||--o{ cms_blog_review_events : workflow
 cms_blog_posts ||--o{ cms_blog_post_tags : tags
 cms_blog_tags ||--o{ cms_blog_post_tags : links
 cms_events ||--o{ cms_event_registrations : registrations
 cms_events ||--o{ cms_event_versions : revisions
 cms_gallery_categories ||--o{ cms_gallery_albums : groups
 cms_gallery_albums ||--o{ cms_gallery_versions : revisions
 leads ||--o{ lead_notifications : outbox
```

Examples: deleting a page cascades to its sections/SEO/versions; a university’s country relationship restricts deleting a country; event registrations restrict event deletion; leads cascade to notification rows. These are source-declared rules, not live DB verification.

| Data | Table or storage | Notes |
|---|---|---|
| Admin identity/hash | `admin_users` | Salted scrypt hash, no plaintext password |
| Session | `admin_sessions` + signed cookie | Database row enables revocation/expiry |
| Roles | `admin_roles`, `admin_permissions`, join tables | RBAC graph |
| Catalog | `countries`, `universities` | Canonical records |
| Pages | `cms_pages`, `cms_sections`, `cms_seo`, `cms_page_versions` | Sections and snapshots use JSONB |
| Blog | `cms_blog_posts` and taxonomy/version/event tables | Draft and published JSON snapshots |
| Media metadata | `cms_media` | Binary stored separately |
| Media binary | Local or S3-compatible storage | Originals use private storage prefix |
| Events | `cms_events`, registration/version tables | Registrations include personal details |
| Leads | `leads`, `lead_notifications` | Lead plus notification outbox |
| Admin activity | `cms_audit_logs` | Includes selected durable deletion markers |

## 6. Authentication and security

Admin passwords use Node scrypt (`lib/cms/password.ts`). Login creates an `admin_sessions` row and signed `sp_admin_session` cookie with an eight-hour expiry. Validation checks the signature, expiry, database session, revocation and active account. Direct navigation to `/admin/dashboard` works while that valid session exists; it is continued authenticated access. Server pages and APIs must check auth independently. `authorizeAdmin` checks Origin for mutations, validates the session, and checks the requested permission. Roles grant named permissions through join tables. Login throttles failed attempts and stores keyed hashes of identifiers.

```mermaid
sequenceDiagram
 Admin->>Login: credentials + same-site Origin
 Login->>DB: verify password, create session
 Login-->>Admin: signed HttpOnly cookie
 Admin->>ProtectedRoute: request with cookie
 ProtectedRoute->>DB: validate session and permission
 ProtectedRoute-->>Admin: page/data or 401/403
```

CSP and other headers are configured in `next.config.ts`; HTTPS/HSTS behavior depends on deployment configuration. Media path checks and private-original storage are implemented in `lib/cms/storage.ts`. This source review is not a penetration test.

## 7. CMS workflows

A common page workflow is editor → validation → protected API → service → draft/version write → preview → publish transaction → audit → path revalidation → public renderer. It is not universal: Blog, Events and Gallery have dedicated workflow models; media is immediate; Country and University catalog records use publication flags. The `CMS_WORKFLOW.md` and `COMPONENT_MAP.md` provide exact feature paths.

| Module | Admin route | Public route | Data/workflow summary |
|---|---|---|---|
| Homepage | `/admin/dashboard/main-page` | `/` | Single page document; draft, preview, publish, unpublish |
| Countries | dashboard countries workspace | `/countries/[slug]` | Catalog plus composed landing page; ordering/deactivation |
| Country Posts | `/admin/dashboard/posts` | `/posts` and MBBS-abroad routes | Page records, sections, SEO and university links |
| Universities | dashboard universities/builder | `/mbbs-abroad/[slug]/[universitySlug]` | Catalog entry plus composed page |
| Blogs | `/admin/dashboard/blogs` | `/collections/blog` | Draft/published snapshots, reviews, schedules and redirects |
| Events | `/admin/dashboard/events` | `/collections/events` | Draft/published, registration, cancellation and schedules |
| Collections | website-page editor | `/collections` family | Listing/overview views composed from feature data |
| Gallery | `/admin/dashboard/gallery` | `/gallery/images` | Album components, revisions and category ordering |
| Media | `/admin/dashboard/media` | referenced in pages | Upload, metadata and reference-guarded deletion |
| Website Pages | `/admin/dashboard/pages/[page]` | configured site routes | Generic page editor with per-page specs |
| Leads | `/admin/dashboard/leads` | public forms | Search/status/assignment/notes; no delete UI |
| Navbar/Footer | global dashboard editors | shared layout | Separate global documents and publication |

### Representative end-to-end examples

**Blog:** editor submits article and expected draft version → `articleSchema` validates → API checks `cms.blog.write` → transaction validates slug/media/taxonomy → writes draft, tag links, revision, audit and review event → publisher publishes separately → published reader serves public snapshot.

**Country/university:** staff maintain canonical country and university rows → country FK ensures association → university builder saves page sections and versions → publication revalidates public route → visitor receives published page or feature-specific fallback.

**Event registration:** visitor submits to `POST /api/events/[slug]/register` with consent/idempotency key → validation checks event state → registration/lead/outbox are saved → admin processes registration → notification worker sends mail when configured.

**Gallery:** album draft references Media Library assets → save creates version → publish copies validated content into live representation and revalidates listing/detail/sitemap → deletion removes album-owned records while preserving shared media.

**Lead:** public form posts to `/api/leads` → schema/origin/rate checks → lead/outbox records → staff update assignment/status → worker retries configured SMTP delivery.

**Homepage/global layout:** staff save a draft document → preview → publish or unpublish → route/layout revalidation → public shell renders published content or built-in defaults where implemented.

## 8. API and request flow

Current static inventory reports 84 API route files, 75 route templates and 113 handler exports/method-path pairs. Counts arise from source file/export scanning and do not prove runtime route uniqueness. At the latest checkpoint, 22 contracts are source-verified, 91 remain untraced and none are runtime-verified. The contract campaign is incomplete; consult `08-API-DOCUMENTATION.md` and `VERIFICATION.md` for handler evidence. Server-rendered readers may access services/DB directly rather than making HTTP requests to their own app.

## 9. Transactions, audit and side effects

A database transaction groups SQL writes into commit/rollback; it does not automatically include cache invalidation, email or external storage. The Blog importer uses one transaction per article, so an error on a later article does not undo earlier articles. Blog permanent deletion commits row/related-record removal and audit markers atomically, then revalidates paths after commit. Other module guarantees differ. Some direct write-then-audit handlers can partially succeed if the audit insert fails. Source reference: `lib/cms/blogs/legacy.ts`, `app/api/admin/blogs/permanent-delete/route.ts`, and `docs/08-API-DOCUMENTATION.md`.

```mermaid
flowchart TD
 Request --> Tx[Database transaction]
 Tx --> Writes[Content + relations + audit]
 Writes --> Commit{Commit?}
 Commit -->|No| Rollback[Database changes rolled back]
 Commit -->|Yes| Reval[Cache/path revalidation]
 Reval --> OK[Response]
 Reval --> Err[May fail after committed change]
```

## 10. Media and video

`cms_media` stores file metadata; local development stores public files below `public/uploads/cms` and private originals under `storage/cms-private`. Production requires S3-compatible storage; public and private object prefixes differ. CMS content can refer to media by URL; services check references before deletion. YouTube rendering uses `CoordinatedVideoFrame` and a shared API loader/coordinator to pause other registered players. Mobile playback and third-party telemetry are not certified by this presentation.

## 11. Testing and deployment

`TESTING_MAP.md` documents scripts and the guarded test DB. Mutation tests use a database ending `_test`, marker table, advisory lock and isolated test server (normally port 3200). Historical reports are evidence about their snapshot, not a current run. This presentation did not run tests.

Development uses npm scripts in `package.json`, local PostgreSQL and private local environment configuration. Production build/start are `npm run build` and `npm run start`. A deployment requires PostgreSQL, migrations, persistent S3, private secrets, real SMTP, authenticated scheduler/cron, HTTPS/domain, backups and tested restore, monitoring, logging and rollback procedures. These infrastructure items are not verified/configured by this documentation pass. No production-readiness claim is made.

## 12. Status and limitations

| Area | Evidence |
|---|---|
| Schema | 38 declared tables in Drizzle; live PostgreSQL not inspected |
| APIs | 22 source-verified / 91 untraced / 0 runtime-verified at latest checkpoint |
| CMS | Multiple modules implemented; completeness differs; source-oriented maps available |
| Security | Core auth/RBAC/Origin/validation/header code inspected; deployment behavior unverified |
| Testing | Isolation design and scripts documented; no tests run for this presentation |
| Production | SMTP, S3 policy, HTTPS, cron, backup/restore and monitoring need owner verification |
| Limitations | Admin role UI absent; Web Stories CRUD absent; business content/factual review may need owner input |

## 13. Glossary

| Term | Meaning |
|---|---|
| Frontend / backend | Browser UI / server handlers, services and database access |
| API / REST | Defined request-response interface / resource-oriented HTTP conventions |
| PostgreSQL | Relational database storing rows and JSONB values |
| Drizzle ORM | TypeScript schema/query layer for PostgreSQL |
| Table, row, column | Data collection, record and field |
| Primary key / foreign key | Unique row identifier / database-enforced reference |
| Index / unique constraint | Lookup aid / rule preventing duplicate key values |
| Transaction / advisory lock | Atomic DB operation group / application-coordinated PostgreSQL lock |
| CMS | Staff content management system |
| Draft / published | Editable state / public revision; rules vary by module |
| Audit log | Record of selected administrative actions |
| Session / cookie | Server-validated login state / browser-carried token |
| RBAC | Role-based access control |
| JSONB | PostgreSQL JSON document type |
| Media reference | Content URL/key pointing to separately stored file |
| Dynamic route | Route with runtime segment, such as `/countries/[slug]` |

## Source references and evidence limits

Primary sources: `drizzle/schema.ts`, `drizzle/migrations/`, `app/(site)/`, `app/admin/`, `app/api/`, `components/`, `lib/cms/auth.ts`, `lib/cms/homepage/store.ts`, `lib/cms/blogs/`, `lib/cms/events/`, `lib/cms/gallery/`, `lib/cms/storage.ts`, `lib/leads/`, `next.config.ts`, `package.json`, `docker-compose.yml`. Canonical maps: `CODEBASE_MAP.md`, `DATABASE_MAP.md`, `API_MAP.md`, `CMS_WORKFLOW.md`, `COMPONENT_MAP.md`, `TESTING_MAP.md`, `KNOWN_ISSUES.md`, `HANDOVER.md`, and `docs/VERIFICATION.md`.

Source-inspected means implementation was reviewed; runtime-verified means exercised in a stated environment; historical means a prior report for an earlier snapshot. Live database, browser and deployment verification were not performed for this presentation.

