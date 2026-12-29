/**
 * OpenAPI specification builder for StudyPalaceHub (documentation layer only).
 *
 * - Endpoints come from lib/openapi/endpoints.ts (hand-maintained registry verified against
 *   app/api/**\/route.ts; see API_MAP.md). Nothing here changes API behaviour.
 * - Request-body components are generated from the SAME zod schemas the routes validate with
 *   (single source of truth — no duplicated validation rules): z.toJSONSchema (Zod 4).
 * - Security documents the real mechanism: HttpOnly admin session cookie (sp_admin_session)
 *   enforced server-side by lib/cms/auth.ts (session + RBAC + Origin/CSRF check). No JWT/Bearer
 *   is introduced; the scheduler bearer scheme only documents the existing cron endpoints.
 * - Access gating (apiDocsState): the docs UI and JSON are disabled in production unless
 *   API_DOCS_ENABLED=true (then admin session required). Interactive mutation requests
 *   ("Try it out") are only enabled on the verified isolated test environment
 *   (CMS_TEST_URL + TEST_DATABASE_URL set and DATABASE_URL pointing at exactly that test
 *   database); everywhere else the UI is GET-only. Fail-closed.
 */
import { z } from "zod";
import { loginSchema, countryRecordSchema, countryCreateSchema, universityRecordSchema, entrySchema, universityPageSaveSchema, cmsPostSchema, componentTemplateSaveSchema } from "@/lib/cms/validation";
import { countryPageSaveSchema } from "@/lib/cms/country-page-schema";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { leadSubmissionSchema } from "@/lib/leads/schema";
import { leadUpdateSchema } from "@/lib/leads/admin";
import { mediaMetadataSchema } from "@/lib/cms/media";
import { gallerySaveSchema } from "@/lib/cms/gallery/model";
import { eventSchema } from "@/lib/cms/events/validation";
import { ENDPOINTS, type EndpointOp } from "./endpoints";

export const SESSION_COOKIE_NAME = "sp_admin_session";

/** Which interactive request methods Swagger UI may execute, per environment. */
export type ApiDocsState = {
  enabled: boolean;
  requireAdminSession: boolean;
  tryItOutMethods: string[];
  /** sandbox = verified isolated test DB; readonly = GET-only; production-readonly; disabled */
  mode: "sandbox" | "readonly" | "production-readonly" | "disabled";
};

export function apiDocsState(): ApiDocsState {
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction) {
    const enabled = process.env.API_DOCS_ENABLED === "true";
    return {
      enabled,
      // Production opt-in still requires a signed admin session (lib/cms/auth.ts).
      requireAdminSession: enabled,
      tryItOutMethods: [],
      mode: enabled ? "production-readonly" : "disabled",
    };
  }
  // Verified isolated test environment only: the test server (npm run test:server) injects
  // DATABASE_URL = TEST_DATABASE_URL and sets CMS_TEST_URL. Anything else stays GET-only.
  const testVerified = Boolean(
    process.env.CMS_TEST_URL &&
      process.env.TEST_DATABASE_URL &&
      process.env.DATABASE_URL &&
      process.env.DATABASE_URL === process.env.TEST_DATABASE_URL,
  );
  return {
    enabled: true,
    requireAdminSession: false,
    tryItOutMethods: testVerified ? ["get", "post", "put", "patch", "delete"] : ["get"],
    mode: testVerified ? "sandbox" : "readonly",
  };
}

/** Existing zod schemas reused as the single source of truth for request-body components. */
const ZOD_COMPONENTS: ReadonlyArray<readonly [string, z.ZodType]> = [
  ["LoginRequest", loginSchema],
  ["CountryRecord", countryRecordSchema],
  ["CountryCreate", countryCreateSchema],
  ["UniversityRecord", universityRecordSchema],
  ["ContentEntry", entrySchema],
  ["UniversityPageSave", universityPageSaveSchema],
  ["CmsPost", cmsPostSchema],
  ["ComponentTemplateSave", componentTemplateSaveSchema],
  ["CountryPageSave", countryPageSaveSchema],
  ["BlogArticle", articleSchema],
  ["LeadSubmission", leadSubmissionSchema],
  ["LeadUpdate", leadUpdateSchema],
  ["MediaMetadata", mediaMetadataSchema],
  ["GalleryAlbumSave", gallerySaveSchema],
  ["EventSave", eventSchema],
];

