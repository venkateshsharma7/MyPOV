import { test } from "node:test"
import assert from "node:assert/strict"
import { escapeRegex, containsRegex } from "../utils/text.js"
import { BoundedMap } from "../utils/boundedMap.js"
import { buildRatingDistribution } from "../routes/entries.js"

test("escapeRegex neutralises regex metacharacters", () => {
  const evil = "(a+)+$.*[x]"
  const re = new RegExp(escapeRegex(evil))
  assert.ok(re.test(`film ${evil} title`))
  assert.ok(!re.test("aaaa"))
  assert.equal(escapeRegex(undefined), "")
})

test("containsRegex is case-insensitive and length-capped", () => {
  const filter = containsRegex("x".repeat(500))
  assert.equal(filter.$options, "i")
  assert.equal(filter.$regex.length, 100)
})

test("BoundedMap evicts the oldest entry and refreshes re-set keys", () => {
  const cache = new BoundedMap(2)
  cache.set("a", 1).set("b", 2)
  cache.set("a", 10) // refresh: "b" is now oldest
  cache.set("c", 3)
  assert.deepEqual([...cache.keys()], ["a", "c"])
  assert.equal(cache.get("a"), 10)
  assert.equal(cache.size, 2)
})

test("buildRatingDistribution buckets ratings 1..10 and ignores missing ones", () => {
  const dist = buildRatingDistribution([{ rating: 10 }, { rating: 9.6 }, { rating: 1 }, { rating: 0 }, {}])
  assert.equal(dist.length, 10)
  assert.equal(dist[9].count, 2)
  assert.equal(dist[0].count, 1)
  assert.equal(dist.reduce((s, b) => s + b.count, 0), 3)
})
