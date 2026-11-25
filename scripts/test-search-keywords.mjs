import assert from "node:assert/strict";
import { searchConcepts } from "../lib/search/keywords.ts";

assert.deepEqual(searchConcepts("x' OR 1=1 --"), [], "SQL-like fragments must not become broad search concepts");
assert.deepEqual(searchConcepts(";;; -- /* ???"), [], "punctuation-only input must produce no concepts");
assert.deepEqual(searchConcepts("MBBS Russia"), [["mbbs"], ["russia"]]);
assert.deepEqual(searchConcepts("Russia mein MBBS"), [["russia"], ["mbbs"]]);
assert.deepEqual(searchConcepts("Russia me MBBS fees"), [["russia"], ["mbbs"], ["fee", "cost", "tuition"]]);

console.log("Search keyword regressions passed.");
