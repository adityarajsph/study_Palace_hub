// Isolated Gallery permanent-deletion regression. Fixtures are synthetic and deleted in finally.
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { chromium } from "playwright";
import { openTestDatabase, testServerUrl, assertServerUsesTestDatabase } from "./lib/test-safety.mjs";

const base = testServerUrl();
const { db, release } = await openTestDatabase();
const run = randomUUID().slice(0, 8);
const created = { admins: [], albums: [], categories: [], media: [], events: [], roles: [] };
const results = [];
let browser;
const check = async (name, fn) => { try { await fn(); results.push({ name, result: "PASS" }); console.log("PASS", name); } catch (error) { results.push({ name, result: "FAIL", error: error.message }); console.error("FAIL", name, error.message); } };
const admin = async (role) => {
  const id = randomUUID(), password = randomBytes(24).toString("hex"), salt = randomBytes(16);
  await db`insert into admin_users (id,email,password_hash) values (${id},${`${id}@test.invalid`},${`scrypt$${salt.toString("base64")}$${scryptSync(password,salt,64).toString("base64")}`})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${id},id from admin_roles where name=${role}`;
  created.admins.push(id); return { id,email:`${id}@test.invalid`,password };
};
const signIn = async (context, account) => { const page=await context.newPage(); await page.goto(`${base}/admin/login`); await page.getByLabel("Email Address").fill(account.email); await page.getByLabel("Password").fill(account.password); await page.getByRole("button",{name:"Sign in to admin"}).click(); await page.waitForURL(/\/admin\/dashboard/); return page; };
const api = (context, method, path, data, headers={}) => context.request.fetch(`${base}${path}`,{method,data,headers:{origin:base,...headers}});
const albumBody = (categoryId,title,photos=[]) => ({title,slug:`gd-${run}-${title.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`,categoryId,eventId:null,location:"Synthetic",shortDescription:"",photos,coverPhotoId:photos[0]?.id??"",components:[],seo:{metaTitle:"",metaDescription:"",canonical:"",robots:"index",ogImage:""}});

