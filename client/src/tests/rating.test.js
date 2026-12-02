import { describe, it, expect } from "vitest"
import { toStars, starString, groupByMonth } from "../utils/rating"

describe("rating helpers", () => {
  it("maps the 1–10 scale to half stars", () => {
    expect(toStars(1)).toBe(0.5)
    expect(toStars(7)).toBe(3.5)
    expect(toStars(10)).toBe(5)
    expect(toStars(0)).toBe(0)
    expect(toStars("8")).toBe(4)
  })

  it("renders star strings with a half glyph", () => {
    expect(starString(7)).toBe("★★★½")
    expect(starString(10)).toBe("★★★★★")
    expect(starString(null)).toBe("")
  })

  it("groups diary entries by watch month, newest first", () => {
    const groups = groupByMonth([
      { _id: "a", date: "2026-01-15" },
      { _id: "b", date: "2026-03-02" },
      { _id: "c", date: "2026-03-28" },
      { _id: "d", date: "" },
    ])
    expect(groups.map((g) => g.month)).toEqual(["March 2026", "January 2026", "Undated"])
    expect(groups[0].items.map((e) => e._id)).toEqual(["c", "b"])
  })
})
