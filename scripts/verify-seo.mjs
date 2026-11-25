#!/usr/bin/env node
/**
 * Independent SEO verification: test basic SEO functionality on the test server.
 */
import assert from "node:assert/strict";

const BASE_URL = "http://localhost:3200";
let pass = 0, fail = 0;

try {

  // Test 1: Verify all four sitemaps exist
  const sitemaps = [
    "/sitemap.xml",
    "/collections/blog/sitemap.xml",
    "/collections/events/sitemap.xml",
    "/gallery/images/sitemap.xml",
  ];

  for (const sm of sitemaps) {
    const resp = await fetch(BASE_URL + sm);
    if (resp.status !== 200) {
      console.log(`FAIL: ${sm} returned ${resp.status}`);
      fail++;
      continue;
    }
    const xml = await resp.text();
    if (!xml.includes("<loc>")) {
      console.log(`FAIL: ${sm} has no <loc> entries`);
      fail++;
      continue;
    }
    if (!xml.includes("<?xml")) {
      console.log(`FAIL: ${sm} is not valid XML`);
      fail++;
      continue;
    }
    console.log(`PASS: ${sm}`);
    pass++;
  }

  // Test 2: robots.txt structure
  const robotsResp = await fetch(BASE_URL + "/robots.txt");
  assert.equal(robotsResp.status, 200, "robots.txt should return 200");
  const robots = await robotsResp.text();
  const hasAdmin = robots.includes("Disallow: /admin");
  const hasApi = robots.includes("Disallow: /api/");
  const hasSitemaps = robots.includes("Sitemap:");

  if (!hasAdmin || !hasApi || !hasSitemaps) {
    console.log(`FAIL: robots.txt missing rules: admin=${hasAdmin}, api=${hasApi}, sitemaps=${hasSitemaps}`);
    fail++;
  } else {
    console.log("PASS: robots.txt structure");
    pass++;
  }

  // Test 3: Unknown Blog slug returns 404
  const unknownResp = await fetch(BASE_URL + "/collections/blog/this-slug-does-not-exist-xyz-999", {
    redirect: "manual",
  });
  if (unknownResp.status === 404) {
    console.log("PASS: Unknown blog slug returns 404");
    pass++;
  } else {
    console.log(`FAIL: Unknown slug returned ${unknownResp.status}, expected 404`);
    fail++;
  }

  // Test 4: Homepage metadata
  const homeResp = await fetch(BASE_URL + "/");
  assert.equal(homeResp.status, 200);
  const homeHtml = await homeResp.text();
  const hasTitle = homeHtml.includes("<title>");
  const hasMeta = homeHtml.includes('<meta name="description"');
  if (!hasTitle || !hasMeta) {
    console.log(`FAIL: Homepage missing metadata: title=${hasTitle}, desc=${hasMeta}`);
    fail++;
  } else {
    console.log("PASS: Homepage has basic metadata");
    pass++;
  }

  console.log(`\n📊 Verification results: ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
} catch (error) {
  console.error("Verification error:", error.message);
  fail++;
}
