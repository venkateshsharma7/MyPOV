import mongoose from "mongoose"

/** One film a user wants to watch. Removed automatically when they log it. */
const watchlistSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    // IMDb id (tt...) when known, same convention as Entry.tmdbId
    tmdbId: { type: String, default: null },
    poster: { type: String, default: null },
    type: { type: String, enum: ["movie", "tv"], default: "movie" },
    year: { type: String, default: null },
  },
  { timestamps: true }
)

watchlistSchema.index({ user: 1, createdAt: -1 })
// Same film can't be added twice: by id when we have one, otherwise by title.
watchlistSchema.index(
  { user: 1, tmdbId: 1 },
  { unique: true, partialFilterExpression: { tmdbId: { $type: "string" } } }
)
watchlistSchema.index({ user: 1, title: 1 })

export default mongoose.model("Watchlist", watchlistSchema)
