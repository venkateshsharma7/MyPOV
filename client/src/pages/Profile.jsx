import { Link, useParams } from "react-router-dom"
import { useCallback, useEffect, useMemo, useState } from "react"
import PublicPostCard from "../components/PublicPostCard"
import RatingHistogram from "../components/RatingHistogram"
import { apiFetch } from "../api/client"
import { CinematicPlaceholder } from "../utils/placeholderImage"
import { starString } from "../utils/rating"
import "../styles/library.css"

function readLoggedUser(){
  try{
    return JSON.parse(localStorage.getItem("user") || "null")
  }catch{
    return null
  }
}

function filmLink(film){
  return film.tmdbId
    ? `/movie/${film.tmdbId}`
    : `/movie/${encodeURIComponent(film.title)}?title=${encodeURIComponent(film.title)}`
}

function Stat({ label, value }){
  return (
    <div style={{ textAlign: "center", minWidth: 72 }}>
      <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 30, fontWeight: 600, lineHeight: 1 }}>{value}</div>
      <div className="lib-label" style={{ marginTop: 6 }}>{label}</div>
    </div>
  )
}

/* Owner-only picker: choose up to four favourites from films you've logged. */
function FavoritesEditor({ current, onClose, onSaved }){
  const [entries, setEntries] = useState([])
  const [picked, setPicked] = useState(current)
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiFetch("/entries").then(setEntries).catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    const onKey = (e) => { if(e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const films = useMemo(() => {
    const seen = new Set()
    return entries
      .filter((e) => {
        const key = e.tmdbId || e.title.toLowerCase()
        if(seen.has(key)) return false
        seen.add(key)
        return e.title.toLowerCase().includes(query.trim().toLowerCase())
      })
      .slice(0, 60)
  }, [entries, query])

  const isPicked = (film) => picked.some((p) => (film.tmdbId && p.tmdbId === film.tmdbId) || p.title === film.title)

  function toggle(film){
    if(isPicked(film)){
      setPicked(picked.filter((p) => !((film.tmdbId && p.tmdbId === film.tmdbId) || p.title === film.title)))
    }else if(picked.length < 4){
      setPicked([...picked, { title: film.title, tmdbId: film.tmdbId || null, poster: film.poster || null }])
    }
  }

  async function save(){
    setSaving(true)
    setError("")
    try{
      const res = await apiFetch("/users/me/favorites", { method: "PUT", body: JSON.stringify({ favorites: picked }) })
      onSaved(res.favorites)
    }catch(err){
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your four favourite films"
      onClick={(e) => { if(e.target === e.currentTarget) onClose() }}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.75)", display: "grid", placeItems: "center", padding: 16 }}
    >
      <div className="lib-card" style={{ background: "#0c0a06", width: "min(720px, 100%)", maxHeight: "85vh", overflow: "auto", padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 400, margin: 0 }}>Favourite films</h2>
          <span className="lib-label">{picked.length}/4 picked</span>
        </div>
        <input
          placeholder="Filter your logged films…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Filter your logged films"
          autoFocus
          style={{ width: "100%", marginTop: 16, padding: "10px 14px", borderRadius: 10, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(212,175,55,0.25)", color: "#f5f0e8" }}
        />
        {entries.length === 0 && !error && <p className="lib-sub">Log a few films first, then pin your favourites here.</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 12, marginTop: 16 }}>
          {films.map((film) => {
            const on = isPicked(film)
            return (
              <button
                key={film._id}
                type="button"
                onClick={() => toggle(film)}
                aria-pressed={on}
                disabled={!on && picked.length >= 4}
                title={film.title}
                style={{ padding: 0, border: on ? "2px solid #d4af37" : "2px solid transparent", borderRadius: 8, overflow: "hidden", background: "none", cursor: "pointer", opacity: !on && picked.length >= 4 ? 0.4 : 1, aspectRatio: "2 / 3" }}
              >
                <img
                  src={film.poster || CinematicPlaceholder({ title: film.title, width: 192, height: 288 })}
                  alt={film.title}
                  loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </button>
            )
          })}
        </div>
        {error && <p role="alert" style={{ color: "#f87171", marginTop: 12 }}>{error}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
          <button type="button" className="lib-chip" onClick={onClose}>Cancel</button>
          <button type="button" className="lib-chip" aria-pressed="true" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save favourites"}
          </button>
        </div>
      </div>
    </div>
  )
}

function Profile(){
  const { username } = useParams()
  const [profile, setProfile] = useState(null)
  const [following, setFollowing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [followLoading, setFollowLoading] = useState(false)
  const [editingFavorites, setEditingFavorites] = useState(false)

  const loggedUser = readLoggedUser()
  const isOwner = loggedUser?.username === username

  const loadProfile = useCallback(async () => {
    try{
      setLoading(true)
      setError("")
      const data = await apiFetch(`/users/${encodeURIComponent(username)}`)
      setProfile(data)
      setFollowing(Boolean(data.isFollowing))
    }catch(err){
      setError(err.message || "Failed to load profile")
    }finally{
      setLoading(false)
    }
  }, [username])

  useEffect(() => { loadProfile() }, [loadProfile])

  async function toggleFollow(){
    try{
      setFollowLoading(true)
      const data = await apiFetch(`/users/${encodeURIComponent(username)}/follow`, { method: "POST" })
      setFollowing(data.following)
      setProfile((prev) => ({ ...prev, user: { ...prev.user, followers: data.followersCount } }))
    }catch(err){
      setError(err.message)
    }finally{
      setFollowLoading(false)
    }
  }

  if(loading) return <main className="lib-page"><div className="lib-wrap lib-sub">Loading profile…</div></main>
  if(error && !profile) return <main className="lib-page"><div className="lib-wrap" role="alert" style={{ color: "#f87171" }}>{error}</div></main>
  if(!profile) return null

  const { user, stats, reviews } = profile
  const favorites = user.favorites || []

  return (
    <main className="lib-page">
      <div className="lib-wrap">
        {/* HEADER */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              aria-hidden="true"
              style={{ width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center", background: "linear-gradient(135deg,#d4af37,#6b5410)", color: "#07060a", fontFamily: "'Cinzel', serif", fontSize: 30, fontWeight: 600 }}
            >
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="lib-title" style={{ borderBottom: 0, paddingBottom: 0 }}>{user.username}</h1>
              <p className="lib-sub" style={{ marginTop: 4 }}>Member since {new Date(user.createdAt).getFullYear()}</p>
            </div>
            {!isOwner && loggedUser && (
              <button type="button" className="lib-chip" aria-pressed={following} onClick={toggleFollow} disabled={followLoading}>
                {followLoading ? "…" : following ? "Following ✓" : "+ Follow"}
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
            <Stat label="Films" value={stats.films ?? stats.totalReviews} />
            <Stat label="This year" value={stats.thisYear ?? 0} />
            <Stat label="Followers" value={user.followers} />
            <Stat label="Following" value={user.following} />
          </div>
        </header>

        {error && <p role="alert" style={{ color: "#f87171", marginTop: 16 }}>{error}</p>}

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(240px, 1fr)", gap: 32, marginTop: 40 }} className="profile-grid">
          {/* FAVOURITES */}
          <section aria-labelledby="fav-heading">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "1px solid rgba(212,175,55,0.15)", paddingBottom: 8 }}>
              <h2 id="fav-heading" className="lib-label" style={{ margin: 0 }}>Favourite films</h2>
              {isOwner && (
                <button type="button" className="lib-chip" onClick={() => setEditingFavorites(true)}>
                  {favorites.length ? "Edit" : "Choose"}
                </button>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginTop: 14 }}>
              {[0, 1, 2, 3].map((i) => {
                const film = favorites[i]
                if(!film){
                  return (
                    <div key={i} className="lib-poster" style={{ borderStyle: "dashed", display: "grid", placeItems: "center", color: "rgba(212,175,55,0.35)", fontSize: 22 }}>
                      {isOwner ? "+" : ""}
                    </div>
                  )
                }
                return (
                  <Link key={i} to={filmLink(film)} className="lib-poster" title={film.title}>
                    <img src={film.poster || CinematicPlaceholder({ title: film.title, width: 240, height: 360 })} alt={film.title} loading="lazy" />
                  </Link>
                )
              })}
            </div>
          </section>

          {/* RATINGS + GENRES */}
          <aside aria-label="Ratings and genres">
            <h2 className="lib-label" style={{ margin: 0, borderBottom: "1px solid rgba(212,175,55,0.15)", paddingBottom: 8 }}>
              Ratings {stats.avgRating ? <span style={{ color: "#f5f0e8", letterSpacing: 0 }}>· avg {starString(stats.avgRating)}</span> : null}
            </h2>
            <div style={{ marginTop: 14 }}>
              <RatingHistogram distribution={stats.distribution} />
            </div>
            {stats.topGenres?.length > 0 && (
              <>
                <h2 className="lib-label" style={{ margin: "24px 0 10px" }}>Top genres</h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {stats.topGenres.map((g) => (
                    <span key={g.genre} className="lib-chip" style={{ cursor: "default" }}>{g.genre} · {g.count}</span>
                  ))}
                </div>
              </>
            )}
            {isOwner && (
              <div style={{ display: "flex", gap: 8, marginTop: 24, flexWrap: "wrap" }}>
                <Link className="lib-chip" to="/diary">Diary →</Link>
                <Link className="lib-chip" to="/watchlist">Watchlist →</Link>
                <Link className="lib-chip" to={`/taste-dna/${encodeURIComponent(user.username)}`}>Taste DNA →</Link>
              </div>
            )}
          </aside>
        </div>

        {/* RECENT PUBLIC REVIEWS */}
        <section aria-labelledby="recent-heading" style={{ marginTop: 48 }}>
          <h2 id="recent-heading" className="lib-label" style={{ borderBottom: "1px solid rgba(212,175,55,0.15)", paddingBottom: 8 }}>
            Recent public reviews
          </h2>
          {reviews.length === 0 ? (
            <p className="lib-sub">No public reviews yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6" style={{ marginTop: 18 }}>
              {reviews.map((r) => <PublicPostCard key={r._id} entry={r} />)}
            </div>
          )}
        </section>
      </div>

      {editingFavorites && (
        <FavoritesEditor
          current={favorites}
          onClose={() => setEditingFavorites(false)}
          onSaved={(saved) => {
            setProfile((prev) => ({ ...prev, user: { ...prev.user, favorites: saved } }))
            setEditingFavorites(false)
          }}
        />
      )}

      <style>{`@media (max-width: 760px){ .profile-grid{ grid-template-columns: 1fr !important; } }`}</style>
    </main>
  )
}

export default Profile
