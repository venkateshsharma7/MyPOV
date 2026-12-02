import { apiFetch } from "./client"

export const getWatchlist = () => apiFetch("/watchlist")

export function getWatchlistStatus({ tmdbId, title }){
  const params = new URLSearchParams()
  if(tmdbId) params.set("tmdbId", tmdbId)
  else if(title) params.set("title", title)
  return apiFetch(`/watchlist/status?${params}`)
}

export const addToWatchlist = (film) =>
  apiFetch("/watchlist", { method: "POST", body: JSON.stringify(film) })

export const removeFromWatchlist = (id) =>
  apiFetch(`/watchlist/${id}`, { method: "DELETE" })
