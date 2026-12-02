/**
 * Letterboxd-style ratings spread: ten bars (½★ … 5★). `distribution` is the
 * API's [{ rating: 1..10, count }] array.
 */
export default function RatingHistogram({ distribution = [], height = 56 }){
  const counts = Array.from({ length: 10 }, (_, i) => distribution.find((d) => d.rating === i + 1)?.count || 0)
  const total = counts.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...counts)

  if(!total){
    return <p style={{ fontSize: 12, color: "rgba(245,240,232,0.45)" }}>No ratings yet.</p>
  }

  return (
    <figure style={{ margin: 0 }} aria-label={`Ratings from ${total} ${total === 1 ? "log" : "logs"}`}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height }}>
        <span aria-hidden="true" style={{ color: "#d4af37", fontSize: 11, marginRight: 4 }}>★</span>
        {counts.map((count, i) => (
          <div
            key={i}
            title={`${(i + 1) / 2} stars: ${count}`}
            style={{
              flex: 1,
              minWidth: 6,
              height: `${Math.max(count ? 8 : 2, (count / max) * 100)}%`,
              background: count ? "rgba(212,175,55,0.75)" : "rgba(255,255,255,0.12)",
              borderRadius: "2px 2px 0 0",
            }}
          />
        ))}
        <span aria-hidden="true" style={{ color: "#d4af37", fontSize: 11, marginLeft: 4, whiteSpace: "nowrap" }}>★★★★★</span>
      </div>
      <figcaption style={{ marginTop: 6, fontSize: 11, color: "rgba(245,240,232,0.5)", fontFamily: "'DM Mono', monospace" }}>
        {total} {total === 1 ? "rating" : "ratings"}
      </figcaption>
    </figure>
  )
}
