import { test } from "node:test"
import assert from "node:assert/strict"
import { buildTasteProfile } from "../services/recommendationEngine.js"

test("highly rated and POV entries weigh more in the taste profile", () => {
  const { genreScore } = buildTasteProfile([
    { rating: 10, pov: true, genres: ["Drama"], review: "" },
    { rating: 4, genres: ["Horror"], review: "" },
  ])
  // 10 + 3 (>=8) + 2 (>=9) + 3 (pov) = 18 vs 4
  assert.equal(genreScore.Drama, 18)
  assert.equal(genreScore.Horror, 4)
})

test("review keywords are stemmed and stopwords/short words dropped", () => {
  const { keywordScore } = buildTasteProfile([
    { rating: 8, genres: [], review: "The cinematography was stunning and the cinematography stayed with me" },
  ])
  const keys = Object.keys(keywordScore)
  assert.ok(keys.some((k) => k.startsWith("cinematographi")), `got ${keys}`)
  assert.ok(!keys.includes("the"))
  assert.ok(!keys.includes("was"))
})

test("handles malformed entries without throwing", () => {
  const profile = buildTasteProfile([{}, { genres: [null, { name: "Sci-Fi" }], review: 42 }])
  assert.equal(profile.genreScore["Sci-Fi"], 0)
})
