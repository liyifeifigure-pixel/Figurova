import test from "node:test";
import assert from "node:assert/strict";
import { restoreFlow, transition } from "../src/features/study/flow.ts";

const load = (saved = null, keys = ["a", "b"], reviews = ["c"], done = 0) =>
  restoreFlow("2026-12-30", "book", keys, reviews, done, saved);
const picked = transition(load(), { type: "picked", keys: ["a","b"] });
const spell = transition(picked, { type: "typed" });

test("learn, retry one word after restart, review and finish", () => {
  assert.equal(picked.phase, "type");
  assert.equal(spell.phase, "spell");
  const first = transition(spell, {type:"passed", key:"a"});
  assert.equal(transition(first, {type:"passed", key:"a"}), first);
  const failed = transition(first, {type:"failed", key:"b"});
  const retry = load(JSON.parse(JSON.stringify(failed)), ["b"], ["c"], 1);
  assert.equal(retry.phase, "type");
  assert.equal(retry.retryKey, "b");
  const again = transition(retry, {type:"typed"});
  assert.equal(again.spellKey, "b");
  assert.equal(again.retryKey, "");
  const passed = transition(again, {type:"passed", key:"b"});
  const review = transition(passed, {type:"spelled", hasReviews:true});
  assert.equal(review.phase, "review");
  const result = transition(review, {type:"reviewed"});
  assert.equal(result.doneCount, 3);
  assert.equal(transition(result, {type:"finished"}).phase, "done");
});

test("empty, review only and no review", () => {
  assert.equal(load(null, [], []).phase, "done");
  assert.equal(load(null, []).phase, "review");
  assert.equal(transition(spell, {type:"spelled",hasReviews:false}).phase,"done");
});

test("ignore stale scopes, dates, cursors and late events", () => {
  assert.equal(load({...spell, scope:"other"}).phase,"pick");
  assert.equal(load({...spell, date:"yesterday"}).phase,"pick");
  assert.equal(load({...spell, spellKey:"a"}, ["b"]).spellKey,"");
  assert.equal(transition(spell,{type:"typing", key:"b"}),spell);
  assert.equal(load({...spell, phase:"review"}).phase,"pick");
});

test("legacy snapshot and partial pick", () => {
  const old = {...picked};
  delete old.retryKey;
  assert.equal(load(old).phase,"type");
  const pick = transition(load(), {type:"picking",queue:["b"],round:1});
  assert.deepEqual(load(pick).pickQueue, ["b"]);
  assert.equal(load(pick).pickRound,1);
  assert.equal(load({...spell,doneCount:2}, ["b"], ["c"], 1).doneCount,1);
});
