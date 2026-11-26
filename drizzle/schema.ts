import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  boolean,
  jsonb,
  inet,
  bigint,
  date,
  varchar,
  index,
  uniqueIndex,
  primaryKey,
  foreignKey,
  unique,
} from "drizzle-orm/pg-core";

/** Canonical country records. cms_content remains the component/page-content store. */
export const countries = pgTable(
  "countries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    countryCode: text("country_code"),
    flag: text("flag"),
    description: text("description"),
    shortDescription: text("short_description"),
    featuredImage: text("featured_image"),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("countries_country_code_format", sql`${table.countryCode} IS NULL OR ${table.countryCode} ~ '^[A-Z]{2}$'`),
    uniqueIndex("countries_slug_unique_idx").on(table.slug),
    index("countries_active_sort_order_idx").on(table.isActive, table.sortOrder, table.name),
  ],
);

export const universities = pgTable(
  "universities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** Kept for compatibility with existing consumers; countryId is authoritative. */
    country: text("country").notNull(),
    countryId: uuid("country_id").notNull().references(() => countries.id, { onDelete: "restrict", onUpdate: "cascade" }),
    description: text("description"),
    featuredImage: text("featured_image"),
    logo: text("logo"),
    establishedYear: integer("established_year"),
    universityType: text("university_type"),
    city: text("city"),
    website: text("website"),
    tuitionFee: integer("tuition_fee"),
    published: boolean("published").default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    unique("universities_slug_key").on(table.slug),
    index("universities_country_active_sort_idx").on(table.countryId, table.published, table.sortOrder, table.name),
  ],
);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [unique("users_email_key").on(table.email)]);

/** Admin accounts and RBAC tables already present in the live PostgreSQL schema. */
export const adminUsers = pgTable("admin_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: varchar("full_name", { length: 150 }),
  email: varchar("email", { length: 255 }).notNull(),
  /** `scrypt$<salt b64>$<key b64>` - see lib/cms/password.ts */
  passwordHash: text("password_hash").notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (table) => [unique("admin_users_email_key").on(table.email)]);

export const adminRoles = pgTable("admin_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
}, (table) => [unique("admin_roles_name_key").on(table.name)]);

export const adminPermissions = pgTable("admin_permissions", {
  id: uuid("id").defaultRandom().primaryKey(),
  permissionKey: varchar("permission_key", { length: 150 }).notNull(),
  description: text("description"),
}, (table) => [unique("admin_permissions_permission_key_key").on(table.permissionKey)]);

export const adminUserRoles = pgTable("admin_user_roles", {
  userId: uuid("user_id").notNull(),
  roleId: uuid("role_id").notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.roleId], name: "admin_user_roles_pkey" }),
  foreignKey({ name: "admin_user_roles_user_id_fkey", columns: [table.userId], foreignColumns: [adminUsers.id] }).onDelete("cascade"),
  foreignKey({ name: "admin_user_roles_role_id_fkey", columns: [table.roleId], foreignColumns: [adminRoles.id] }).onDelete("cascade"),
]);

export const adminRolePermissions = pgTable("admin_role_permissions", {
  roleId: uuid("role_id").notNull(),
  permissionId: uuid("permission_id").notNull(),
}, (table) => [
  primaryKey({ columns: [table.roleId, table.permissionId], name: "admin_role_permissions_pkey" }),
  foreignKey({ name: "admin_role_permissions_role_id_fkey", columns: [table.roleId], foreignColumns: [adminRoles.id] }).onDelete("cascade"),
  foreignKey({ name: "admin_role_permissions_permission_id_fkey", columns: [table.permissionId], foreignColumns: [adminPermissions.id] }).onDelete("cascade"),
]);