function zodToJsonSchema(schema: z.ZodType): Record<string, unknown> {
  try {
    return z.toJSONSchema(schema, { unrepresentable: "any", reused: "inline", io: "input" }) as Record<string, unknown>;
  } catch {
    // Documentation must never crash the JSON route; route-level zod validation still governs.
    return { type: "object", description: "Schema could not be converted for documentation; see API_MAP.md." };
  }
}

const ERROR_EXAMPLES: Record<string, Record<string, unknown>> = {
  "400": {
    "application/json": {
      example: { error: { message: "Please check the highlighted fields.", fieldErrors: { slug: ["Slug is required"] } } },
    },
  },
  "401": { "application/json": { example: { error: { message: "Unauthorized" } } } },
  "403": { "application/json": { example: { error: { message: "Invalid request origin" } } } },
  "404": { "application/json": { example: { error: { message: "Not found" } } } },
  "409": { "application/json": { example: { error: { message: "This entry was changed by someone else. Reload it before saving." } } } },
  "429": { "application/json": { example: { error: { message: "Too many submissions. Please try again later." } } } },
  "503": { "application/json": { example: { error: { message: "Service temporarily unavailable" } } } },
};

function methodKey(m: string): "get" | "post" | "put" | "patch" | "delete" {
  return m.toLowerCase() as "get" | "post" | "put" | "patch" | "delete";
}

