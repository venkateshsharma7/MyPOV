import Watchlist from "../models/Watchlist.js"
import { escapeRegex } from "../utils/text.js"

/** Removes a film from the user's watchlist once they log it. Never throws. */
export async function removeLoggedFilm(userId, { tmdbId, title }) {
  try {
    const or = []
    if (tmdbId) or.push({ tmdbId: String(tmdbId) })
    if (title) or.push({ title: { $regex: `^${escapeRegex(title)}$`, $options: "i" } })
    if (!or.length) return 0
    const { deletedCount } = await Watchlist.deleteMany({ user: userId, $or: or })
    return deletedCount
  } catch (err) {
    console.warn("Watchlist cleanup failed:", err.message)
    return 0
  }
}
