/** Ratings are stored 1–10; the UI shows them as 0.5–5 stars (one point = half a star). */
export function toStars(rating){
  const value = Number(rating)
  if(!value) return 0
  return Math.min(5, Math.max(0.5, Math.round(value) / 2))
}

/** "★★★½" style text for a 1–10 rating. */
export function starString(rating){
  const stars = toStars(rating)
  if(!stars) return ""
  const full = Math.floor(stars)
  return "★".repeat(full) + (stars - full ? "½" : "")
}

/** Groups diary entries by "Month YYYY" of their watch date, newest month first. */
export function groupByMonth(entries){
  const groups = new Map()
  const sorted = [...entries].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
  for(const entry of sorted){
    const date = new Date(`${String(entry.date || "").slice(0, 10)}T00:00:00`)
    const key = Number.isNaN(date.getTime())
      ? "Undated"
      : date.toLocaleDateString("en-US", { month: "long", year: "numeric" })
    if(!groups.has(key)) groups.set(key, [])
    groups.get(key).push(entry)
  }
  return [...groups.entries()].map(([month, items]) => ({ month, items }))
}