export function buildOpenApiSpec(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const op of ENDPOINTS as EndpointOp[]) {
    const item = (paths[op.path] ??= {});
    const parameters: unknown[] = [
      ...(op.pathParams ?? []).map((p) => ({
        name: p.name,
        in: "path",
        required: true,
        description: p.description,
        schema: { type: p.type.includes("int") ? "integer" : "string", ...(p.type.includes("uuid") ? { format: "uuid" } : {}) },
      })),
      ...(op.queryParams ?? []).map((p) => ({
        name: p.name,
        in: "query",
        required: Boolean(p.required),
        description: p.description,
        schema: { type: p.type.includes("int") || p.type.startsWith("integer") ? "integer" : "string" },
      })),
    ];
    const responses: Record<string, unknown> = {};
    for (const [status, meaning] of op.responses) {
      const example = ERROR_EXAMPLES[String(status)];
      responses[String(status)] = { description: meaning, ...(example ? { content: example } : {}) };
    }
    const operation: Record<string, unknown> = {
      tags: [op.tag],
      summary: op.summary,
      description: op.note ?? undefined,
      operationId: `${methodKey(op.m)}-${op.path.replace(/[^a-zA-Z0-9]+/g, "-")}`,
      security: op.auth === "session" ? [{ adminSessionCookie: [] }] : op.auth === "bearer" ? [{ schedulerBearer: [] }] : [],
      "x-permission": op.permission ?? undefined,
      parameters: parameters.length ? parameters : undefined,
      ...(op.body
        ? {
            requestBody: {
              required: true,
              ...(op.body.description ? { description: op.body.description } : {}),
              content: {
                [op.body.contentType]: {
                  ...(op.body.component ? { schema: { $ref: `#/components/schemas/${op.body.component}` } } : {}),
                  ...(op.body.schema ? { schema: op.body.schema } : {}),
                  ...(op.body.example ? { example: op.body.example } : {}),
                },
              },
            },
          }
        : {}),
      responses,
    };
    item[methodKey(op.m)] = operation;
  }

  const schemas: Record<string, unknown> = {};
  for (const [name, schema] of ZOD_COMPONENTS) {
    schemas[name] = zodToJsonSchema(schema);
  }
  // Small schemas that exist only inside route files (documented here; still validated server-side).
  Object.assign(schemas, INLINE_SCHEMAS);

  return {
    openapi: "3.0.3",
    info: {
      title: "StudyPalaceHub API",
      version: "0.1.0",
      description: [
        "Documentation for the implemented public, admin (CMS) and internal scheduler endpoints of StudyPalaceHub.",
        "",
        "**Authentication:** admin endpoints use the real HttpOnly session cookie (`" +
          SESSION_COOKIE_NAME +
          "`) created by `POST /api/admin/login` and verified server-side (`lib/cms/auth.ts`) together with RBAC permission checks and a same-origin (CSRF) check on every mutation. Swagger UI runs same-origin, so a browser session that signed in to the admin dashboard is reused automatically — no tokens are displayed, stored or transmitted elsewhere.",
        "",
        "**Safety:** interactive mutations (`Try it out`) are enabled only on the verified isolated test environment (test database + isolated server). Elsewhere the UI is GET-only; in production the docs are disabled unless `API_DOCS_ENABLED=true` (admin session required). Never point mutating requests at a real database.",
      ].join("\n"),
    },
    servers: [{ url: "/", description: "This origin — use the isolated test server for mutations" }],
    tags: [
      { name: "Authentication" }, { name: "Homepage" }, { name: "Navbar" }, { name: "Footer" },
      { name: "Website Pages" }, { name: "CMS Component Templates" }, { name: "Countries" },
      { name: "Universities" }, { name: "CMS Content Entries" }, { name: "CMS Posts" },
      { name: "Blog Posts" }, { name: "Blog Authors" }, { name: "Blog Categories" },
      { name: "Blog Tags" }, { name: "Blog Redirects" }, { name: "Blog Permanent Deletion" },
      { name: "CMS Blog Templates" }, { name: "Events" }, { name: "Event Registrations" },
      { name: "Gallery" }, { name: "Media Library" }, { name: "Leads" },
      { name: "Public Content" }, { name: "Internal Schedulers" }, { name: "Other" },
    ],
    components: {
      securitySchemes: {
        adminSessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: SESSION_COOKIE_NAME,
          description: "HttpOnly server-side admin session (SameSite=Lax; Secure in production). Created by POST /api/admin/login; validated against admin_sessions on every request.",
        },
        schedulerBearer: {
          type: "http",
          scheme: "bearer",
          description: "Existing cron-token authentication for /api/internal/* (env names BLOG_SCHEDULER_SECRET, EVENT_SCHEDULER_SECRET, LEADS_CRON_SECRET — values are never stored or displayed here). Routes 404 when the secret is unset.",
        },
      },
      schemas,
    },
    paths,
    "x-try-it-out-mode": apiDocsState().mode,
  };
}

