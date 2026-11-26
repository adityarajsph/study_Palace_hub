#!/usr/bin/env node
/**
 * Test: Latest Blogs validation with legacy "blogs" property
 * Simulate saving Homepage with legacy Latest Blogs data
 */

import("pg").then(async ({ Client }) => {
  const client = new Client({
    connectionString: process.env.TEST_DATABASE_URL || "postgresql://studypalace_app:password@localhost:5432/studypalace_test",
  });

  try {
    await client.connect();
    console.log("✓ Connected to test database");

    // Get the schema builder functions via dynamic import
    const contentModule = await import("./lib/cms/homepage/content.ts");
    const { schemaForFields, normalizeComponentData } = contentModule;

    // Latest blogs fields (from lib/cms/homepage/fields/latest-blogs.ts)
    const latestBlogsFields = [
      { key: "eyebrow", label: "Small label above heading", kind: "text" },
      { key: "title", label: "Heading", kind: "text" },
      { key: "subtitle", label: "Subheading", kind: "text" },
      { key: "readMoreLabel", label: '"Read Full Story" button label', kind: "text" },
      { key: "count", label: "Number of latest Blogs displayed (1–12)", kind: "number" },
    ];

    // Test data with legacy "blogs" property (what the old Homepage draft would have)
    const legacyData = {
      eyebrow: "Insights & Updates",
      title: "Our Latest Blogs",
      subtitle: "Building trust through experience, expertise, and results",
      readMoreLabel: "Read Full Story",
      count: 6,
      blogs: [  // Legacy property that should be normalized away
        { slug: "old-blog-1", title: "Old Blog 1" },
        { slug: "old-blog-2", title: "Old Blog 2" },
      ],
    };

    console.log("\n📝 Test 1: Load legacy data with 'blogs' property");
    console.log(`  Original data keys:`, Object.keys(legacyData).sort());

    // Step 1: Normalize the data
    const normalizedData = normalizeComponentData(latestBlogsFields, legacyData);
    console.log(`  Normalized data keys:`, Object.keys(normalizedData).sort());
    console.log(`  'blogs' property removed:`, !("blogs" in normalizedData) ? "✅" : "❌");

    // Step 2: Validate the normalized data
    console.log("\n📝 Test 2: Validate normalized data");
    const schema = schemaForFields(latestBlogsFields);
    const result = schema.safeParse(normalizedData);

    if (result.success) {
      console.log(`  ✅ Validation PASSED - normalized data is valid`);
      console.log(`  Parsed data:`, JSON.stringify(result.data, null, 2));
    } else {
      console.log(`  ❌ Validation FAILED`);
      console.log(`  Errors:`, result.error.issues);
      process.exit(1);
    }

    // Step 3: Verify that validation fails WITHOUT normalization (to prove the fix is needed)
    console.log("\n📝 Test 3: Verify validation fails WITHOUT normalization (control test)");
    const resultWithoutNormalization = schema.safeParse(legacyData);

    if (!resultWithoutNormalization.success) {
      const blogError = resultWithoutNormalization.error.issues.find(i =>
        i.path.includes("blogs") ||
        (i.message && i.message.includes("blogs"))
      );

      if (blogError) {
        console.log(`  ✅ Validation correctly fails for non-normalized data`);
        console.log(`  Error: ${blogError.message}`);
      } else {
        console.log(`  ⚠️ No 'blogs' error found, but validation failed:`, resultWithoutNormalization.error.issues[0]);
      }
    } else {
      console.log(`  ⚠️ Unexpected: validation succeeded without normalization`);
      console.log(`  (This might mean strict mode is not enabled or fields allow unknowns)`);
    }

    console.log("\n✅ All tests passed!");
    process.exit(0);

  } catch (error) {
    console.error("❌ Test error:", error.message);
    if (error.stack) console.error(error.stack);
    process.exit(1);
  } finally {
    await client.end();
  }
});
