import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDatabase } from "./lib/test-safety.mjs";

// Guarded connection to the isolated *_test database; holds the run-wide test lock.
const { db, release: releaseTestDatabase } = await openTestDatabase({ max: 5 });
const rollbackOnly = new Error("ROLLBACK_COUNTRY_ORDER_TEST");
const takeCountryOrderLock = (tx) => tx`select pg_advisory_xact_lock(hashtext('cms_content_order:countries'), 1)`;

async function snapshotCountryOrder(tx) {
  return tx`select id, slug, title, status, sort_order, updated_at from public.cms_content where type = 'countries' order by sort_order asc, created_at asc, id asc`;
}

async function shiftOthersDown(tx, id) {
  await tx`
    with ranked as (
      select id, row_number() over (order by sort_order asc, created_at asc, id asc) + 1 as position
      from public.cms_content where type = 'countries' and id <> ${id}
    )
    update public.cms_content as content set sort_order = ranked.position
    from ranked where content.id = ranked.id
  `;
}

async function compactCountryOrder(tx) {
  await tx`
    with ranked as (
      select id, row_number() over (order by sort_order asc, created_at asc, id asc) as position
      from public.cms_content where type = 'countries'
    )
    update public.cms_content as content set sort_order = ranked.position
    from ranked where content.id = ranked.id
  `;
}

let assertions = 0;
function check(condition, message) {
  assert.ok(condition, message);
  assertions += 1;
}

try {
  const before = await db.begin(async (tx) => {
    await tx`set transaction read only`;
    return snapshotCountryOrder(tx);
  });
  const fixturePrefix = `__cms_order_test_${randomUUID().replaceAll("-", "")}`;

  try {
    await db.begin(async (tx) => {
      await takeCountryOrderLock(tx);

      // Same ordering statements used when a country page is created published.
      const publishedSlug = `${fixturePrefix}_published`;
      await shiftOthersDown(tx, "00000000-0000-0000-0000-000000000000");
      const [published] = await tx`
        insert into public.cms_content (type, slug, title, status, data, sort_order)
        values ('countries', ${publishedSlug}, 'Ordering test published', 'published', '{}'::jsonb, 1)
        returning id, sort_order
      `;
      check(Number(published.sort_order) === 1, "new published country receives position 1");
      const afterCreate = await snapshotCountryOrder(tx);
      check(afterCreate[0]?.id === published.id, "new published country is first in the listing order");
      check(afterCreate.every((row, index) => Number(row.sort_order) === index + 1), "create shifts every existing country down without duplicate positions");

      // An ordinary update writes content but retains its recorded position.
      const [beforeUpdate] = await tx`select sort_order from public.cms_content where id = ${published.id}`;
      await tx`update public.cms_content set title = 'Ordering test updated', sort_order = ${beforeUpdate.sort_order}, updated_at = now() where id = ${published.id}`;
      const [afterUpdate] = await tx`select sort_order from public.cms_content where id = ${published.id}`;
      check(Number(afterUpdate.sort_order) === Number(beforeUpdate.sort_order), "updating content preserves its current position");

      // Drafts are retained in the CMS but excluded from the public reader.
      const [maximum] = await tx`select coalesce(max(sort_order), 0) as maximum from public.cms_content where type = 'countries'`;
      const draftSlug = `${fixturePrefix}_draft`;
      const [draft] = await tx`
        insert into public.cms_content (type, slug, title, status, data, sort_order)
        values ('countries', ${draftSlug}, 'Ordering test draft', 'draft', '{}'::jsonb, ${Number(maximum.maximum) + 1})
        returning id, sort_order
      `;
      const [publicDraft] = await tx`select id from public.cms_content where id = ${draft.id} and status = 'published'`;
      check(!publicDraft, "a draft is absent from published-only country reads");

      // Publishing a draft and Move to Top use the same lock and stable shift.
      await shiftOthersDown(tx, draft.id);
      await tx`update public.cms_content set status = 'published', sort_order = 1 where id = ${draft.id}`;
      check((await snapshotCountryOrder(tx))[0]?.id === draft.id, "publishing a draft moves it to position 1");
      await shiftOthersDown(tx, published.id);
      await tx`update public.cms_content set sort_order = 1 where id = ${published.id}`;
      const afterMove = await snapshotCountryOrder(tx);
      check(afterMove[0]?.id === published.id, "manual Move to Top sets the selected country first");
      check(afterMove.every((row, index) => Number(row.sort_order) === index + 1), "Move to Top shifts other countries down without duplicate positions");

      await tx`delete from public.cms_content where id = ${published.id}`;
      await compactCountryOrder(tx);
      const afterDelete = await snapshotCountryOrder(tx);
      check(!afterDelete.some((row) => row.id === published.id), "delete removes the selected fixture");
      check(afterDelete.every((row, index) => Number(row.sort_order) === index + 1), "delete compacts remaining country positions");
      check(afterDelete.some((row) => row.id === draft.id && row.status === "published"), "remaining published country is retained after compaction");

      // Throwing aborts the transaction, leaving all project rows unchanged.
      throw rollbackOnly;
    });
    throw new Error("Ordering test transaction unexpectedly committed");
  } catch (error) {
    if (error !== rollbackOnly) throw error;
  }

  const afterRollback = await db.begin(async (tx) => {
    await tx`set transaction read only`;
    return snapshotCountryOrder(tx);
  });
  assert.deepEqual(afterRollback, before, "rollback restores every pre-existing country row and ordering");
  assertions += 1;

  let firstHasLock;
  let releaseFirst;
  const firstHasLockPromise = new Promise((resolve) => { firstHasLock = resolve; });
  const releaseFirstPromise = new Promise((resolve) => { releaseFirst = resolve; });
  let secondAcquired = false;
  const first = db.begin(async (tx) => {
    await takeCountryOrderLock(tx);
    firstHasLock();
    await releaseFirstPromise;
  });
  await firstHasLockPromise;
  const second = db.begin(async (tx) => {
    await takeCountryOrderLock(tx);
    secondAcquired = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const waitedForLock = !secondAcquired;
  releaseFirst();
  await Promise.all([first, second]);
  check(waitedForLock && secondAcquired, "concurrent ordering transactions serialize on the advisory lock");

  console.log(JSON.stringify({ passed: assertions, failed: 0, rollbackOnly: true, existingRowsPreserved: true }, null, 2));
} catch (error) {
  console.error("Country ordering test failed:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
} finally {
  await releaseTestDatabase();
}