/** Live media catalog; stored files stay in local/object storage, not PostgreSQL. */
export const cmsMedia = pgTable("cms_media", {
  id: uuid("id").defaultRandom().primaryKey(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  fileUrl: text("file_url").notNull(),
  mimeType: varchar("mime_type", { length: 100 }),
  fileSize: bigint("file_size", { mode: "number" }),
  uploadedBy: uuid("uploaded_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  originalName: varchar("original_name", { length: 255 }),
  altText: text("alt_text").notNull().default(""),
  caption: text("caption"),
  folder: varchar("folder", { length: 255 }).notNull().default("/"),
  storageKey: text("storage_key"),
  storageProvider: varchar("storage_provider", { length: 20 }).notNull().default("local"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  // Image metadata written by the upload optimiser (migration 0010). Null for PDFs and pre-0010 uploads.
  width: integer("width"),
  height: integer("height"),
  originalSize: bigint("original_size", { mode: "number" }),
  originalMimeType: varchar("original_mime_type", { length: 100 }),
  /** { action, usage, psnr, durationMs, thumbKey, thumbUrl, originalKey?, originalUrl?, animated, frames, ... } */
  optimization: jsonb("optimization").$type<Record<string, unknown>>(),
  /** Recoverable deletion (migration 0016): 'active' is served and selectable; 'trashed' is kept until restored or purged. */
  status: varchar("status", { length: 20 }).notNull().default("active"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: uuid("deleted_by"),
  purgeError: varchar("purge_error", { length: 120 }),
  /** Set on the older row when it is replaced by a newer upload (no foreign key: history must survive). */
  replacedBy: uuid("replaced_by"),
}, (table) => [
  foreignKey({ name: "cms_media_uploaded_by_fkey", columns: [table.uploadedBy], foreignColumns: [adminUsers.id] }),
  foreignKey({ name: "cms_media_deleted_by_fkey", columns: [table.deletedBy], foreignColumns: [adminUsers.id] }),
  check("cms_media_status_check", sql`${table.status} IN ('active', 'trashed', 'purging')`),
  index("cms_media_status_created_idx").on(table.status, table.createdAt),
  check("cms_media_dimensions_check", sql`(${table.width} IS NULL OR ${table.width} > 0) AND (${table.height} IS NULL OR ${table.height} > 0)`),
  check("cms_media_size_check", sql`${table.fileSize} IS NULL OR ${table.fileSize} >= 0`),
  // 'cloudinary' added by migration 0015 (lib/cms/storage-cloudinary.ts).
  check("cms_media_storage_provider_check", sql`${table.storageProvider} IN ('local', 's3', 'cloudinary')`),
  index("cms_media_folder_created_idx").on(table.folder, table.createdAt),
  uniqueIndex("cms_media_storage_key_idx").on(table.storageProvider, table.storageKey),
]);

/**
 * Server-issued direct-upload authorisations (migration 0016). Single use (claimed_at), short-lived (expires_at),
 * bound to one admin. The public_id is generated by the server; the browser never chooses it.
 */
export const cmsMediaUploadIntents = pgTable("cms_media_upload_intents", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminId: uuid("admin_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  publicId: text("public_id").notNull().unique(),
  resourceType: varchar("resource_type", { length: 10 }).notNull(),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  byteSize: bigint("byte_size", { mode: "number" }).notNull(),
  folder: varchar("folder", { length: 255 }).notNull(),
  usage: varchar("usage", { length: 40 }).notNull(),
  replaceMediaId: uuid("replace_media_id"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  stagingRemovedAt: timestamp("staging_removed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("cms_media_upload_intents_admin_idx").on(table.adminId, table.createdAt),
  check("cms_media_upload_intents_resource_check", sql`${table.resourceType} IN ('image', 'raw')`),
  check("cms_media_upload_intents_size_check", sql`${table.byteSize} > 0`),
]);

/** Fixed-window request counters shared by every server instance (lib/cms/rate-limit.ts). */
export const cmsRateLimits = pgTable("cms_rate_limits", {
  bucket: text("bucket").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  hits: integer("hits").notNull().default(0),
});

/** Admin-composed pages: rendered sections remain separate from canonical records. */
export const cmsContent = pgTable(
  "cms_content",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** "universities" | "countries" */
    type: text("type").notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    /** "draft" | "published" */
    status: text("status").default("draft").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("cms_content_type_slug_idx").on(table.type, table.slug),
    index("cms_content_type_status_sort_order_idx").on(table.type, table.status, table.sortOrder, table.createdAt, table.id),
  ],
);

/** Text edits for the existing code-defined pages. */
export const cmsPageOverrides = pgTable(
  "cms_page_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: text("type").notNull(),
    slug: text("slug").notNull(),
    data: jsonb("data").$type<Record<string, Record<string, unknown>>>().default({}).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("cms_page_overrides_type_slug_idx").on(table.type, table.slug)],
);

/** Legacy normalized CMS page store reused for authored posts. */
export const cmsPages = pgTable("cms_pages", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull(),
  description: text("description"),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  createdBy: uuid("created_by"),
  updatedBy: uuid("updated_by"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  countryId: uuid("country_id"),
  featuredImage: text("featured_image"),
  contentType: varchar("content_type", { length: 20 }).default("post").notNull(),
  /** A composed, reusable-component page owned by one canonical university. */
  universityId: uuid("university_id"),
}, (table) => [
  unique("cms_pages_slug_key").on(table.slug),
  foreignKey({ name: "cms_pages_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_pages_updated_by_fkey", columns: [table.updatedBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_pages_country_id_countries_id_fk", columns: [table.countryId], foreignColumns: [countries.id] }).onDelete("set null"),
  foreignKey({ name: "cms_pages_university_id_universities_id_fk", columns: [table.universityId], foreignColumns: [universities.id] }).onDelete("cascade").onUpdate("cascade"),
  check("cms_pages_content_type_check", sql`${table.contentType} IN ('post', 'page')`),
  check("cms_pages_university_type_check", sql`${table.universityId} IS NULL OR ${table.contentType} = 'page'`),
  index("cms_pages_type_status_updated_idx").on(table.contentType, table.status, table.updatedAt),
  index("cms_pages_country_idx").on(table.countryId),
  uniqueIndex("cms_pages_university_id_key").on(table.universityId).where(sql`${table.universityId} IS NOT NULL`),
]);

export const cmsSections = pgTable("cms_sections", {
  id: uuid("id").defaultRandom().primaryKey(),
  pageId: uuid("page_id").notNull(),
  sectionType: varchar("section_type", { length: 100 }).notNull(),
  sectionName: varchar("section_name", { length: 150 }),
  content: jsonb("content").$type<Record<string, unknown>>().default({}).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isVisible: boolean("is_visible").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "cms_sections_page_id_fkey", columns: [table.pageId], foreignColumns: [cmsPages.id] }).onDelete("cascade"),
  index("idx_cms_sections_page").on(table.pageId, table.sortOrder),
]);

export const cmsSeo = pgTable("cms_seo", {
  id: uuid("id").defaultRandom().primaryKey(),
  pageId: uuid("page_id").notNull(),
  metaTitle: varchar("meta_title", { length: 255 }),
  metaDescription: text("meta_description"),
  metaKeywords: text("meta_keywords"),
  canonicalUrl: text("canonical_url"),
  ogImage: text("og_image"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("cms_seo_page_id_key").on(table.pageId),
  foreignKey({ name: "cms_seo_page_id_fkey", columns: [table.pageId], foreignColumns: [cmsPages.id] }).onDelete("cascade"),
]);

export const cmsPageVersions = pgTable("cms_page_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  pageId: uuid("page_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "cms_page_versions_page_id_fkey", columns: [table.pageId], foreignColumns: [cmsPages.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_page_versions_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  uniqueIndex("cms_page_versions_page_id_version_number_key").on(table.pageId, table.versionNumber),
]);

/** Independent Collections Blog articles; country posts remain in cms_pages unchanged. */
/** Blog taxonomy and author profiles (migration 0012). Public author/category pages read only active rows. */
export const cmsBlogAuthors = pgTable("cms_blog_authors", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  designation: varchar("designation", { length: 200 }).notNull().default(""),
  bio: text("bio").notNull().default(""),
  qualifications: text("qualifications").notNull().default(""),
  photo: text("photo").notNull().default(""),
  social: jsonb("social").$type<Record<string, string>>().notNull().default({}),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("cms_blog_authors_status_check", sql`${table.status} IN ('active','archived')`),
  foreignKey({ name: "cms_blog_authors_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
]);

export const cmsBlogCategories = pgTable("cms_blog_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description").notNull().default(""),
  kind: varchar("kind", { length: 20 }).notNull().default("topic"),
  countryId: uuid("country_id"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("cms_blog_categories_kind_check", sql`${table.kind} IN ('topic','country')`),
  check("cms_blog_categories_status_check", sql`${table.status} IN ('active','archived')`),
  foreignKey({ name: "cms_blog_categories_country_id_fkey", columns: [table.countryId], foreignColumns: [countries.id] }).onDelete("set null"),
]);

export const cmsBlogTags = pgTable("cms_blog_tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [check("cms_blog_tags_status_check", sql`${table.status} IN ('active','archived')`)]);

export const cmsBlogPosts = pgTable("cms_blog_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  category: varchar("category", { length: 120 }).notNull().default(""),
  author: varchar("author", { length: 200 }).notNull().default(""),
  subtitle: text("subtitle").notNull().default(""),
  featuredImage: text("featured_image").notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  draft: jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),
  published: jsonb("published").$type<Record<string, unknown>>(),
  draftVersion: integer("draft_version").notNull().default(1),
  publishedVersion: integer("published_version"),
  seo: jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),
  createdBy: uuid("created_by"), updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  // Migration 0012. Relational mirrors of the DRAFT (admin filters); the public site reads the published JSON.
  authorId: uuid("author_id"),
  categoryId: uuid("category_id"),
  countryId: uuid("country_id"),
  /** Live featured placement: set from the published revision only, so draft edits never move the listing. */
  featured: boolean("featured").notNull().default(false),
  featuredOrder: integer("featured_order").notNull().default(0),
  workflowStatus: varchar("workflow_status", { length: 30 }).notNull().default("draft"),
  writerId: uuid("writer_id"), editorId: uuid("editor_id"), reviewerId: uuid("reviewer_id"),
  reviewNotes: text("review_notes").notNull().default(""),
  /** Exact draft version to publish at scheduledFor (both set or both null). */
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
  scheduledVersion: integer("scheduled_version"),
  scheduledBy: uuid("scheduled_by"),
  scheduleError: text("schedule_error"),
  /** Idempotency key of an imported built-in article (its original slug). */
  legacyKey: varchar("legacy_key", { length: 160 }).unique(),
}, (table) => [
  check("cms_blog_posts_status_check", sql`${table.status} IN ('draft','published','archived')`),
  check("cms_blog_posts_workflow_check", sql`${table.workflowStatus} IN ('draft','in_review','changes_requested','approved')`),
  check("cms_blog_posts_schedule_check", sql`(${table.scheduledFor} IS NULL) = (${table.scheduledVersion} IS NULL)`),
  foreignKey({ name: "cms_blog_posts_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_updated_by_fkey", columns: [table.updatedBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_author_id_fkey", columns: [table.authorId], foreignColumns: [cmsBlogAuthors.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_category_id_fkey", columns: [table.categoryId], foreignColumns: [cmsBlogCategories.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_country_id_fkey", columns: [table.countryId], foreignColumns: [countries.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_writer_id_fkey", columns: [table.writerId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_editor_id_fkey", columns: [table.editorId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_reviewer_id_fkey", columns: [table.reviewerId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_blog_posts_scheduled_by_fkey", columns: [table.scheduledBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  index("cms_blog_posts_status_updated_idx").on(table.status, table.updatedAt),
  index("cms_blog_posts_featured_idx").on(table.featured, table.featuredOrder),
  index("cms_blog_posts_author_idx").on(table.authorId),
  index("cms_blog_posts_category_idx").on(table.categoryId),
]);

export const cmsBlogPostTags = pgTable("cms_blog_post_tags", {
  postId: uuid("post_id").notNull(),
  tagId: uuid("tag_id").notNull(),
}, (table) => [
  primaryKey({ name: "cms_blog_post_tags_pkey", columns: [table.postId, table.tagId] }),
  foreignKey({ name: "cms_blog_post_tags_post_id_fkey", columns: [table.postId], foreignColumns: [cmsBlogPosts.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_blog_post_tags_tag_id_fkey", columns: [table.tagId], foreignColumns: [cmsBlogTags.id] }).onDelete("cascade"),
  index("cms_blog_post_tags_tag_idx").on(table.tagId),
]);

export const cmsBlogReviewEvents = pgTable("cms_blog_review_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull(),
  adminId: uuid("admin_id"),
  action: varchar("action", { length: 40 }).notNull(),
  fromStatus: varchar("from_status", { length: 30 }),
  toStatus: varchar("to_status", { length: 30 }),
  version: integer("version"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ name: "cms_blog_review_events_post_id_fkey", columns: [table.postId], foreignColumns: [cmsBlogPosts.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_blog_review_events_admin_id_fkey", columns: [table.adminId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  index("cms_blog_review_events_post_idx").on(table.postId, table.createdAt),
]);

export const cmsBlogVersions = pgTable("cms_blog_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull(),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ name: "cms_blog_versions_post_id_fkey", columns: [table.postId], foreignColumns: [cmsBlogPosts.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_blog_versions_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  uniqueIndex("cms_blog_versions_post_version_idx").on(table.postId, table.version),
]);

// ── Events CMS (Upcoming Events; mirrors the Blog draft/published architecture) ───────────────

/**
 * Independent Events CMS records. `draft`/`published` hold the whole editable event (metadata + components);
 * the columns above them are searchable mirrors: draft-level for admin filters, overwritten from the published
 * revision at publication so the homepage card and the details page come from the same published snapshot.
 */
export const cmsEvents = pgTable("cms_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  subtitle: text("subtitle").notNull().default(""),
  category: varchar("category", { length: 120 }).notNull().default(""),
  city: varchar("city", { length: 120 }).notNull().default(""),
  state: varchar("state", { length: 120 }).notNull().default(""),
  /** Country label of the venue; event timestamps stay absolute (timestamptz) regardless of it. */
  country: varchar("country", { length: 120 }).notNull().default("India"),
  venueName: varchar("venue_name", { length: 200 }).notNull().default(""),
  venueAddress: text("venue_address").notNull().default(""),
  /** Event window in absolute time. `endAt` must be after `startAt` when both are set. */
  startAt: timestamp("start_at", { withTimezone: true }),
  endAt: timestamp("end_at", { withTimezone: true }),
  /** IANA zone used to DISPLAY the event; Asia/Kolkata is only the default for Indian events. */
  timezone: varchar("timezone", { length: 60 }).notNull().default("Asia/Kolkata"),
  featuredImage: text("featured_image").notNull().default(""),
  /** "offline" | "online" | "hybrid" */
  eventMode: varchar("event_mode", { length: 20 }).notNull().default("offline"),
  /** Whether the public registration form accepts submissions. */
  registrationOpen: boolean("registration_open").notNull().default(true),
  /** Explicit state that wins over the time-derived lifecycle: "none" | "cancelled" | "postponed". */
  lifecycleOverride: varchar("lifecycle_override", { length: 20 }).notNull().default("none"),
  /** "draft" | "published" | "archived" */
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  draft: jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),
  published: jsonb("published").$type<Record<string, unknown>>(),
  draftVersion: integer("draft_version").notNull().default(1),
  publishedVersion: integer("published_version"),
  seo: jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),
  /** Exact draft version to publish at scheduledFor (both set or both null). */
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
  scheduledVersion: integer("scheduled_version"),
  scheduledBy: uuid("scheduled_by"),
  scheduleError: text("schedule_error"),
  createdBy: uuid("created_by"), updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  check("cms_events_status_check", sql`${table.status} IN ('draft','published','archived')`),
  check("cms_events_mode_check", sql`${table.eventMode} IN ('offline','online','hybrid')`),
  check("cms_events_lifecycle_check", sql`${table.lifecycleOverride} IN ('none','cancelled','postponed')`),
  check("cms_events_window_check", sql`${table.startAt} IS NULL OR ${table.endAt} IS NULL OR ${table.endAt} > ${table.startAt}`),
  check("cms_events_schedule_check", sql`(${table.scheduledFor} IS NULL) = (${table.scheduledVersion} IS NULL)`),
  foreignKey({ name: "cms_events_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_events_updated_by_fkey", columns: [table.updatedBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_events_scheduled_by_fkey", columns: [table.scheduledBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  index("cms_events_status_updated_idx").on(table.status, table.updatedAt),
  index("cms_events_start_at_idx").on(table.startAt),
  index("cms_events_city_idx").on(table.city),
]);

/** Exact revision snapshots of an event (same model as cms_blog_versions). */
export const cmsEventVersions = pgTable("cms_event_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").notNull(),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ name: "cms_event_versions_event_id_fkey", columns: [table.eventId], foreignColumns: [cmsEvents.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_event_versions_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  uniqueIndex("cms_event_versions_event_version_idx").on(table.eventId, table.version),
]);

/** Workflow/activity log of an event (created, draft_saved, published, cancelled, …). */
export const cmsEventReviewEvents = pgTable("cms_event_review_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").notNull(),
  adminId: uuid("admin_id"),
  action: varchar("action", { length: 40 }).notNull(),
  fromStatus: varchar("from_status", { length: 30 }),
  toStatus: varchar("to_status", { length: 30 }),
  version: integer("version"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  foreignKey({ name: "cms_event_review_events_event_id_fkey", columns: [table.eventId], foreignColumns: [cmsEvents.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_event_review_events_admin_id_fkey", columns: [table.adminId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  index("cms_event_review_events_event_idx").on(table.eventId, table.createdAt),
]);

/**
 * Event registrations (personal data; readable only with `cms.events.registrations.read`). Kept out of the
 * shared leads table because a registration belongs to one event and must never be deleted with it: the
 * event foreign key RESTRICTS deletion while registrations exist. One registration per idempotency key;
 * `ip_hash` is an HMAC of the visitor's IP used only for submission rate limiting.
 */
export const cmsEventRegistrations = pgTable("cms_event_registrations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").notNull(),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull(),
  city: varchar("city", { length: 120 }).notNull().default(""),
  courseInterest: varchar("course_interest", { length: 150 }).notNull().default(""),
  message: text("message").notNull().default(""),
  /** "new" | "contacted" | "confirmed" | "attended" | "cancelled" */
  status: varchar("status", { length: 20 }).notNull().default("new"),
  /** The visitor ticked the privacy/consent checkbox (required by the form). */
  consent: boolean("consent").notNull().default(false),
  idempotencyKey: uuid("idempotency_key").notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("cms_event_registrations_idempotency_key").on(table.idempotencyKey),
  foreignKey({ name: "cms_event_registrations_event_id_fkey", columns: [table.eventId], foreignColumns: [cmsEvents.id] }).onDelete("restrict"),
  check("cms_event_registrations_status_check", sql`${table.status} IN ('new','contacted','confirmed','attended','cancelled')`),
  index("cms_event_registrations_event_idx").on(table.eventId, table.createdAt),
  index("cms_event_registrations_status_idx").on(table.status),
  index("cms_event_registrations_ip_hash_created_idx").on(table.ipHash, table.createdAt),
]);

export const cmsBlogTemplates = pgTable("cms_blog_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  components: jsonb("components").$type<Record<string, unknown>[]>().notNull().default([]),
  createdBy: uuid("created_by"), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [foreignKey({ name: "cms_blog_templates_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null")]);

/** Explicit many-to-many links; selected universities are existing records, never copied. */
export const cmsPageUniversities = pgTable("cms_page_universities", {
  pageId: uuid("page_id").notNull(),
  universityId: uuid("university_id").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
}, (table) => [
  primaryKey({ columns: [table.pageId, table.universityId], name: "cms_page_universities_pkey" }),
  foreignKey({ name: "cms_page_universities_page_id_fkey", columns: [table.pageId], foreignColumns: [cmsPages.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_page_universities_university_id_fkey", columns: [table.universityId], foreignColumns: [universities.id] }).onDelete("restrict"),
  index("cms_page_universities_university_idx").on(table.universityId),
]);

/** Exact old-path redirects are retained when a published post slug changes. */
export const cmsPageRedirects = pgTable("cms_page_redirects", {
  id: uuid("id").defaultRandom().primaryKey(),
  oldPath: text("old_path").notNull(),
  newPath: text("new_path").notNull(),
  pageId: uuid("page_id"),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("cms_page_redirects_old_path_key").on(table.oldPath),
  foreignKey({ name: "cms_page_redirects_page_id_fkey", columns: [table.pageId], foreignColumns: [cmsPages.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_page_redirects_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  check("cms_page_redirects_paths_check", sql`${table.oldPath} LIKE '/%' AND ${table.oldPath} NOT LIKE '//%' AND position(chr(92) in ${table.oldPath}) = 0 AND ${table.newPath} LIKE '/%' AND ${table.newPath} NOT LIKE '//%' AND position(chr(92) in ${table.newPath}) = 0`),
  index("cms_page_redirects_page_idx").on(table.pageId),
]);

export const cmsAuditLogs = pgTable("cms_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminId: uuid("admin_id"),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 100 }),
  entityId: uuid("entity_id"),
  oldValues: jsonb("old_values").$type<Record<string, unknown>>(),
  newValues: jsonb("new_values").$type<Record<string, unknown>>(),
  ipAddress: inet("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "cms_audit_logs_admin_id_fkey", columns: [table.adminId], foreignColumns: [adminUsers.id] }).onDelete("set null"),
]);

/**
 * Approved, reusable university-page components. Each row is one section
 * (type + label + validated content) an admin explicitly saved after confirming
 * it contains no university-specific facts. Inserting one into a page copies it
 * into that page's editor state; templates never modify existing pages.
 */
export const cmsComponentTemplates = pgTable("cms_component_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  sectionType: varchar("section_type", { length: 100 }).notNull(),
  label: varchar("label", { length: 150 }).notNull(),
  content: jsonb("content").$type<Record<string, unknown>>().default({}).notNull(),
  createdBy: uuid("created_by"),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "cms_component_templates_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_component_templates_approved_by_fkey", columns: [table.approvedBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  check("cms_component_templates_section_type_check", sql`${table.sectionType} <> 'hero'`),
  uniqueIndex("cms_component_templates_type_name_idx").on(table.sectionType, table.name),
]);

// ── Lead management ────────────────────────────────────────────────────────────

/**
 * Website enquiries and applications (Contact Us, counselling, university/country "Free
 * Counselling", partner and newsletter forms). Personal data: readable only with `leads.read`.
 * `idempotency_key` (one per form fill, sent by the browser) makes repeated submissions of the
 * same form return the existing lead instead of creating a duplicate. `ip_hash` is an HMAC of the
 * visitor's IP (never the raw IP), used only for submission rate limiting.
 */
export const leads = pgTable("leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  /** Human-friendly reference shown to visitors and admins (SPH-000001). */
  leadNumber: bigint("lead_number", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
  leadType: varchar("lead_type", { length: 30 }).notNull(),
  formKey: varchar("form_key", { length: 50 }).notNull(),
  sourceLabel: varchar("source_label", { length: 200 }),
  sourcePage: varchar("source_page", { length: 500 }),
  fullName: varchar("full_name", { length: 200 }),
  email: varchar("email", { length: 254 }),
  phone: varchar("phone", { length: 40 }),
  interestedCountry: varchar("interested_country", { length: 150 }),
  interestedUniversity: varchar("interested_university", { length: 250 }),
  course: varchar("course", { length: 150 }),
  message: text("message"),
  /** Other submitted fields of the form (city, state, branch, organisation, …), validated per form. */
  details: jsonb("details").$type<Record<string, string | boolean>>().default({}).notNull(),
  status: varchar("status", { length: 20 }).default("new").notNull(),
  adminNotes: text("admin_notes"),
  assignedTo: uuid("assigned_to"),
  idempotencyKey: uuid("idempotency_key").notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("leads_lead_number_key").on(table.leadNumber),
  unique("leads_idempotency_key_key").on(table.idempotencyKey),
  foreignKey({ name: "leads_assigned_to_fkey", columns: [table.assignedTo], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  check("leads_status_check", sql`${table.status} in ('new', 'contacted', 'in_progress', 'converted', 'closed')`),
  check("leads_type_check", sql`${table.leadType} in ('contact', 'counselling', 'application', 'partnership', 'newsletter')`),
  index("leads_created_at_idx").on(table.createdAt),
  index("leads_status_idx").on(table.status),
  index("leads_type_idx").on(table.leadType),
  index("leads_ip_hash_created_idx").on(table.ipHash, table.createdAt),
]);

/**
 * Email notification outbox: one row per lead and channel, written in the same transaction as the
 * lead. A processor claims due rows (row locks, so two processors never send the same row), sends,
 * and records the result; failures are retried with backoff. `sent` means the SMTP server accepted
 * the message, never merely queued.
 */
export const leadNotifications = pgTable("lead_notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  leadId: uuid("lead_id").notNull(),
  channel: varchar("channel", { length: 20 }).default("email").notNull(),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  lastError: varchar("last_error", { length: 300 }),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  messageId: varchar("message_id", { length: 300 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("lead_notifications_lead_channel_key").on(table.leadId, table.channel),
  foreignKey({ name: "lead_notifications_lead_id_fkey", columns: [table.leadId], foreignColumns: [leads.id] }).onDelete("cascade"),
  check("lead_notifications_status_check", sql`${table.status} in ('pending', 'sending', 'sent', 'failed', 'dead', 'not_configured')`),
  index("lead_notifications_due_idx").on(table.status, table.nextAttemptAt),
]);

// ── Admin session security ─────────────────────────────────────────────────────

/**
 * Server-side admin sessions. The signed cookie carries the session id; a session is valid only
 * while its row exists, is not revoked and has not expired, so logout and account changes take
 * effect immediately.
 */
export const adminSessions = pgTable("admin_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminId: uuid("admin_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (table) => [
  foreignKey({ name: "admin_sessions_admin_id_fkey", columns: [table.adminId], foreignColumns: [adminUsers.id] }).onDelete("cascade"),
  index("admin_sessions_admin_idx").on(table.adminId),
]);

/** Sign-in attempts for brute-force protection (hashed email and IP only; never passwords). */
export const adminLoginAttempts = pgTable("admin_login_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  emailHash: varchar("email_hash", { length: 64 }).notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  succeeded: boolean("succeeded").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("admin_login_attempts_email_idx").on(table.emailHash, table.createdAt),
  index("admin_login_attempts_ip_idx").on(table.ipHash, table.createdAt),
]);

// ── Image Gallery CMS (migration 0014): photo albums and album categories ─────────────────────

/** Album categories. Public filters show only visible categories, in sort order. */
export const cmsGalleryCategories = pgTable("cms_gallery_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  isVisible: boolean("is_visible").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("cms_gallery_categories_sort_check", sql`${table.sortOrder} >= 0`),
  check("cms_gallery_categories_slug_check", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  uniqueIndex("cms_gallery_categories_slug_idx").on(table.slug),
  uniqueIndex("cms_gallery_categories_name_idx").on(sql`lower(${table.name})`),
  index("cms_gallery_categories_order_idx").on(table.sortOrder, table.name),
]);

/**
 * Photo albums. `draft` and `published` hold the whole editable album (details, cover, components and the photo
 * references to cms_media). The columns beside them are admin-list mirrors of the draft (filters, sorting, cards).
 */
export const cmsGalleryAlbums = pgTable("cms_gallery_albums", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  categoryId: uuid("category_id").notNull(),
  albumDate: date("album_date"),
  location: varchar("location", { length: 200 }).notNull().default(""),
  coverUrl: text("cover_url").notNull().default(""),
  photoCount: integer("photo_count").notNull().default(0),
  /** "draft" | "published" | "archived" */
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  featured: boolean("featured").notNull().default(false),
  draft: jsonb("draft").$type<Record<string, unknown>>().notNull().default({}),
  published: jsonb("published").$type<Record<string, unknown>>(),
  draftVersion: integer("draft_version").notNull().default(1),
  publishedVersion: integer("published_version"),
  seo: jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),
  createdBy: uuid("created_by"), updatedBy: uuid("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  check("cms_gallery_albums_status_check", sql`${table.status} IN ('draft','published','archived')`),
  check("cms_gallery_albums_photo_count_check", sql`${table.photoCount} >= 0`),
  check("cms_gallery_albums_version_check", sql`${table.draftVersion} >= 1 AND (${table.publishedVersion} IS NULL OR ${table.publishedVersion} >= 1)`),
  uniqueIndex("cms_gallery_albums_slug_idx").on(table.slug),
  index("cms_gallery_albums_status_idx").on(table.status, table.updatedAt),
  index("cms_gallery_albums_category_idx").on(table.categoryId, table.status),
  index("cms_gallery_albums_date_idx").on(table.albumDate),
  foreignKey({ name: "cms_gallery_albums_category_fkey", columns: [table.categoryId], foreignColumns: [cmsGalleryCategories.id] }).onDelete("restrict"),
  foreignKey({ name: "cms_gallery_albums_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
  foreignKey({ name: "cms_gallery_albums_updated_by_fkey", columns: [table.updatedBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
]);

/** Exact revision snapshots of an album (content + SEO), one row per saved draft version. */
export const cmsGalleryVersions = pgTable("cms_gallery_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  albumId: uuid("album_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  content: jsonb("content").$type<Record<string, unknown>>().notNull(),
  seo: jsonb("seo").$type<Record<string, unknown>>().notNull().default({}),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("cms_gallery_versions_number_check", sql`${table.versionNumber} >= 1`),
  uniqueIndex("cms_gallery_versions_album_number_idx").on(table.albumId, table.versionNumber),
  foreignKey({ name: "cms_gallery_versions_album_fkey", columns: [table.albumId], foreignColumns: [cmsGalleryAlbums.id] }).onDelete("cascade"),
  foreignKey({ name: "cms_gallery_versions_created_by_fkey", columns: [table.createdBy], foreignColumns: [adminUsers.id] }).onDelete("set null"),
]);
