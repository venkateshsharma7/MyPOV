import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { apiFetch } from "../api/client"
import StarRating from "../components/StarRating"
import { groupByMonth } from "../utils/rating"
import { CinematicPlaceholder } from "../utils/placeholderImage"
import "../styles/library.css"

const FILTERS = [
  { id: "all", label: "All" },
  { id: "liked", label: "♥ Liked" },
  { id: "rewatch", label: "↻ Rewatches" },
  { id: "reviewed", label: "Reviewed" },
]

/** Letterboxd-style diary: every film you logged, grouped by the month you watched it. */
export default function Diary(){
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [filter, setFilter] = useState("all")
  const [year, setYear] = useState("all")

  useEffect(() => {
    apiFetch("/entries")
      .then(setEntries)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const years = useMemo(
    () => [...new Set(entries.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse(),
    [entries]
  )

  const months = useMemo(() => {
    const visible = entries.filter((e) => {
      if(year !== "all" && !String(e.date || "").startsWith(year)) return false
      if(filter === "liked") return e.liked
      if(filter === "rewatch") return e.rewatch
      if(filter === "reviewed") return Boolean(e.review)
      return true
    })
    return groupByMonth(visible)
  }, [entries, filter, year])

  const total = months.reduce((n, m) => n + m.items.length, 0)

  return (
    <main className="lib-page">
      <div className="lib-wrap">
        <h1 className="lib-title">Diary</h1>
        <p className="lib-sub">{loading ? "Loading…" : `${total} ${total === 1 ? "film" : "films"} logged`}</p>

        <div className="lib-filter" role="group" aria-label="Filter diary">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className="lib-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
          {years.length > 1 && (
            <select
              aria-label="Year"
              className="lib-chip"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              style={{ background: "#07060a" }}
            >
              <option value="all">All years</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          )}
        </div>

        {error && <p role="alert" style={{ color: "#f87171", marginTop: 24 }}>{error}</p>}

        {!loading && !error && total === 0 && (
          <div className="lib-empty">
            <p>{entries.length ? "Nothing matches this filter." : "Your diary is empty."}</p>
            {!entries.length && <p><Link to="/log">Log the last film you watched →</Link></p>}
          </div>
        )}

        {months.map(({ month, items }) => (
          <section key={month} aria-label={month}>
            <h2 className="lib-month">{month}</h2>
            <div className="lib-card">
              {items.map((entry) => {
                const day = String(entry.date || "").slice(8, 10)
                return (
                  <article key={entry._id} className="lib-row">
                    <span className="lib-day">{day ? Number(day) : "–"}</span>
                    <img
                      className="lib-thumb"
                      src={entry.poster || CinematicPlaceholder({ title: entry.title, width: 92, height: 138 })}
                      alt=""
                      loading="lazy"
                      onError={(e) => { e.currentTarget.src = CinematicPlaceholder({ title: entry.title, width: 92, height: 138 }) }}
                    />
                    <div>
                      <Link className="lib-film" to={`/post/${entry._id}`}>{entry.title}</Link>
                      <div className="lib-meta">
                        {entry.type === "tv" && <span>TV</span>}
                        {entry.liked && <span style={{ color: "#f472b6" }} title="Liked">♥</span>}
                        {entry.rewatch && <span title="Rewatch">↻ rewatch</span>}
                        {entry.review && <span title="Has a review">✎ review</span>}
                        {!entry.isPublic && <span title="Only you can see this">private</span>}
                      </div>
                    </div>
                    <StarRating value={entry.rating} size={16} />
                  </article>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}
