import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { getWatchlist, removeFromWatchlist } from "../api/watchlist"
import { CinematicPlaceholder } from "../utils/placeholderImage"
import "../styles/library.css"

function logLink(item){
  const params = new URLSearchParams({ title: item.title })
  if(item.tmdbId) params.set("tmdbId", item.tmdbId)
  if(item.poster) params.set("poster", item.poster)
  if(item.type) params.set("type", item.type)
  return `/log?${params}`
}

/** Films you want to see. Logging one removes it automatically (server side). */
export default function Watchlist(){
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [sort, setSort] = useState("added")

  useEffect(() => {
    getWatchlist()
      .then(setItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function remove(id){
    const previous = items
    setItems((list) => list.filter((i) => i._id !== id)) // optimistic
    try{
      await removeFromWatchlist(id)
    }catch(err){
      setItems(previous)
      setError(err.message)
    }
  }

  function shuffle(){
    if(!items.length) return
    const pick = items[Math.floor(Math.random() * items.length)]
    document.getElementById(`wl-${pick._id}`)?.focus()
    document.getElementById(`wl-${pick._id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  const sorted = [...items].sort((a, b) =>
    sort === "title" ? a.title.localeCompare(b.title) : String(b.createdAt).localeCompare(String(a.createdAt))
  )

  return (
    <main className="lib-page">
      <div className="lib-wrap">
        <h1 className="lib-title">Watchlist</h1>
        <p className="lib-sub">{loading ? "Loading…" : `${items.length} ${items.length === 1 ? "film" : "films"} to watch`}</p>

        {items.length > 0 && (
          <div className="lib-filter">
            <button type="button" className="lib-chip" aria-pressed={sort === "added"} onClick={() => setSort("added")}>Recently added</button>
            <button type="button" className="lib-chip" aria-pressed={sort === "title"} onClick={() => setSort("title")}>A–Z</button>
            <button type="button" className="lib-chip" onClick={shuffle}>🎲 Pick one for me</button>
          </div>
        )}

        {error && <p role="alert" style={{ color: "#f87171", marginTop: 24 }}>{error}</p>}

        {!loading && !error && items.length === 0 && (
          <div className="lib-empty">
            <p>Nothing here yet.</p>
            <p>Open any film page and press <strong>+ Watchlist</strong>, or browse <Link to="/trending">what's trending →</Link></p>
          </div>
        )}

        <div className="lib-grid">
          {sorted.map((item) => (
            <div key={item._id} id={`wl-${item._id}`} tabIndex={-1} className="lib-poster" style={{ outlineColor: "#d4af37" }}>
              <Link to={item.tmdbId ? `/movie/${item.tmdbId}` : `/movie/${encodeURIComponent(item.title)}?title=${encodeURIComponent(item.title)}`}>
                <img
                  src={item.poster || CinematicPlaceholder({ title: item.title, width: 280, height: 420 })}
                  alt={item.title}
                  loading="lazy"
                  onError={(e) => { e.currentTarget.src = CinematicPlaceholder({ title: item.title, width: 280, height: 420 }) }}
                />
              </Link>
              <div className="lib-poster-actions">
                <Link className="lib-btn" to={logLink(item)}>Log</Link>
                <button type="button" className="lib-btn" onClick={() => remove(item._id)} aria-label={`Remove ${item.title} from watchlist`}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
