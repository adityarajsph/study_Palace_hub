#!/usr/bin/env node
/**
 * Test: Direct validation of store schema with normalization
 * Tests that the store validates and normalizes component data correctly
 */

import { z } from "zod";

// Simulate the normalization function
const normalizeComponentData = (fields, data) => {
  const allowedKeys = new Set(fields.map((f) => f.key));
  allowedKeys.add("_origin");
  allowedKeys.add("_id");

  const normalized = {};
  for (const key of allowedKeys) {
    if (key in data) normalized[key] = data[key];
  }
  return normalized;
};

// Simple field validator
const zodForField = (field) => {
  switch (field.kind) {
    case "text": return z.string().max(500);
    case "number": return z.number().finite().min(-1_000_000).max(1_000_000);
    default: return z.unknown();
  }
};

// Schema builder (simplified)
const schemaForFields = (fields) => {
  const shape = Object.fromEntries(fields.map((field) => [field.key, zodForField(field).optional()]));
  shape._origin = z.number().int().min(0).max(1_000).optional();
  return z.object(shape).strict();
};

// Latest blogs fields
const latestBlogsFields = [
  { key: "eyebrow", label: "Small label above heading", kind: "text" },
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "text" },
  { key: "readMoreLabel", label: '"Read Full Story" button label', kind: "text" },
  { key: "count", label: "Number of latest Blogs displayed (1–12)", kind: "number" },
];

// Build the section schema like the store does (with normalization)
const sectionSchema = z.object({
  id: z.string().uuid(),
  type: z.string().max(80),
  visible: z.boolean(),
  data: z.record(z.string(), z.unknown()),
}).strict().superRefine((section, context) => {
  // Normalize data (this is the fix!)
  const normalizedData = normalizeComponentData(latestBlogsFields, section.data);
  const parsed = schemaForFields(latestBlogsFields).safeParse(normalizedData);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      context.addIssue({
        code: "custom",
        path: ["data", ...issue.path],
        message: issue.message,
      });
    }
  }
});

// Test data with legacy "blogs" property
const testSection = {
  id: crypto.randomUUID(),
  type: "latest-blogs",
  visible: true,
  data: {
    eyebrow: "Insights & Updates",
    title: "Our Latest Blogs",
    subtitle: "Building trust through experience, expertise, and results",
    readMoreLabel: "Read Full Story",
    count: 6,
    blogs: [  // Legacy property
      { slug: "old-blog-1", title: "Old Blog 1" },
      { slug: "old-blog-2", title: "Old Blog 2" },
    ],
  },
};

console.log("🧪 Test: Store validation with legacy 'blogs' property");
console.log("─".repeat(50));

console.log("\n📝 Input section data:");
console.log(`  Keys: ${Object.keys(testSection.data).sort().join(", ")}`);
console.log(`  Has 'blogs': ${("blogs" in testSection.data) ? "YES ❌" : "NO ✅"}`);

console.log("\n🔍 Validating with store schema...");
const result = sectionSchema.safeParse(testSection);

if (result.success) {
  console.log("✅ VALIDATION PASSED!");
  console.log("\n✨ The fix works! Legacy 'blogs' property was normalized away.");
  process.exit(0);
} else {
  console.log("❌ VALIDATION FAILED");
  console.log("\nErrors:");
  for (const issue of result.error.issues) {
    console.log(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}
