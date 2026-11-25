// Quick test of the normalization logic (pure JS, no imports needed)

const normalizeComponentData = (fields, data) => {
  const allowedKeys = new Set(fields.map((f) => f.key));
  // For rows
  allowedKeys.add("_origin");
  allowedKeys.add("_id");
  
  const normalized = {};
  for (const key of allowedKeys) {
    if (key in data) normalized[key] = data[key];
  }
  return normalized;
};

// Test data
const latestBlogsFields = [
  { key: "eyebrow", label: "Small label above heading", kind: "text" },
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "text" },
  { key: "readMoreLabel", label: "Read Full Story button label", kind: "text" },
  { key: "count", label: "Number of latest Blogs displayed (1–12)", kind: "number" },
];

const dataWithLegacyBlogs = {
  eyebrow: "Insights & Updates",
  title: "Our Latest Blogs",
  subtitle: "Building trust through experience, expertise, and results",
  readMoreLabel: "Read Full Story",
  count: 6,
  blogs: [
    { slug: "old-blog-1", title: "Old Blog 1" },
    { slug: "old-blog-2", title: "Old Blog 2" },
  ],
};

console.log("Before normalization:");
console.log("  Keys:", Object.keys(dataWithLegacyBlogs));
console.log("  Has 'blogs':", "blogs" in dataWithLegacyBlogs);

const normalized = normalizeComponentData(latestBlogsFields, dataWithLegacyBlogs);

console.log("\nAfter normalization:");
console.log("  Keys:", Object.keys(normalized));
console.log("  Has 'blogs':", "blogs" in normalized);
console.log("  Preserves count:", normalized.count === 6);
console.log("  Preserves title:", normalized.title === "Our Latest Blogs");

const passed = 
  !("blogs" in normalized) &&
  Object.keys(normalized).length === 5 &&
  normalized.count === 6 &&
  normalized.title === "Our Latest Blogs";

console.log("\n" + (passed ? "✅ Test PASSED" : "❌ Test FAILED"));
process.exit(passed ? 0 : 1);
