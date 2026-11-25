import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourcePath = path.resolve("lib/cms/validation.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { cmsPostSchema, describePostIssues } = validationModule.exports;

const section = {
  id: randomUUID(), type: "faq", name: "Questions", visible: true,
  content: { heading: "Questions", faqs: [{ question: "Question?", answer: "Answer." }] },
};
const validPost = {
  title: "MBBS in Russia", slug: "mbbs-in-russia", countryId: randomUUID(),
  shortDescription: "Study guide", featuredImage: "/bg-doctor.jpg", mainContent: "Plain text",
  universityIds: [randomUUID(), randomUUID()], sections: [section],
  seoTitle: "Russia study guide", seoDescription: "A study guide", seoKeywords: "study,russia",
  canonicalUrl: "/posts/mbbs-in-russia", socialImage: "", status: "draft", publishedAt: null,
};

let passed = 0;
function accepts(name, value) {
  assert.equal(cmsPostSchema.safeParse(value).success, true, name);
  passed += 1;
}
function rejects(name, value) {
  assert.equal(cmsPostSchema.safeParse(value).success, false, name);
  passed += 1;
}

accepts("valid post with existing country/university UUIDs and safe section data", validPost);
rejects("malformed slug", { ...validPost, slug: "MBBS in Russia" });
rejects("unsafe featured image scheme", { ...validPost, featuredImage: "javascript:alert(1)" });
rejects("unsafe canonical URL scheme", { ...validPost, canonicalUrl: "javascript:alert(1)" });
rejects("duplicate university references", { ...validPost, universityIds: [validPost.universityIds[0], validPost.universityIds[0]] });
rejects("unsupported arbitrary component type", { ...validPost, sections: [{ ...section, type: "server-component-import" }] });
rejects("arbitrary HTML field in section content", { ...validPost, sections: [{ ...section, content: { heading: "Unsafe", html: "<script>alert(1)</script>" } }] });
const invalidDetails = { ...validPost, sections: [{ ...section, content: { heading: "Questions", html: "<script>alert(1)</script>" } }] };
const invalidDetailsResult = cmsPostSchema.safeParse(invalidDetails);
assert.equal(invalidDetailsResult.success, false, "unsupported structured content must remain rejected");
assert.deepEqual(describePostIssues(invalidDetailsResult.error.issues, invalidDetails), ["Page Builder › Questions › Content contains unsupported fields"]);
passed += 1;
rejects("duplicate section instance IDs", { ...validPost, sections: [section, { ...section, type: "text" }] });
rejects("oversized main content", { ...validPost, mainContent: "x".repeat(50_001) });

console.log(JSON.stringify({ passed, failed: 0 }, null, 2));
