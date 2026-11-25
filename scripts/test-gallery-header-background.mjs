// Album Header background image, end to end through the real Gallery builder: choose, replace, overlay and position,
// Save Draft, reopen, publish, public page, switching styles, removal, and the responsive widths on the public page.
// The Cover Image and the Media Library records must stay unchanged. Album, category, media and admin rows are
// synthetic and removed. Screenshots go to work/gallery-header-background/.
// Requires the *_test DB and CMS_TEST_URL (see scripts/lib/test-safety.mjs).
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const shots = "work/gallery-header-background";
const results = [];
const created = { admins: [], albums: [], categories: [], media: [] };
let browser;
const check = async (name, fn) => {
  try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); }
  catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    results.push({ name, result: "FAIL", error: message }); console.log("FAIL", name, "-", message);
  }
};
const J = { "Content-Type": "application/json" };
const decoded = (value) => decodeURIComponent(value ?? "");
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];

/** Floating Navbar bottom, breadcrumb, Album Header and its first content line on a public album page. */
async function topLayout(pub, width) {
  return pub.evaluate((w) => {
    const fixed = [...document.querySelectorAll("body *")].filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return (s.position === "fixed" || s.position === "sticky") && r.top < 40 && r.height > 30 && r.height < 200 && r.width > w * 0.5; });
    const header = document.querySelector("header.overflow-hidden:has(h1)");
    const crumb = document.querySelector('nav[aria-label="Breadcrumb"]');
    const first = header?.querySelector("span.rounded-full, h1");
    return {
      navBottom: Math.round(Math.max(0, ...fixed.map((el) => el.getBoundingClientRect().bottom))),
      headerTop: Math.round(header?.getBoundingClientRect().top ?? -1),
      crumbTop: Math.round(crumb?.querySelector("li")?.getBoundingClientRect().top ?? -1),
      crumbInHeader: Boolean(header && crumb && header.contains(crumb)),
      contentTop: Math.round(first?.getBoundingClientRect().top ?? -1),
    };
  }, width);
}

