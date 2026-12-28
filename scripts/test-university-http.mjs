// Committed fixtures are required because HTTP handlers use separate DB connections.
// Every fixture is identified by this run's UUID and removed in finally.
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, scryptSync } from 'node:crypto';
import { mkdir, copyFile, unlink, writeFile } from 'node:fs/promises';
import { assertServerUsesTestDatabase, openTestDatabase, testServerUrl } from "./lib/test-safety.mjs";

const base = testServerUrl();
assert.equal(new URL(base).hostname, 'localhost', 'Tests require a local server');
// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase();
const run = randomUUID();
const adminIds = [randomUUID(), randomUUID()];
// Index 3 has an invalid storage key (failed-deletion check); index 4 is referenced only by a component template.
const mediaIds = Array.from({ length: 5 }, () => randomUUID());
const universityIds = [];
const fixtureSlugs = [];
const files = [];
const checks = [];
let cookie = '';
let before, after;
let originalUniversities;
async function universityFingerprint() { return (await db`select md5(string_agg(to_jsonb(u)::text,'' order by id)) fingerprint from universities u`)[0].fingerprint; }
async function counts() { return (await db`select (select count(*)::int from countries) countries, (select count(*)::int from universities) universities, (select count(*)::int from cms_pages) pages, (select count(*)::int from cms_sections) sections, (select count(*)::int from cms_page_versions) versions, (select count(*)::int from cms_media) media, (select count(*)::int from admin_users) admins, (select count(*)::int from cms_component_templates) templates`)[0]; }
async function request(path, method = 'GET', body, expected = 200, auth = cookie, origin = base) {
  const response = await fetch(base + path, { method, headers: { cookie: auth, origin, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await response.text();
  if(response.status !== expected) await writeFile('work/university-http-failure.txt',text);
  assert.equal(response.status, expected, `${method} ${path}: ${text.slice(0, 500)}`);
  return { response, text, json: text.startsWith('{') ? JSON.parse(text) : null };
}
function check(name, fn) { fn(); checks.push(name); console.log('PASS', name); }
const endpoint = id => `/api/admin/universities/${id}/page`;
async function read(id) { return (await request(endpoint(id))).json.data; }
async function save(id, body, status = 'draft') {
  const result = await request(endpoint(id), 'PUT', { ...body, status });
  body.expectedVersion = result.json.data.version;
  return read(id);
}
/**
 * A new university starts at draft version 1 with the master template and its "master-template" marker (covered by
 * test-university-master-template.mts). This suite tests authored and inherited pages, which start without a marker, so
 * after checking that starting point it removes that one version row. Only a fixture of this run can match.
 */
async function resetNewFixtureVersion(id, slug) {
  assert.ok(universityIds.includes(id) && fixtureSlugs.includes(slug) && slug.includes(run), 'only fixtures created by this run may be reset');
  const created = await read(id);
  assert.equal(created.version, 1, 'a new university starts at draft version 1');
  assert.equal(created.contentSource, 'master-template', 'a new university is marked as template content');
  const removed = await db`delete from cms_page_versions v using cms_pages p, universities u where v.page_id=p.id and p.university_id=u.id and u.id=${id} and u.slug=${slug} and v.version_number=1 returning v.id`;
  assert.equal(removed.length, 1, 'exactly the initial version row of the fixture is removed');
}
try {
  // Abort before any mutation unless the server under test reads the test database.
  await assertServerUsesTestDatabase(db, base);
  before = await counts();
  originalUniversities = await universityFingerprint();
  const [russia] = await db`select id, slug from countries where slug = 'mbbs-in-russia'`;
  assert.ok(russia);
  const password = randomBytes(24).toString('hex');
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString('base64')}$${scryptSync(password, salt, 64).toString('base64')}`;
  for (const id of adminIds) await db`insert into admin_users (id,email,password_hash) values (${id},${`${id}@test.invalid`},${hash})`;
  await db`insert into admin_user_roles (user_id,role_id) select ${adminIds[0]},id from admin_roles where name='content_admin'`;
  async function login(id) { const result = await request('/api/admin/login','POST',{email:`${id}@test.invalid`,password}); return result.response.headers.get('set-cookie').split(';')[0]; }
  cookie = await login(adminIds[0]);
  const deniedCookie = await login(adminIds[1]);
  await mkdir('public/uploads/cms', { recursive: true });
  for (let i=0;i<mediaIds.length;i++) {
    const id=mediaIds[i], key=`${id}.png`, url=`/uploads/cms/${key}`;
    if(i!==3) { const file=`public${url}`; files.push(file); await copyFile('public/svg/card-image.png',file); }
    await db`insert into cms_media (id,file_name,file_url,mime_type,storage_key,storage_provider,uploaded_by) values (${id},${key},${url},'image/png',${i===3?'invalid-test-key':key},'local',${adminIds[0]})`;
  }
  const images=mediaIds.map(id=>`/uploads/cms/${id}.png`);
  const mediaList=(await request('/api/admin/media?type=images&pageSize=100')).json.data;
  check('media picker API lists fixture images',()=>assert.ok(mediaIds.every(id=>mediaList.some(row=>row.id===id))));
  const bodies=[];
  for(let i=0;i<2;i++) {
    const name=`Test University ${i===0?'A':'B'} ${run}`, slug=`test-${run}-${i}`;
    fixtureSlugs.push(slug);
    const university={name,slug,description:`Description ${i} ${run}`,featuredImage:images[i],logo:'',city:'Test city',establishedYear:2000,website:'https://example.edu',heroButtonText:`Apply ${i}`,heroButtonUrl:'/contact-us'};
    const record={...university}; delete record.heroButtonText; delete record.heroButtonUrl;
    const created=(await request('/api/admin/universities','POST',{...record,countryId:russia.id,published:false,sortOrder:0},201)).json.data;
    universityIds.push(created.id);
    assert.equal(created.countryId,russia.id);
    await resetNewFixtureVersion(created.id,slug);
    const initialized=await read(created.id);
    const expectedTypes=['hero','overview','accreditation','fmge-classes','why-choose-us','eligibility','mbbs-duration','admission-process','documents','benefits','fees-structure','faculty','hostel-facilities','events','testimonials','faq'];
    assert.deepEqual(initialized.sections.map(section=>section.type),expectedTypes);
    await request('/api/admin/universities','POST',{...record,countryId:russia.id,published:false,sortOrder:0},409);
    const heroMoved=[...initialized.sections];
    heroMoved.splice(0,1); heroMoved.splice(1,0,initialized.sections[0]);
    const orderSave=await request(endpoint(created.id),'PUT',{status:'draft',expectedVersion:0,university,sections:heroMoved,seo:{title:name,description:'',keywords:''}});
    assert.deepEqual((await read(created.id)).sections.map(section=>section.type),['overview','hero',...expectedTypes.slice(2)]);
    const heroRestored=[...heroMoved]; heroRestored.splice(1,1); heroRestored.splice(0,0,initialized.sections[0]);
    await request(endpoint(created.id),'PUT',{status:'draft',expectedVersion:orderSave.json.data.version,university,sections:heroRestored,seo:{title:name,description:'',keywords:''}});
    const sections=[
      {id:randomUUID(),type:'overview',label:'Introduction',visible:true,data:{heading:`Introduction ${i}`,body:`Body ${i} ${run}`,imageUrl:images[i]}},
      {id:randomUUID(),type:'accreditation',label:'Accreditation',visible:true,data:{heading:'Recognitions',items:[{title:`Accreditation ${i}`,description:`Recognition copy ${i} ${run}`,icon:'globe',imageUrl:images[i],href:'/contact-us'}]}},
      {id:initialized.sections[0].id,type:'hero',label:'Hero',visible:true,data:{heading:`Hero marker ${i} ${run}`,body:'Ordered hero text',imageUrl:images[i]}},
      {id:randomUUID(),type:'faculty',label:'Faculty',visible:true,data:{heading:'Faculty',items:[{title:`Professor ${i}`,department:'Medicine',designation:'Dean',description:`Faculty bio ${i} ${run}`,imageUrl:images[i],href:'/contact-us'}]}},
      {id:randomUUID(),type:'events',label:'Events',visible:true,data:{heading:'Events',items:[{title:`Event ${i}`,date:'2026-11-12',description:`Event copy ${i} ${run}`,imageUrl:images[i],href:'/events'}]}},
      {id:randomUUID(),type:'fees-structure',label:'Fees',visible:true,data:{heading:'Fees',currency:'RUB',feeRows:[{label:`Tuition ${i}`,value:`${i+1}000`}],feeTotal:`${i+1}000`}},
      {id:randomUUID(),type:'faq',label:'FAQ',visible:true,data:{heading:'FAQ',faqs:[{question:`Question ${i}?`,answer:`Answer ${i} ${run}`}]}},
    ];
    const duplicate={...structuredClone(sections[0]),id:randomUUID(),label:'Duplicate'};
    sections.push(duplicate);
    const body={university,sections,seo:{title:name,description:`SEO ${i}`,keywords:''},expectedVersion:2}; bodies.push(body);
    const loaded=await save(created.id,body);
    check(`draft ${i} reload preserves all fields/order/IDs`,()=>{assert.deepEqual(loaded.sections,sections); for(const [key,value] of Object.entries(university)) assert.deepEqual(loaded.university[key],value);assert.deepEqual(loaded.seo,body.seo);});
    const [snapshot]=await db`select v.snapshot from cms_page_versions v join cms_pages p on p.id=v.page_id where p.university_id=${created.id} order by version_number desc limit 1`;
    assert.deepEqual(snapshot.snapshot.sections,sections);
    await request(`/mbbs-abroad/${russia.slug}/${slug}`,'GET',undefined,404);
  }
  const [a,b]=universityIds, [body,bodyB]=bodies;
  const verificationName=`Verification Fixture ${run}`, verificationSlug=`verification-${run}`;
  fixtureSlugs.push(verificationSlug);
  const verificationUniversity={name:verificationName,slug:verificationSlug,description:`Verification fixture ${run}`,featuredImage:images[0],logo:'',city:'Test city',establishedYear:2001,website:'https://example.edu'};
  const verificationCreated=(await request('/api/admin/universities','POST',{...verificationUniversity,countryId:russia.id,published:false,sortOrder:0},201)).json.data;
  const verificationId=verificationCreated.id;
  universityIds.push(verificationId);
  await resetNewFixtureVersion(verificationId,verificationSlug);
  const verificationSectionId=randomUUID();
  const sampleClaim={title:'Globally Recognized Degree',description:'Accredited by WHO, MCI/NMC, and UNESCO, allowing graduates to practice medicine globally after clearing the screening tests.'};
  const secondSampleClaim={...sampleClaim,title:'Second inherited claim'};
  const repeatedBenefit={title:`Repeated benefit ${run}`,description:`Identical benefit copy ${run}`};
  let verificationBody={status:'draft',expectedVersion:0,contentSource:'inherited-legacy',university:verificationUniversity,seo:{title:verificationName,description:'',keywords:''},sections:[{id:verificationSectionId,type:'benefits',label:'Benefits',visible:true,data:{titleGreen:'Benefits of Studying MBBS in',titleBlue:verificationName,items:[repeatedBenefit,repeatedBenefit,sampleClaim,secondSampleClaim]}}]};
  const verificationEndpoint=endpoint(verificationId);
  async function saveVerification({status='draft',verification,reviewConfirmed,sections=verificationBody.sections}={},expected=200,auth=cookie) {
    const payload={...verificationBody,status,sections,...(verification?{verification}:{}),...(reviewConfirmed!==undefined?{inheritedReviewConfirmed:reviewConfirmed}:{})};
    const result=await request(verificationEndpoint,'PUT',payload,expected,auth);
    if(result.json?.data?.version!==undefined){verificationBody.expectedVersion=result.json.data.version;verificationBody.sections=result.json.data.sections??sections;}
    return result;
  }
  await request(verificationEndpoint,'PUT',verificationBody,200);
  verificationBody.expectedVersion=1;
  verificationBody.sections=(await read(verificationId)).sections;
  const sampleSection=()=>verificationBody.sections.find(section=>section.id===verificationSectionId);
  const sampleAt=(index)=>sampleSection().data.items[index];
  const verificationAudit=async()=>db`select l.new_values from cms_audit_logs l join cms_pages p on p.id=l.entity_id where p.university_id=${verificationId} and l.action='university_page.verification_changed' order by l.created_at`;

  const forged=structuredClone(verificationBody);
  forged.sections[0].data.items[2].verified={universityId:verificationId,snapshot:'forged'};
  const forgedSave=await request(verificationEndpoint,'PUT',forged,200);
  verificationBody.expectedVersion=forgedSave.json.data.version;
  verificationBody.sections=forgedSave.json.data.sections;
  check('ordinary content saves discard forged verification marks',()=>assert.equal(sampleAt(2).verified,undefined));
  const versionBeforeDenied=verificationBody.expectedVersion;
  const unauthorizedGrant={grant:[{sectionId:verificationSectionId,itemIndex:2,item:sampleClaim}]};
  await request(verificationEndpoint,'PUT',{...verificationBody,verification:unauthorizedGrant},401,'');
  await request(verificationEndpoint,'PUT',{...verificationBody,verification:unauthorizedGrant},403,deniedCookie);
  await request(verificationEndpoint,'PUT',{...verificationBody,verification:{grant:[{sectionId:'bad-id',itemIndex:2,item:sampleClaim}]}},400);
  const afterDenied=await read(verificationId);
  const auditAfterDenied=await verificationAudit();
  check('unauthorized and invalid verification attempts leave draft version and audit log unchanged',()=>{
    assert.equal(afterDenied.version,versionBeforeDenied);
    assert.equal(auditAfterDenied.length,0);
  });

  const firstGrant=await saveVerification({verification:{grant:[{sectionId:verificationSectionId,itemIndex:2,item:sampleClaim}]}});
  const grantedItem=sampleAt(2);
  const grantAudit=await verificationAudit();
  check('valid grant is stored for this university and audited',()=>{
    assert.equal(firstGrant.json.data.sections[0].data.items[2].verified.universityId,verificationId);
    assert.equal(grantAudit.length,1);
    assert.deepEqual(grantAudit[0].new_values.granted,[`${verificationSectionId}#2`]);
  });
  await saveVerification({status:'published',reviewConfirmed:true});
  const verifiedPublic=(await request(`/${verificationSlug}`)).text;
  check('authorized publication renders verified sample content and both identical benefit cards',()=>{
    assert.ok(verifiedPublic.includes(sampleClaim.description));
    assert.ok((verifiedPublic.match(new RegExp(`Identical benefit copy ${run}`,'g'))??[]).length>=2);
  });

  bodyB.sections.push({id:randomUUID(),type:'benefits',label:'Benefits',visible:true,data:{items:[grantedItem]}});
  const copiedPage=await save(b,bodyB);
  bodyB.sections=copiedPage.sections;
  check('copying verified content to another university does not carry its mark',()=>assert.equal(copiedPage.sections.find(section=>section.type==='benefits').data.items[0].verified,undefined));
  const copiedSection=bodyB.sections.find(section=>section.type==='benefits');
  const copiedClaim={...grantedItem}; delete copiedClaim.verified;
  const beforeWrongPageGrant=await read(b);
  await request(endpoint(b),'PUT',{...bodyB,status:'draft',verification:{grant:[{sectionId:copiedSection.id,itemIndex:0,item:copiedClaim}]}},400);
  const afterWrongPageGrant=await read(b);
  check('verification grant is refused on an ordinary non-inherited university page',()=>{
    assert.equal(afterWrongPageGrant.version,beforeWrongPageGrant.version);
    assert.equal(afterWrongPageGrant.sections.find(section=>section.type==='benefits').data.items[0].verified,undefined);
  });

  const stableVersion=verificationBody.expectedVersion;
  const beforeFailedAudit=(await verificationAudit()).length;
  await saveVerification({verification:{grant:[
    {sectionId:verificationSectionId,itemIndex:3,item:secondSampleClaim},
    {sectionId:verificationSectionId,itemIndex:39,item:sampleClaim},
  ]}},400);
  const afterFailedGrant=await read(verificationId);
  const auditAfterFailedGrant=await verificationAudit();
  check('failed multi-item grant rolls back earlier item and creates no audit/version',()=>{
    assert.equal(afterFailedGrant.version,stableVersion);
    assert.equal(auditAfterFailedGrant.length,beforeFailedAudit);
    assert.equal(afterFailedGrant.sections[0].data.items[3].verified,undefined);
  });

  await saveVerification({verification:{revoke:[{sectionId:verificationSectionId,itemIndex:2}]}});
  const revokeAudit=await verificationAudit();
  check('verification revocation removes the mark and creates the expected audit record',()=>{
    assert.equal(sampleAt(2).verified,undefined);
    assert.deepEqual(revokeAudit.at(-1).new_values.revoked,[`${verificationSectionId}#2`]);
  });
  await saveVerification({status:'published',reviewConfirmed:true});
  const revokedPublic=(await request(`/${verificationSlug}`)).text;
  check('republishing after revocation hides the inherited sample claim',()=>assert.ok(!revokedPublic.includes(sampleClaim.description)));

  await saveVerification({verification:{grant:[{sectionId:verificationSectionId,itemIndex:2,item:sampleClaim}]}});
  verificationBody.sections=structuredClone(verificationBody.sections);
  verificationBody.sections[0].data.items[2].description+=' Edited after review.';
  await saveVerification();
  check('editing previously verified text invalidates its mark',()=>assert.equal(sampleAt(2).verified,undefined));

  const publishVersion=verificationBody.expectedVersion;
  const publishDenied=await saveVerification({status:'published',reviewConfirmed:false},409);
  check('inherited content still requires explicit review before publication',()=>{
    assert.equal(publishDenied.json.error.reviewRequired,true);
  });
  assert.equal((await read(verificationId)).version,publishVersion,'refused publish must not create a version');
  await saveVerification({status:'published',reviewConfirmed:true});
  const verificationPublic=(await request(`/${verificationSlug}`)).text;
  check('published verification fixture renders both identical cards and filters unverified sample claims',()=>{
    assert.ok((verificationPublic.match(new RegExp(`Identical benefit copy ${run}`,'g'))??[]).length>=2,'both identical benefits must render');
    assert.ok(!verificationPublic.includes(sampleClaim.description),`sample claim leaked into public HTML: ${verificationPublic.slice(Math.max(0,verificationPublic.indexOf(sampleClaim.description)-120),verificationPublic.indexOf(sampleClaim.description)+sampleClaim.description.length+120)}`);
  });
  await request(endpoint(a),'PUT',{...body,status:'draft'},401,'');
  await request(endpoint(a),'PUT',{...body,status:'draft'},403,deniedCookie);
  await request(endpoint(a),'PUT',{...body,status:'draft'},403,cookie,'https://invalid.example');
  await request(endpoint(a),'PUT',{...body,status:'draft',university:{...body.university,heroButtonUrl:'javascript:alert(1)'}},400);
  await request(endpoint(a),'PUT',{...body,status:'draft',sections:[{...body.sections[0],data:{html:'<script>alert(1)</script>'}}]},400);
  await request(endpoint(a),'PUT',{...body,status:'draft',university:{...body.university,featuredImage:`/uploads/cms/${randomUUID()}.png`}},400);
  checks.push('anonymous, permission, origin, unsafe links/content and invalid media denied');
  await request(`/api/admin/media/${mediaIds[0]}`,'DELETE',undefined,409);
  body.sections=body.sections.filter(s=>s.label!=='Duplicate');
  await save(a,body,'published');
  const legacyUrl=`/mbbs-abroad/${russia.slug}/${body.university.slug}`;
  const legacyRedirect=await request(legacyUrl,'GET',undefined,308);
  check('legacy university URL permanently redirects to its canonical root URL',()=>{
    const location=legacyRedirect.response.headers.get('location');
    assert.ok(location, 'redirect includes a Location header');
    console.log(`   Location: ${location}`);
    assert.equal(new URL(location,base).pathname,`/${body.university.slug}`);
  });
  let html=(await request(`/${body.university.slug}`)).text;
  check('published page renders ordered Hero and editable accreditation, faculty, events, fees and FAQ',()=>{for(const value of [body.university.name,`Hero marker 0 ${run}`,body.university.description,'Apply 0',`Body 0 ${run}`,`Accreditation 0`,`Professor 0`,`Faculty bio 0 ${run}`,`Event 0`,`Event copy 0 ${run}`,'2026-11-12','Tuition 0',`Answer 0 ${run}`,images[0]])assert.ok(html.includes(value),value);assert.ok(html.indexOf(`Hero marker 0 ${run}`)>html.indexOf(`Introduction 0`));});
  const persisted=await db`select s.id,s.content,s.sort_order from cms_sections s join cms_pages p on p.id=s.page_id where p.university_id=${a} order by s.sort_order`;
  assert.deepEqual(persisted.map(s=>s.id),body.sections.map(s=>s.id));
  const unchangedB=await read(b);
  body.university.description=`Private revision ${run}`; body.university.featuredImage=images[2]; body.university.heroButtonText='Revised apply';
  body.sections.find(s=>s.type==='faq').data.faqs[0].answer=`Private FAQ ${run}`;
  body.sections.find(s=>s.type==='fees-structure').data.feeRows[0].value='9999';
  await save(a,body);
  assert.deepEqual(await read(b),unchangedB);
  checks.push('university B unchanged after A text/images/fees/FAQ edits');
  const loadedA=await read(a); assert.deepEqual(loadedA.sections,body.sections); assert.equal(loadedA.university.featuredImage,images[2]);
  await request(`/api/admin/media/${mediaIds[2]}`,'DELETE',undefined,409);
  html=(await request(`/${body.university.slug}`)).text;
  check('published/draft isolation',()=>{assert.ok(html.includes(`Description 0 ${run}`));assert.ok(!html.includes(`Private revision ${run}`));assert.ok(!html.includes(images[2]));});
  await request(endpoint(a),'PUT',{...body,status:'draft',expectedVersion:0},409);
  const concurrency=await Promise.all([1,2].map(()=>fetch(base+endpoint(a),{method:'PUT',headers:{cookie,origin:base,'Content-Type':'application/json'},body:JSON.stringify({...body,status:'draft'})})));
  check('concurrent saves have exactly one winner',()=>assert.deepEqual(concurrency.map(r=>r.status).sort(),[200,409]));
  body.expectedVersion=(await read(a)).version;
  await save(a,body,'published');
  html=(await request(`/${body.university.slug}`)).text;
  check('publishing revision updates public content',()=>{assert.ok(html.includes(`Private revision ${run}`));assert.ok(html.includes('Revised apply'));assert.ok(html.includes('9999'));assert.ok(html.includes(images[2]));});
  const heroIndex=body.sections.findIndex(section=>section.type==='hero');
  const [heroSection]=body.sections.splice(heroIndex,1); body.sections.unshift(heroSection);
  const duplicateHero={...structuredClone(heroSection),id:randomUUID(),label:'Extra Hero'};
  await request(endpoint(a),'PUT',{...body,status:'draft',sections:[...body.sections,duplicateHero]},400);
  await save(a,body,'draft');
  html=(await request(`/${body.university.slug}`)).text;
  assert.ok(html.indexOf(`Hero marker 0 ${run}`)>html.indexOf('Introduction 0'),'Draft Hero reorder must remain private');
  await save(a,body,'published');
  html=(await request(`/${body.university.slug}`)).text;
  check('moving Hero back updates the public order and duplicate Hero is rejected',()=>{assert.ok(html.indexOf(`Hero marker 0 ${run}`)<html.indexOf('Introduction 0'));});
  await save(a,body,'unpublished');
  await request(`/mbbs-abroad/${russia.slug}/${body.university.slug}`,'GET',undefined,404);
  const unpublished=await read(a);
  check('unpublish preserves hero action and content',()=>{assert.equal(unpublished.university.heroButtonText,body.university.heroButtonText);assert.deepEqual(unpublished.sections,body.sections);});
  const [afterUnpublish]=await db`select u.published, p.status from universities u join cms_pages p on p.university_id=u.id where u.id=${a}`;
  const listing=(await request(`/api/content/countries/${russia.slug}/universities`)).json.data;
  const legacyRoute=await request(`/universities/${body.university.slug}`,'GET',undefined,308);
  const canonicalRoute=await request(`/${body.university.slug}`);
  check('unpublishing the CMS page keeps the university published and listed',()=>{
    assert.equal(afterUnpublish.status,'draft');
    assert.equal(afterUnpublish.published,true,'canonical university visibility must not change');
    assert.ok(listing.some(row=>row.id===a),'university must stay in the public listing API');
    assert.equal(new URL(legacyRoute.response.headers.get('location'),base).pathname,`/${body.university.slug}`,'legacy university route redirects to its canonical root URL');
    assert.ok(canonicalRoute.text.includes(body.university.name),'canonical university route must still render');
  });
  body.sections.find(s=>s.type==='faq').data.faqs=[];
  await save(a,body,'published');
  html=(await request(`/${body.university.slug}`)).text;
  check('removing FAQ entries does not restore shared sample answers',()=>assert.ok(!html.includes('What are the basic eligibility criteria for studying MBBS abroad?')));
  // Every successful save writes one audit entry (same transaction); refused saves (409/400) write none.
  const audit=await db`select l.action,l.admin_id,l.new_values,l.entity_id from cms_audit_logs l join cms_pages p on p.id=l.entity_id where p.university_id=${a} and l.entity_type='cms_university_page' order by l.created_at`;
  const auditVersions=await db`select v.version_number,v.created_by from cms_page_versions v join cms_pages p on p.id=v.page_id where p.university_id=${a}`;
  check('university page saves are audited: draft, publish and unpublish entries match the saved versions',()=>{
    const actions=new Set(audit.map(row=>row.action));
    for(const action of ['university_page.draft_saved','university_page.published','university_page.unpublished'])assert.ok(actions.has(action),action);
    assert.ok(audit.every(row=>row.admin_id===adminIds[0]&&row.new_values.universityId===a),'actor and university recorded');
    const versions=audit.map(row=>row.new_values.version);
    assert.equal(new Set(versions).size,versions.length,'one entry per saved version');
    for(const version of versions)assert.ok(auditVersions.some(row=>row.version_number===version&&row.created_by===adminIds[0]),`version ${version} exists`);
    assert.equal(Math.max(...versions),Math.max(...auditVersions.map(row=>row.version_number)),'latest save audited');
  });
  await request(`/api/admin/media/${mediaIds[3]}`,'DELETE',undefined,502);
  assert.equal((await db`select id from cms_media where id=${mediaIds[3]}`).length,1);
  checks.push('failed storage deletion preserves DB row');
  await request(`/mbbs-abroad/${russia.slug}/missing-${run}`,'GET',undefined,404);
  assert.deepEqual((await read(b)).sections,bodyB.sections);

  // Previously hardcoded legacy sub-sections: text, lists and photos are editable and render on publish.
  const legacySections=[
    {type:'overview',data:{titleGreen:'Overview',badgeCount:`Badge ${run}`,badgeText:`Badge text ${run}`}},
    {type:'documents',data:{titleGreen:'Documents',imageUrl:images[1],imageAlt:`Documents alt ${run}`,items:[{title:`Document ${run}`,description:''}]}},
    {type:'admission-process',data:{title:'Admission',imageUrl:images[1],imageAlt:`Admission alt ${run}`,ctaLabel:'Apply',ctaHref:'#free-counselling'}},
    {type:'hostel-facilities',data:{title:'Hostel',messTitle:'Mess',messPoints:[`Mess point ${run}`],imageUrl:images[0],imageAlt:`Mess alt ${run}`,items:[{title:`Room ${run}`,description:'Furnished',imageUrl:images[1]}]}},
    {type:'fmge-classes',data:{title:'FMGE',quote:`FMGE quote ${run}`,videoUrl:'',pathwaysTitle:`Pathways ${run}`,pathwaysParagraphs:[`Pathway paragraph ${run}`],standardsLabel:`Standards ${run}`,imageUrl:images[0]}},
    {type:'benefits',data:{titleGreen:'Benefits',videoTitle:`Video title ${run}`,videoBadge:`Video badge ${run}`,watchLabel:`Watch label ${run}`,imageUrl:images[1]}},
    {type:'why-choose-us',data:{titleGreen:'Why',trainingTitleGreen:`Training ${run}`,trainingIntro:`Training intro ${run}`,trainingHighlights:[`Lab highlight ${run}`],imageUrl:images[0],imageAlt:`Training alt ${run}`}},
    {type:'why-choose-us',data:{titleGreen:'Why without training'}},
    {type:'eligibility',data:{heading:'Eligibility',footer:`Footer ${run} emphasis`,footerHighlight:'emphasis'}},
    {type:'testimonials',data:{heading:`Testimonials heading ${run}`,subtitle:`Testimonials intro ${run}`,testimonials:[{name:'Student',role:'MBBS',quote:`Testimonial ${run}`,image:images[0]}]}},
    {type:'faq',data:{heading:`FAQ heading ${run}`,faqs:[{question:`Question ${run}?`,answer:'Answer'}]}},
  ].map((section)=>({id:randomUUID(),label:section.type,visible:true,...section}));
  await request(endpoint(b),'PUT',{...bodyB,status:'draft',sections:[...bodyB.sections,{...legacySections[4],data:{...legacySections[4].data,videoUrl:'https://evil.example/embed/x'}}]},400);
  bodyB.sections=[...bodyB.sections.filter((section)=>section.type==='hero'),...legacySections];
  const savedB=await save(b,bodyB);
  assert.deepEqual(savedB.sections,bodyB.sections,'legacy sub-section fields persist after reload');
  await save(b,bodyB,'published');
  const htmlB=(await request(`/${bodyB.university.slug}`)).text;
  const hasImage=(url)=>htmlB.includes(url)||htmlB.includes(encodeURIComponent(url));
  check('legacy sub-sections (badge, mess, pathways, video, training, footer, headings, photos) render from CMS data',()=>{
    for(const value of [`Badge ${run}`,`Badge text ${run}`,`Document ${run}`,`Documents alt ${run}`,`Admission alt ${run}`,`Mess point ${run}`,`Mess alt ${run}`,`Room ${run}`,`FMGE quote ${run}`,`Pathways ${run}`,`Pathway paragraph ${run}`,`Standards ${run}`,`Video title ${run}`,`Video badge ${run}`,`Watch label ${run}`,`Training ${run}`,`Training intro ${run}`,`Lab highlight ${run}`,`Training alt ${run}`,`Testimonials heading ${run}`,`Testimonials intro ${run}`,`FAQ heading ${run}`,'href="#free-counselling"'])assert.ok(htmlB.includes(value),value);
    assert.match(htmlB,new RegExp(`Footer ${run} <strong class="text-red-400">emphasis</strong>`),'footer emphasis keeps the original style');
    assert.ok(hasImage(images[0])&&hasImage(images[1]),'chosen photos render');
    assert.equal((htmlB.match(/Advanced Clinical/g)??[]).length,0,'a CMS page without training content shows no sample training card');
  });

  // Template independence: A copy of B's component is independent of B, of the template, and of other pages.
  const faqB=bodyB.sections.find((section)=>section.type==='faq');
  const independent=(await request('/api/admin/component-templates','POST',{name:`Independent FAQ ${run}`,sourceUniversityId:b,confirmedGeneric:true,section:faqB},201)).json.data;
  const bBefore=await read(b);
  const copyForA={id:randomUUID(),type:independent.type,label:independent.label,visible:true,data:structuredClone(independent.data)};
  body.sections=[...body.sections,copyForA];
  await save(a,body);
  copyForA.data.faqs[0].question=`Changed only on A ${run}?`;
  await save(a,body);
  const templateNow=(await request('/api/admin/component-templates')).json.data.find((row)=>row.id===independent.id);
  check('template copies are independent of the source page, the template and other pages',()=>{
    assert.deepEqual(templateNow.data,faqB.data,'template keeps its approved content');
    assert.deepEqual(bBefore.sections.find((section)=>section.type==='faq').data,faqB.data,'source university B is unchanged');
  });
  assert.deepEqual((await read(b)).sections,bBefore.sections,'editing the copy on A never touches B');
  assert.ok((await read(a)).sections.some((section)=>section.id===copyForA.id&&section.data.faqs[0].question===`Changed only on A ${run}?`));
  await request(`/api/admin/component-templates/${independent.id}`,'DELETE');

  // Approved component templates
  const templates='/api/admin/component-templates';
  const genericSection={id:randomUUID(),type:'admission-process',label:'Admission steps',visible:true,data:{title:'How admission works',items:[{title:'Apply online',description:`Generic step ${run}`}]}};
  const templateBody={name:`Admission template ${run}`,sourceUniversityId:a,confirmedGeneric:true,section:genericSection};
  await request(templates,'GET',undefined,401,'');
  await request(templates,'POST',templateBody,403,deniedCookie);
  await request(templates,'POST',templateBody,403,cookie,'https://invalid.example');
  await request(templates,'POST',{...templateBody,confirmedGeneric:false},400);
  await request(templates,'POST',{...templateBody,section:{...genericSection,type:'hero'}},400);
  const specific=await request(templates,'POST',{...templateBody,section:{...genericSection,data:{...genericSection.data,title:`About ${body.university.name}`}}},400);
  const pageBeforeTemplates=await read(b);
  const createdTemplate=(await request(templates,'POST',templateBody,201)).json.data;
  await request(templates,'POST',templateBody,409);
  const galleryTemplate=(await request(templates,'POST',{name:`Gallery template ${run}`,sourceUniversityId:a,confirmedGeneric:true,section:{id:randomUUID(),type:'image-gallery',label:'Campus gallery',visible:true,data:{heading:'Campus life',galleryImages:[{url:images[4],caption:'Campus',alt:'Campus'}]}}},201)).json.data;
  await request(`/api/admin/media/${mediaIds[4]}`,'DELETE',undefined,409);
  const listed=(await request(templates)).json.data;
  check('approved templates: auth, approval, university-specific content and media references enforced',()=>{
    assert.match(specific.json.error.message,/mentions/);
    assert.ok(listed.some(row=>row.id===createdTemplate.id&&row.type==='admission-process'&&row.data.items[0].description===`Generic step ${run}`));
    assert.ok(listed.some(row=>row.id===galleryTemplate.id));
  });
  assert.deepEqual(await read(b),pageBeforeTemplates,'saving templates must not change existing university drafts');
  await request(`${templates}/${createdTemplate.id}`,'DELETE',undefined,403,deniedCookie);
  await request(`${templates}/${createdTemplate.id}`,'DELETE');
  await request(`${templates}/${createdTemplate.id}`,'DELETE',undefined,404);
  await request(`${templates}/${galleryTemplate.id}`,'DELETE');
  await request(`/api/admin/media/${mediaIds[4]}`,'DELETE');
  checks.push('template deletion leaves pages untouched and releases media');
} finally {
  // Cleanup is scoped to IDs created by this run, including partial setup failures.
  await db.begin(async tx=>{
    await tx`delete from universities where slug in ${tx(fixtureSlugs.length?fixtureSlugs:[`test-${run}`])}`;
    await tx`delete from universities where id in ${tx(universityIds.length?universityIds:[run])}`;
    await tx`delete from cms_component_templates where created_by in ${tx(adminIds)}`;
    await tx`delete from cms_media where id in ${tx(mediaIds)}`;
    await tx`delete from cms_audit_logs where admin_id in ${tx(adminIds)}`;
    await tx`delete from admin_user_roles where user_id in ${tx(adminIds)}`;
    await tx`delete from admin_users where id in ${tx(adminIds)}`;
  });
  for(const file of files) await unlink(file).catch(error=>{if(error.code!=='ENOENT')throw error;});
  after=await counts();
  const existingUniversitiesUnchanged = originalUniversities === await universityFingerprint();
  await releaseTestDatabase();
  const report={checks,before,after,existingUniversitiesUnchanged,cleanupCountsMatch:JSON.stringify(before)===JSON.stringify(after),browser:'Run separately with npm run test:university-browser'};
  await writeFile('work/university-http-results.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  if(before){ assert.deepEqual(after,before,'Fixture cleanup must restore database counts');
  assert.ok(existingUniversitiesUnchanged,'Existing university records must remain unchanged'); }
}
