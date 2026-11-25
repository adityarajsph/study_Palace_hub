# DATABASE DOCUMENTATION

[Documentation index](README.md) ? Source audit: 2026-11-21

The canonical table map describes purposes, relationships, constraints and service consumers. The source-extracted column inventory below supplements it. A foreign-key ON DELETE CASCADE operates from referenced parent to referencing child; it does not cascade in both directions. Deleting a university can delete its composed page, not vice versa. No live database or migration execution was performed.

Canonical detail/source: [DATABASE_MAP.md](../DATABASE_MAP.md).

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