try {
  await mkdir(shots, { recursive: true });
  await assertServerUsesTestDatabase(db, base);
  const adminId = randomUUID(); const password = randomBytes(24).toString("hex"); const salt = randomBytes(16);
  await db`insert into admin_users (id, email, password_hash) values (${adminId}, ${`${adminId}@test.invalid`}, ${`scrypt$${salt.toString("base64")}$${scryptSync(password, salt, 64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id, role_id) select ${adminId}, id from admin_roles where name = 'content_admin'`;
  created.admins.push(adminId);
  const [category] = await db`insert into cms_gallery_categories (name, slug, is_visible) values (${`GHB ${run}`}, ${`ghb-cat-${run}`}, true) returning id`;
  created.categories.push(category.id);
  const media = {};
  for (const [key, url] of [["cover", "/home/globe-image.png"], ["a", "/home/mbbs-abroad-georgia.jpg"], ["b", "/home/team-sam.jpg"]]) {
    const [row] = await db`insert into cms_media (file_name, file_url, mime_type, file_size) values (${`ghb-${run}-${key}.jpg`}, ${url}, 'image/jpeg', 1024) returning id`;
    media[key] = row.id; created.media.push(row.id);
  }

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}/admin/login`);
  await page.getByLabel("Email Address").fill(`${adminId}@test.invalid`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await page.waitForURL(/\/admin\/dashboard/);

  const seo = { metaTitle: "", metaDescription: "", canonical: "", robots: "index", ogImage: "" };
  const cover = { id: "cover", mediaId: media.cover, url: "/home/globe-image.png", thumbUrl: "/home/globe-image.png", alt: "Cover photograph", caption: "" };
  const components = [
    { id: "c-header", type: "album-header", visible: true, data: { background: "tint" } },
    { id: "c-cover", type: "cover-image", visible: true, data: { photoId: "cover" } },
    { id: "c-short", type: "short-description", visible: true, data: { text: "Header background check: the photograph sits behind the title and metadata." } },
    { id: "c-grid", type: "photo-grid", visible: true, data: { photoIds: ["cover"] } },
  ];
  const createdAlbum = await context.request.fetch(`${base}/api/admin/gallery/albums`, { method: "POST", headers: { origin: base, ...J }, data: { title: `GHB ${run} album with a long title for wrapping checks`, categoryId: category.id, photos: [cover], coverPhotoId: "cover", components, seo } });
  assert.equal(createdAlbum.status(), 200, "album created");
  const album = (await createdAlbum.json()).data;
  created.albums.push(album.id);

  await page.goto(`${base}/admin/dashboard/gallery/${album.id}`);
  await page.getByRole("button", { name: "Add component" }).waitFor({ timeout: 60000 });
  const select = (name) => page.getByRole("button", { name: new RegExp(`^\\d+\\s*${name}`) }).first().click().catch(() => page.getByRole("button", { name }).first().click());
  const useFromLibrary = async (fileName) => {
    await page.getByRole("button", { name: "Choose from Media Library" }).click();
    await page.getByRole("button", { name: `Use ${fileName}` }).click();
  };
  const headerImg = (target) => target.locator("header.overflow-hidden:has(h1) img").first();
  const builderHeader = () => page.locator("header.overflow-hidden:has(h1)").first();
  const draftOf = async () => (await db`select draft from cms_gallery_albums where id = ${album.id}`)[0].draft;
  const headerOf = (draft) => draft.components.find((c) => c.type === "album-header");
  const photoUrl = (draft, id) => draft.photos.find((p) => p.id === id)?.url ?? "";

  await select("Album Header");

  await check("1. Background style offers Image; overlay and position are hidden until Image is chosen", async () => {
    const options = await page.getByLabel("Background style").locator("option").allInnerTexts();
    assert.ok(options.includes("Image"), `options: ${options.join(", ")}`);
    assert.equal(await page.getByLabel("Image overlay (text contrast)").count(), 0, "overlay hidden for Soft tint");
    assert.equal(await page.getByLabel("Image position").count(), 0, "position hidden for Soft tint");
  });

  await check("2-3. Choosing Image shows the picker; a library image appears behind the header at once", async () => {
    await page.getByLabel("Background style").selectOption("image");
    await page.getByRole("button", { name: "Choose image" }).click();
    await useFromLibrary(`ghb-${run}-a.jpg`);
    await page.getByRole("button", { name: /^(Use this photograph|Add to this slot)$/ }).click();
    await page.waitForTimeout(500);
    assert.match(decoded(await headerImg(page).getAttribute("src")), /mbbs-abroad-georgia/, "header shows photograph A");
    assert.match(decoded(await page.locator("figure img").first().getAttribute("src")), /globe-image/, "Cover Image unchanged");
    await page.screenshot({ path: `${shots}/01-cms-image-selected.png` });
  });

  await check("4. Overlay changes visibly (Medium to Strong) and the position changes (Centre to Top)", async () => {
    const overlayClass = () => builderHeader().locator('div[aria-hidden="true"]').first().getAttribute("class");
    assert.match(await overlayClass(), /bg-slate-950\/55/, "medium overlay by default");
    await page.getByLabel("Image overlay (text contrast)").selectOption("strong");
    assert.match(await overlayClass(), /bg-slate-950\/75/, "strong overlay applied");
    await page.getByLabel("Image position").selectOption("top");
    assert.match(await headerImg(page).getAttribute("class"), /object-top/, "top position applied");
    await page.screenshot({ path: `${shots}/02-cms-overlay-strong-top.png` });
  });

  await check("5. Replacing photograph A with photograph B shows B at once; A stays in the Media Library", async () => {
    await page.getByRole("button", { name: "Replace image" }).click();
    await useFromLibrary(`ghb-${run}-b.jpg`);
    await page.getByRole("button", { name: /^(Use this photograph|Add to this slot)$/ }).click();
    await page.waitForTimeout(500);
    assert.match(decoded(await headerImg(page).getAttribute("src")), /team-sam/, "header shows photograph B");
    assert.match(decoded(await page.locator("figure img").first().getAttribute("src")), /globe-image/, "Cover Image still unchanged");
    assert.equal((await db`select count(*)::int n from cms_media where id = any(${[media.a, media.b, media.cover]})`)[0].n, 3, "all three Media Library records kept");
  });

  await check("6. Upload new photograph is offered in the picker (upload itself needs S3 storage; see limitations)", async () => {
    await page.getByRole("button", { name: "Replace image" }).click();
    assert.ok(await page.getByText("Upload new photograph", { exact: true }).count() >= 1, "upload control present");
    await page.getByRole("button", { name: "Cancel" }).last().click();
  });

  await check("7-9. Save Draft persists the reference, reopening keeps it, the Cover Image and the other references are unchanged", async () => {
    const saved = page.waitForResponse((r) => r.url().includes(`/api/admin/gallery/albums/${album.id}`) && r.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Draft" }).click();
    assert.equal((await saved).status(), 200, "draft saved");
    const draft = await draftOf();
    const header = headerOf(draft);
    assert.equal(header.data.background, "image");
    assert.match(photoUrl(draft, header.data.backgroundPhotoId), /team-sam/, "header reference saved");
    assert.equal(header.data.overlay, "strong");
    assert.equal(header.data.bgPosition, "top");
    assert.match(photoUrl(draft, draft.components.find((c) => c.type === "cover-image").data.photoId || draft.coverPhotoId), /globe-image/, "cover reference unchanged");
    await page.goto(`${base}/admin/dashboard/gallery/${album.id}`);
    await page.getByRole("button", { name: "Add component" }).waitFor({ timeout: 60000 });
    await select("Album Header");
    assert.equal(await page.getByLabel("Background style").inputValue(), "image", "reopened: Image retained");
    assert.match(decoded(await headerImg(page).getAttribute("src")), /team-sam/, "reopened: header image retained");
  });

  await check("10-12. Publish: the public Album Header shows photograph B, and the public overlay and position match", async () => {
    await page.getByRole("button", { name: /Publish Album|Update Published Album/ }).first().click();
    const dialog = page.getByRole("alertdialog");
    if (await dialog.count()) await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
    for (let i = 0; i < 150; i++) { const [row] = await db`select status from cms_gallery_albums where id = ${album.id}`; if (row.status === "published") break; await new Promise((r) => setTimeout(r, 200)); }
    const pub = await context.newPage();
    await pub.setViewportSize({ width: 1440, height: 900 });
    assert.equal((await pub.goto(`${base}/gallery/images/${album.slug}`, { waitUntil: "load" }))?.status(), 200, "public album page");
    await pub.waitForTimeout(600);
    assert.match(decoded(await headerImg(pub).getAttribute("src")), /team-sam/, "public header shows photograph B");
    assert.match(await pub.locator("header.overflow-hidden:has(h1) img").first().getAttribute("class"), /object-top/, "public position");
    await pub.screenshot({ path: `${shots}/03-public-desktop-1440.png` });
    await pub.close();
  });

  await check("13. Public title is not covered by the floating Navbar (topmost element at the title is the title or its header)", async () => {
    const pub = await context.newPage();
    await pub.setViewportSize({ width: 1440, height: 900 });
    await pub.goto(`${base}/gallery/images/${album.slug}`, { waitUntil: "load" });
    const covered = await pub.locator("header.overflow-hidden:has(h1) h1").first().evaluate((h1) => {
      const r = h1.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !top || !(h1.contains(top) || top === h1);
    });
    assert.equal(covered, false, "the title is not covered by another element");
    await pub.close();
  });

  await check("14-16. Switching to Soft tint removes the visible image; switching back keeps the reference", async () => {
    await builderHeader().waitFor().catch(() => {});
    await page.getByLabel("Background style").selectOption("tint");
    await page.getByRole("button", { name: /Save Draft/ }).click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator("header.overflow-hidden:has(h1) img").count(), 0, "soft tint shows no image in the editor");
    await page.getByLabel("Background style").selectOption("image");
    assert.match(decoded(await headerImg(page).getAttribute("src")), /team-sam/, "photograph B is re-linked when Image is chosen again");
    const draft = await draftOf();
    assert.match(photoUrl(draft, headerOf(draft).data.backgroundPhotoId), /team-sam/, "reference kept in the draft");
  });

  await check("17-19. Remove image: the default dark style renders and the Media Library is unchanged", async () => {
    await page.getByRole("button", { name: "Remove image" }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("header.overflow-hidden:has(h1) img").count(), 0, "no image after removal");
    const saved = page.waitForResponse((r) => r.url().includes(`/api/admin/gallery/albums/${album.id}`) && r.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Draft" }).click();
    assert.equal((await saved).status(), 200, "draft saved after removal");
    const draft = await draftOf();
    assert.equal(headerOf(draft).data.backgroundPhotoId, "", "reference cleared in the draft");
    assert.equal((await db`select count(*)::int n from cms_media where id = any(${[media.a, media.b, media.cover]})`)[0].n, 3, "Media Library records kept");
  });

  const publishAlbum = async () => {
    await page.getByRole("button", { name: /Publish Album|Update Published Album/ }).first().click();
    const dialog = page.getByRole("alertdialog");
    if (await dialog.count()) await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
    for (let i = 0; i < 150; i++) { const [row] = await db`select status from cms_gallery_albums where id = ${album.id}`; if (row.status === "published") break; await new Promise((r) => setTimeout(r, 200)); }
    await page.waitForTimeout(800);
  };

  await check("19b. Non-image headers (no photograph, Soft tint) keep the breadcrumb in its own row below the Navbar", async () => {
    for (const style of ["image", "tint"]) {
      await page.getByLabel("Background style").selectOption(style);
      const save = page.getByRole("button", { name: /Save Draft/ });
      if (await save.isEnabled()) await save.click();
      await page.waitForTimeout(500);
      await publishAlbum();
      const pub = await context.newPage();
      await pub.setViewportSize({ width: 1440, height: 900 });
      await pub.goto(`${base}/gallery/images/${album.slug}`, { waitUntil: "load" });
      await pub.waitForTimeout(400);
      const layout = await topLayout(pub, 1440);
      assert.equal(layout.crumbInHeader, false, `${style}: breadcrumb stays outside the header`);
      assert.ok(layout.crumbTop >= layout.navBottom, `${style}: breadcrumb ${layout.crumbTop}px below the Navbar ${layout.navBottom}px`);
      assert.ok(layout.headerTop > layout.crumbTop, `${style}: header ${layout.headerTop}px starts below the breadcrumb`);
      assert.equal(await pub.locator("header.overflow-hidden:has(h1) img").count(), 0, `${style}: no photograph`);
      await pub.screenshot({ path: `${shots}/public-non-image-${style === "image" ? "no-photo" : "tint"}-1440.png` });
      await pub.close();
    }
  });

  // Responsive check on the public page with photograph B (re-selected and published first).
  await check("20. Re-select photograph B and publish for the responsive checks", async () => {
    await page.getByLabel("Background style").selectOption("image");
    await page.getByRole("button", { name: "Choose image" }).click();
    await useFromLibrary(`ghb-${run}-b.jpg`);
    await page.getByRole("button", { name: /^(Use this photograph|Add to this slot)$/ }).click();
    await page.getByRole("button", { name: /Save Draft/ }).click();
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /Publish Album|Update Published Album/ }).first().click();
    const dialog = page.getByRole("alertdialog");
    if (await dialog.count()) await dialog.getByRole("button", { name: /^(Publish|Update)$/ }).click();
    for (let i = 0; i < 150; i++) { const [row] = await db`select status from cms_gallery_albums where id = ${album.id}`; if (row.status === "published") break; await new Promise((r) => setTimeout(r, 200)); }
  });

  for (const width of WIDTHS) {
    await check(`21. Public page at ${width}px: image visible, title and metadata readable, no horizontal overflow`, async () => {
      const pub = await context.newPage();
      await pub.setViewportSize({ width, height: 900 });
      await pub.goto(`${base}/gallery/images/${album.slug}`, { waitUntil: "load" });
      await pub.waitForTimeout(500);
      const header = pub.locator("header.overflow-hidden:has(h1)").first();
      const img = await header.locator("img").first().boundingBox();
      const h1 = await header.locator("h1").first().boundingBox();
      const head = await header.boundingBox();
      assert.ok(img && img.width >= width - 1 && img.height > 0, `image fills the header (${img?.width}x${img?.height})`);
      assert.ok(h1 && h1.width > 0, "title visible");
      assert.equal(await header.locator("h1").evaluate((el) => getComputedStyle(el).color), "rgb(255, 255, 255)", "white title over the image");
      const overflow = await pub.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(overflow, 0, `horizontal overflow ${overflow}px`);
      assert.ok(head.height < 900, `header height ${Math.round(head.height)}px is natural`);
      const layout = await topLayout(pub, width);
      assert.ok(layout.headerTop <= 0, `image header starts at the top of the page (${layout.headerTop}px), behind the Navbar`);
      assert.equal(layout.crumbInHeader, true, "breadcrumb is inside the image header (no separate white band)");
      assert.ok(layout.crumbTop >= layout.navBottom + 8, `breadcrumb ${layout.crumbTop}px clears the Navbar bottom ${layout.navBottom}px`);
      assert.ok(layout.contentTop > layout.crumbTop, `badge/title ${layout.contentTop}px below the breadcrumb`);
      assert.equal(await header.locator('nav[aria-label="Breadcrumb"] li[aria-current="page"]').evaluate((el) => getComputedStyle(el).color), "rgb(255, 255, 255)", "breadcrumb is light over the image");
      console.log(`  ${width}px: navBottom ${layout.navBottom}, headerTop ${layout.headerTop}, breadcrumb ${layout.crumbTop}, content ${layout.contentTop}, header height ${Math.round(head.height)}`);
      // The floating site Navbar must not cover the breadcrumb or the Album Header content.
      const clearance = await pub.evaluate((w) => {
        const fixed = [...document.querySelectorAll("body *")].filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return (s.position === "fixed" || s.position === "sticky") && r.top < 40 && r.height > 30 && r.height < 200 && r.width > w * 0.5; });
        const navBottom = Math.max(0, ...fixed.map((el) => el.getBoundingClientRect().bottom));
        const crumb = document.querySelector('nav[aria-label="Breadcrumb"] li')?.getBoundingClientRect().top ?? 0;
        const badge = document.querySelector("header.overflow-hidden span, header.overflow-hidden h1")?.getBoundingClientRect().top ?? 0;
        return { navBottom: Math.round(navBottom), crumb: Math.round(crumb), badge: Math.round(badge) };
      }, width);
      assert.ok(clearance.crumb >= clearance.navBottom, `breadcrumb top ${clearance.crumb}px is below the Navbar bottom ${clearance.navBottom}px`);
      assert.ok(clearance.badge >= clearance.navBottom + 8, `header content top ${clearance.badge}px clears the Navbar bottom ${clearance.navBottom}px`);
      await pub.screenshot({ path: `${shots}/public-${width}.png`, fullPage: false });
      await pub.close();
    });
  }

  await check("22. CMS preview parity: Editor and Public View, desktop/tablet/mobile, image at the top of the header with no Navbar padding", async () => {
    for (const view of ["Editor View", "Public View"]) {
      await page.getByRole("button", { name: view }).click();
      for (const device of ["desktop", "tablet", "mobile"]) {
        await page.getByRole("button", { name: `${device} preview` }).click();
        await page.waitForTimeout(400);
        const header = page.locator("header.overflow-hidden:has(h1)").first();
        assert.match(decoded(await header.locator("img").first().getAttribute("src")), /team-sam/, `${view} ${device}: photograph kept`);
        assert.equal(await header.evaluate((el) => getComputedStyle(el).paddingTop), "40px", `${view} ${device}: no Navbar padding in the preview`);
        assert.equal(await header.locator('nav[aria-label="Breadcrumb"]').count(), 0, `${view} ${device}: no breadcrumb in the preview`);
        if (view === "Public View") await page.screenshot({ path: `${shots}/05-cms-public-view-${device}.png` });
      }
    }
    await page.getByRole("button", { name: "Editor View" }).click();
    await page.getByRole("button", { name: "desktop preview" }).click();
  });
} catch (error) {
  results.push({ name: "setup", result: "FAIL", error: String(error.message).split("\n")[0] });
  console.log("FAIL setup", String(error.message).split("\n")[0]);
} finally {
  if (browser) await browser.close();
  for (const id of created.albums) { await db`delete from cms_gallery_versions where album_id = ${id}`.catch(() => {}); await db`delete from cms_gallery_albums where id = ${id}`.catch(() => {}); }
  for (const id of created.categories) await db`delete from cms_gallery_categories where id = ${id}`.catch(() => {});
  for (const id of created.media) await db`delete from cms_media where id = ${id}`.catch(() => {});
  for (const id of created.admins) { await db`delete from cms_audit_logs where admin_id = ${id}`; await db`delete from admin_user_roles where user_id = ${id}`; await db`delete from admin_users where id = ${id}`; }
  const left = (await db`select count(*)::int n from cms_gallery_albums where title like ${`GHB ${run}%`}`)[0].n;
  await release();
  const summary = { run, passed: results.filter((r) => r.result === "PASS").length, failed: results.filter((r) => r.result === "FAIL").length, blocked: results.filter((r) => r.result === "BLOCKED").length, albumRowsLeft: left };
  await writeFile(`${shots}/results.json`, JSON.stringify({ ...summary, results }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failed || left) process.exitCode = 1;
}