const INLINE_SCHEMAS: Record<string, unknown> = {
  NavbarFooterPageSave: {
    type: "object",
    required: ["action", "expectedVersion"],
    properties: {
      action: { type: "string", enum: ["draft", "publish", "unpublish"] },
      expectedVersion: { type: "integer", minimum: 0 },
      sections: {
        type: "array",
        maxItems: 60,
        description: "Required unless action=unpublish. Component data is validated server-side per component against the registry field schemas (lib/cms/homepage/registry.ts, lib/cms/site-pages/registry.ts).",
        items: {
          type: "object",
          required: ["id", "type", "visible"],
          properties: {
            id: { type: "string", format: "uuid" },
            type: { type: "string", maxLength: 80 },
            visible: { type: "boolean" },
            data: { type: "object" },
          },
        },
      },
    },
  },
  BlogTaxonomyAuthor: {
    type: "object",
    required: ["name", "slug"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 200 },
      slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 160 },
      designation: { type: "string", maxLength: 200 },
      bio: { type: "string", maxLength: 4000 },
      qualifications: { type: "string", maxLength: 1000 },
      photo: { type: "string", maxLength: 1000, description: "Media Library image path when it contains /cms/" },
      status: { type: "string", enum: ["active", "archived"] },
      social: { type: "object", properties: { linkedin: { type: "string" }, twitter: { type: "string" }, website: { type: "string" } } },
    },
  },
  BlogTaxonomyCategory: {
    type: "object",
    required: ["name", "slug"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 160 },
      slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 160 },
      description: { type: "string", maxLength: 2000 },
      kind: { type: "string", enum: ["topic", "country"] },
      countryId: { type: "string", format: "uuid", nullable: true, description: "Required when kind=country" },
      status: { type: "string", enum: ["active", "archived"] },
      sortOrder: { type: "integer", minimum: 0, maximum: 9999 },
    },
  },
  BlogTaxonomyTag: {
    type: "object",
    required: ["name", "slug"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 120 },
      slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 160 },
      status: { type: "string", enum: ["active", "archived"] },
    },
  },
  BlogWorkflow: {
    type: "object",
    required: ["action"],
    properties: {
      action: { type: "string", enum: ["submit_review", "request_changes", "approve", "schedule", "cancel_schedule", "assign", "restore", "restore_revision"] },
      note: { type: "string", maxLength: 2000, description: "Required (non-empty) for request_changes" },
      expectedVersion: { type: "integer" },
      scheduledFor: { type: "string", description: "ISO datetime with explicit offset; more than 30 s in the future (action=schedule)" },
      timezone: { type: "string", maxLength: 80 },
      writerId: { type: "string", format: "uuid", nullable: true },
      editorId: { type: "string", format: "uuid", nullable: true },
      reviewerId: { type: "string", format: "uuid", nullable: true },
      version: { type: "integer", minimum: 1, description: "action=restore_revision" },
    },
  },
  BlogExpectedVersion: { type: "object", required: ["expectedVersion"], properties: { expectedVersion: { type: "integer" } } },
  BlogSaveRevision: {
    type: "object",
    required: ["article", "expectedVersion"],
    properties: { article: { $ref: "#/components/schemas/BlogArticle" }, expectedVersion: { type: "integer" } },
  },
  EventSchedule: {
    type: "object",
    required: ["scheduledFor", "expectedVersion"],
    properties: { scheduledFor: { type: "string", description: "ISO datetime; must be in the future" }, expectedVersion: { type: "integer" } },
  },
  GalleryReorder: { type: "object", required: ["ids"], properties: { ids: { type: "array", items: { type: "string", format: "uuid" } } } },
  GalleryCategorySave: {
    type: "object",
    required: ["name", "slug"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 120 },
      slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 120 },
      description: { type: "string" },
      sortOrder: { type: "integer", minimum: 0 },
      isVisible: { type: "boolean" },
    },
  },
  LeadPatch: {
    type: "object",
    description: "Optimistic concurrency: expectedUpdatedAt must match the lead's current updated_at.",
    required: ["expectedUpdatedAt"],
    properties: {
      status: { type: "string", enum: ["new", "contacted", "in_progress", "converted", "closed"] },
      adminNotes: { type: "string" },
      assignedTo: { type: "string", format: "uuid", nullable: true },
      expectedUpdatedAt: { type: "string" },
    },
  },
  RegistrationStatusPatch: { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["new", "contacted", "confirmed", "attended", "cancelled"] } } },
  PostDuplicate: { type: "object", properties: { slug: { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" } } },
  PostStatus: { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["draft", "published", "archived"] } } },
  PostUniversityLink: {
    description: "mode=existing links a catalog university of the post's country; mode=create creates one inline.",
    type: "object",
    required: ["mode"],
    properties: {
      mode: { type: "string", enum: ["existing", "create"] },
      universityId: { type: "string", format: "uuid", description: "mode=existing" },
      university: { $ref: "#/components/schemas/UniversityRecord", description: "mode=create" },
    },
  },
  PostUniversityReorder: {
    type: "object",
    required: ["universityIds"],
    properties: { universityIds: { type: "array", maxItems: 100, uniqueItems: true, items: { type: "string", format: "uuid" } } },
  },
  BlogPermanentDelete: {
    type: "object",
    required: ["ids"],
    properties: { ids: { type: "array", minItems: 1, maxItems: 50, uniqueItems: true, items: { type: "string", format: "uuid" } } },
  },
  InternalLinkSearch: { type: "object", required: ["query"], properties: { query: { type: "string" }, limit: { type: "integer", default: 15 } } },
};
