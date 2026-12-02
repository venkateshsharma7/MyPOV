import { useEffect, useState } from "react"
import { addToWatchlist, getWatchlistStatus, removeFromWatchlist } from "../api/watchlist"

/** Toggle a film on/off the signed-in user's watchlist. Hidden when signed out. */
export default function WatchlistButton({ film, className = "" }){
  const signedIn = Boolean(localStorage.getItem("token"))
  const [itemId, setItemId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if(!signedIn || (!film?.tmdbId && !film?.title)) return
    let cancelled = false
    getWatchlistStatus(film)
      .then((res) => { if(!cancelled) setItemId(res.id || null) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [signedIn, film?.tmdbId, film?.title]) // eslint-disable-line react-hooks/exhaustive-deps

  if(!signedIn || !film?.title) return null

  async function toggle(){
    setBusy(true)
    setError("")
    try{
      if(itemId){
        await removeFromWatchlist(itemId)
        setItemId(null)
      }else{
        const item = await addToWatchlist({
          title: film.title,
          tmdbId: film.tmdbId || null,
          poster: film.poster || null,
          type: film.type === "tv" ? "tv" : "movie",
          year: film.year ? String(film.year) : null,
        })
        setItemId(item._id)
      }
    }catch(err){
      setError(err.message)
    }finally{
      setBusy(false)
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={Boolean(itemId)}
        className={className}
        style={{
          padding: "8px 14px",
          borderRadius: 999,
          border: "1px solid rgba(212,175,55,0.5)",
          background: itemId ? "rgba(212,175,55,0.18)" : "transparent",
          color: "#f5f0e8",
          fontSize: 13,
          cursor: busy ? "wait" : "pointer",
        }}
      >
        {itemId ? "✓ On your watchlist" : "+ Watchlist"}
      </button>
      {error && <span role="alert" style={{ color: "#f87171", fontSize: 12 }}>{error}</span>}
    </span>
  )
}
