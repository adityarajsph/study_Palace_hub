#!/usr/bin/env node
/**
 * Test: Latest Blogs validation fix
 * Verify that the legacy "blogs" property is normalized before validation
 */

import("pg").then(async ({ Client }) => {
  const client = new Client({
    connectionString: process.env.TEST_DATABASE_URL || "postgresql://studypalace_app:password@localhost:5432/studypalace_test",
  });

  try {
    await client.connect();
    console.log("✓ Connected to test database");

    // Test 1: Create a test section with legacy "blogs" property
    const testSectionWithLegacyBlogs = {
      id: crypto.randomUUID(),
      type: "latest-blogs",
      visible: true,
      data: {
        eyebrow: "Insights & Updates",
        title: "Our Latest Blogs",
        subtitle: "Building trust through experience, expertise, and results",
        readMoreLabel: "Read Full Story",
        count: 6,
        blogs: [  // Legacy property that should be removed during normalization
          { slug: "old-blog-1", title: "Old Blog 1" },
          { slug: "old-blog-2", title: "Old Blog 2" },
        ],
      },
    };

    console.log("\n📝 Test 1: Validate section with legacy 'blogs' property");
    console.log(`  Section data keys:`, Object.keys(testSectionWithLegacyBlogs.data));

    // Import the validation schema builders
    const { normalizeComponentData } = await import("../lib/cms/homepage/content.ts");
    const latestBlogsFields = [
      { key: "eyebrow", label: "Small label above heading", kind: "text" },
      { key: "title", label: "Heading", kind: "text" },
      { key: "subtitle", label: "Subheading", kind: "text" },
      { key: "readMoreLabel", label: '"Read Full Story" button label', kind: "text" },
      { key: "count", label: "Number of latest Blogs displayed (1–12)", kind: "number" },
    ];

    const normalizedData = normalizeComponentData(latestBlogsFields, testSectionWithLegacyBlogs.data);
    console.log(`  Normalized data keys:`, Object.keys(normalizedData));
    console.log(`  Removed "blogs" property:`, !("blogs" in normalizedData));

    if (!("blogs" in normalizedData) && normalizedData.count === 6) {
      console.log("  ✅ Normalization successful");
    } else {
      console.log("  ❌ Normalization failed");
      process.exit(1);
    }

    // Test 2: Verify required fields are preserved
    console.log("\n📝 Test 2: Verify required fields preserved");
    const expectedFields = ["eyebrow", "title", "subtitle", "readMoreLabel", "count"];
    const hasAllFields = expectedFields.every(field => field in normalizedData);
    console.log(`  All required fields present: ${hasAllFields}`);

    if (!hasAllFields) {
      console.log("  ❌ Missing required fields");
      process.exit(1);
    }

    // Test 3: Verify data values are correct
    console.log("\n📝 Test 3: Verify field values");
    const values = {
      eyebrow: normalizedData.eyebrow === "Insights & Updates",
      title: normalizedData.title === "Our Latest Blogs",
      subtitle: normalizedData.subtitle === "Building trust through experience, expertise, and results",
      readMoreLabel: normalizedData.readMoreLabel === "Read Full Story",
      count: normalizedData.count === 6,
    };

    Object.entries(values).forEach(([field, isCorrect]) => {
      console.log(`  ${field}: ${isCorrect ? "✅" : "❌"}`);
      if (!isCorrect) {
        console.log(`    Expected specific value, got: ${JSON.stringify(normalizedData[field])}`);
      }
    });

    if (!Object.values(values).every(v => v)) {
      console.log("  ❌ Some field values incorrect");
      process.exit(1);
    }

    console.log("\n✅ All tests passed!");
    process.exit(0);

  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
});