try {
  await assertServerUsesTestDatabase(db,base);
  const publisher=await admin("content_admin"), viewer=await admin("blog_writer");
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900}}), page=await signIn(context,publisher);
  const viewerContext=await browser.newContext(); await signIn(viewerContext,viewer); const anonymous=await browser.newContext();
  const [category]=await db`insert into cms_gallery_categories (name,slug,is_visible) values (${`Synthetic ${run}`},${`gd-${run}`},true) returning id`; created.categories.push(category.id);
  const [writePermission]=await db`select id from admin_permissions where permission_key='cms.gallery.write'`;
  const roleName=`gd_editor_${run}`;
  const [role]=await db`insert into admin_roles (name,description) values (${roleName},'synthetic Gallery write-only test role') returning id`; created.roles.push(role.id);
  await db`insert into admin_role_permissions (role_id,permission_id) values (${role.id},${writePermission.id})`;
  const editor=await admin(roleName), editorContext=await browser.newContext(); await signIn(editorContext,editor);
  const photoUrl="/home/globe-image.png";
  const [media]=await db`insert into cms_media (file_name,file_url,mime_type,file_size) values (${`gd-${run}.png`},${photoUrl},'image/png',1024) returning id`; created.media.push(media.id);
  const photos=Array.from({length:18},(_,i)=>({id:randomUUID(),mediaId:media.id,url:photoUrl,thumbUrl:photoUrl,alt:`Synthetic ${i+1}`,caption:""}));
  const create=async(title,items=[])=>{const r=await api(context,"POST","/api/admin/gallery/albums",albumBody(category.id,title,items),{"content-type":"application/json"});const b=await r.json();assert.equal(r.status(),200,JSON.stringify(b));created.albums.push(b.data.id);return b.data;};
  const draft=await create("eighteen",photos);
  const published=await create("published",photos.slice(0,1));
  assert.equal((await api(context,"POST",`/api/admin/gallery/albums/${published.id}/publish`,{expectedVersion:published.draftVersion},{"content-type":"application/json"})).status(),200);
  const empty=await create("empty");
  const archived=await create("archived",photos.slice(0,1));
  assert.equal((await api(context,"POST",`/api/admin/gallery/albums/${archived.id}/archive`)).status(),200);

  await check("write-only editor may delete an empty never-published draft, but published and archived states require publish",async()=>{
    const editorDraft=await create("editor-draft");
    assert.equal((await api(editorContext,"DELETE",`/api/admin/gallery/albums/${editorDraft.id}`)).status(),200);
    const editorPublished=await create("editor-published",photos.slice(0,1));
    await api(context,"POST",`/api/admin/gallery/albums/${editorPublished.id}/publish`,{expectedVersion:editorPublished.draftVersion},{"content-type":"application/json"});
    assert.equal((await api(editorContext,"DELETE",`/api/admin/gallery/albums/${editorPublished.id}`)).status(),403);
    assert.equal((await api(context,"DELETE",`/api/admin/gallery/albums/${editorPublished.id}`)).status(),200);
    assert.equal((await api(editorContext,"DELETE",`/api/admin/gallery/albums/${archived.id}`)).status(),403);
    assert.equal((await api(context,"DELETE",`/api/admin/gallery/albums/${archived.id}`)).status(),200);
  });

  await check("anonymous, missing permission, invalid origin and malformed id are rejected",async()=>{
    assert.equal((await api(anonymous,"DELETE",`/api/admin/gallery/albums/${draft.id}`)).status(),401);
    assert.equal((await api(viewerContext,"DELETE",`/api/admin/gallery/albums/${draft.id}`)).status(),403);
    assert.equal((await context.request.fetch(`${base}/api/admin/gallery/albums/${draft.id}`,{method:"DELETE",headers:{origin:"https://invalid.example"}})).status(),403);
    assert.equal((await api(context,"DELETE","/api/admin/gallery/albums/nope")).status(),404);
  });
  await check("published album deletes directly, versions and redirect are removed, audit records counts",async()=>{
    const address=`/gallery/images/${published.slug}`;
    await db`insert into cms_page_redirects (old_path,new_path) values (${`/gallery/images/old-${run}`},${address})`;
    const response=await api(context,"DELETE",`/api/admin/gallery/albums/${published.id}`),body=await response.json();
    assert.equal(response.status(),200); assert.equal(body.data.photoEntriesRemoved,1);
    assert.equal((await db`select id from cms_gallery_albums where id=${published.id}`).length,0);
    assert.equal((await db`select id from cms_gallery_versions where album_id=${published.id}`).length,0);
    assert.equal((await db`select id from cms_page_redirects where old_path=${`/gallery/images/old-${run}`} or new_path=${address}`).length,0);
    assert.equal((await db`select action,old_values,new_values from cms_audit_logs where entity_id=${published.id} and action='gallery.permanently_deleted'`).length,1);
    assert.equal((await api(context,"DELETE",`/api/admin/gallery/albums/${published.id}`)).status(),404);
    assert.equal((await context.request.get(`${base}${address}`)).status(),404);
    const sitemap=await context.request.get(`${base}/gallery/images/sitemap.xml`);
    assert.equal(sitemap.status(),200); assert.equal((await sitemap.text()).includes(published.slug),false,"deleted album omitted from the Gallery sitemap");
  });
  await check("18-photo draft deletion preserves shared Media Library, static image and category",async()=>{
    const before=(await db`select count(*)::int n from cms_gallery_albums where category_id=${category.id}`)[0].n;
    const response=await api(context,"DELETE",`/api/admin/gallery/albums/${draft.id}`),body=await response.json();
    assert.equal(response.status(),200); assert.equal(body.data.photoEntriesRemoved,18);
    assert.equal((await db`select id from cms_gallery_albums where id=${draft.id}`).length,0);
    assert.equal((await db`select id from cms_media where id=${media.id}`).length,1);
    assert.equal((await context.request.get(`${base}${photoUrl}`)).status(),200);
    assert.equal((await db`select id from cms_gallery_categories where id=${category.id}`).length,1);
    assert.equal((await db`select count(*)::int n from cms_gallery_albums where category_id=${category.id}`)[0].n,before-1);
  });
  await check("empty album deletion and repeat deletion use correct success and 404 responses",async()=>{
    assert.equal((await api(context,"DELETE",`/api/admin/gallery/albums/${empty.id}`)).status(),200);
    assert.equal((await api(context,"DELETE",`/api/admin/gallery/albums/${empty.id}`)).status(),404);
  });
  await check("dashboard delete confirmation can be cancelled without changing album",async()=>{
    const row=await create("cancel",photos.slice(0,1)); await page.goto(`${base}/admin/dashboard/gallery`);
    for (const width of [320,390,768,1024,1440,1920]) {
      await page.setViewportSize({width,height:900}); await page.goto(`${base}/admin/dashboard/gallery`);
      await page.getByLabel("Search albums").fill(`gd-${run}-cancel`);
      const tr=page.locator("tr",{hasText:"cancel"}); await tr.waitFor(); const button=tr.getByRole("button",{name:"Delete"}); await button.waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,`no document overflow at ${width}px`);
      await button.click(); const dialog=page.getByRole("alertdialog"); await dialog.waitFor(); assert.match(await dialog.innerText(),/1 photograph/);
      const rect=await dialog.boundingBox(); assert.ok(rect && rect.x>=0 && rect.y>=0 && rect.x+rect.width<=width && rect.y+rect.height<=900,`dialog within viewport at ${width}px`);
      if(width===390) await page.screenshot({path:"work/gallery-delete-confirmation.png"});
      await dialog.getByRole("button",{name:"Cancel"}).click(); await dialog.waitFor({state:"detached"});
    }
    await page.setViewportSize({width:1440,height:900}); await page.goto(`${base}/admin/dashboard/gallery`); await page.getByLabel("Search albums").fill(`gd-${run}-cancel`);
    const tr=page.locator("tr",{hasText:"cancel"}); await tr.waitFor();
    assert.equal((await db`select id from cms_gallery_albums where id=${row.id}`).length,1,"cancel preserved the album");
    await page.screenshot({path:"work/gallery-delete-button.png"});
    const before=await page.locator("section[aria-label='Gallery overview']").innerText();
    await tr.getByRole("button",{name:"Delete"}).click();
    await page.getByRole("alertdialog").getByRole("button",{name:"Delete",exact:true}).click();
    await page.getByText("Album deleted successfully.",{exact:true}).first().waitFor();
    await tr.waitFor({state:"detached"});
    await page.getByLabel("Search albums").fill("");
    const after=await page.locator("section[aria-label='Gallery overview']").innerText();
    assert.notEqual(after,before,"statistics refresh after successful deletion");
    assert.equal((await db`select id from cms_gallery_albums where id=${row.id}`).length,0,"UI deletion persisted");
  });
} finally {
  if(browser) await browser.close();
  for(const id of created.albums) { await db`delete from cms_gallery_versions where album_id=${id}`.catch(()=>{}); await db`delete from cms_gallery_albums where id=${id}`.catch(()=>{}); await db`delete from cms_audit_logs where entity_id=${id}`.catch(()=>{}); }
  await db`delete from cms_page_redirects where old_path like ${`/gallery/images/old-${run}`} or new_path like ${`/gallery/images/gd-${run}-%`}`.catch(()=>{});
  for(const id of created.categories) await db`delete from cms_gallery_categories where id=${id}`.catch(()=>{});
  for(const id of created.media) await db`delete from cms_media where id=${id}`.catch(()=>{});
  for(const id of created.admins) { await db`delete from cms_audit_logs where admin_id=${id}`; await db`delete from admin_sessions where admin_id=${id}`.catch(()=>{}); await db`delete from admin_user_roles where user_id=${id}`; await db`delete from admin_users where id=${id}`; }
  for(const id of created.roles) { await db`delete from admin_user_roles where role_id=${id}`; await db`delete from admin_role_permissions where role_id=${id}`; await db`delete from admin_roles where id=${id}`; }
  await release();
  const passed=results.filter(x=>x.result==="PASS").length,failed=results.filter(x=>x.result==="FAIL").length;
  console.log(JSON.stringify({passed,failed,results},null,2)); if(failed) process.exitCode=1;
}
