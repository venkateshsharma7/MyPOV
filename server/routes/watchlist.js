import express from "express"
import { body, param, query } from "express-validator"
import Watchlist from "../models/Watchlist.js"
import auth from "../middleware/auth.js"
import validate from "../middleware/validate.js"
import { actionLimiter } from "../middleware/rateLimit.js"
import { escapeRegex } from "../utils/text.js"

const router = express.Router()

const MAX_WATCHLIST = 1000

/* GET /api/watchlist — the signed-in user's watchlist, newest first */
router.get("/", auth, async (req, res) => {
  try {
    const items = await Watchlist.find({ user: req.user.id }).sort({ createdAt: -1 }).lean()
    res.json(items)
  } catch {
    res.status(500).json({ error: "Failed to load watchlist" })
  }
})

/* GET /api/watchlist/status?tmdbId=tt..&title=.. — is this film on my watchlist? */
router.get(
  "/status",
  auth,
  [query("tmdbId").optional().isString().isLength({ max: 32 }), query("title").optional().isString().isLength({ max: 200 })],
  validate,
  async (req, res) => {
    try {
      const { tmdbId, title } = req.query
      if (!tmdbId && !title) return res.status(400).json({ error: "tmdbId or title required" })
      const filter = { user: req.user.id }
      if (tmdbId) filter.tmdbId = String(tmdbId)
      else filter.title = { $regex: `^${escapeRegex(title)}$`, $options: "i" }
      const item = await Watchlist.findOne(filter).select("_id").lean()
      res.json({ inWatchlist: Boolean(item), id: item?._id || null })
    } catch {
      res.status(500).json({ error: "Failed to check watchlist" })
    }
  }
)

/* POST /api/watchlist — add a film (idempotent) */
router.post(
  "/",
  auth,
  actionLimiter,
  [
    body("title").isString().trim().isLength({ min: 1, max: 200 }),
    body("tmdbId").optional({ values: "null" }).isString().isLength({ max: 32 }),
    body("poster").optional({ values: "null" }).isString().isLength({ max: 500 }),
    body("type").optional().isIn(["movie", "tv"]),
    body("year").optional({ values: "null" }).isString().isLength({ max: 10 }),
  ],
  validate,
  async (req, res) => {
    try {
      const { title, tmdbId = null, poster = null, type = "movie", year = null } = req.body
      const filter = tmdbId
        ? { user: req.user.id, tmdbId }
        : { user: req.user.id, title: { $regex: `^${escapeRegex(title)}$`, $options: "i" } }

      const existing = await Watchlist.findOne(filter).lean()
      if (existing) return res.status(200).json(existing)

      const count = await Watchlist.countDocuments({ user: req.user.id })
      if (count >= MAX_WATCHLIST) return res.status(400).json({ error: `Watchlist is limited to ${MAX_WATCHLIST} films` })

      const item = await Watchlist.create({ user: req.user.id, title, tmdbId, poster, type, year })
      res.status(201).json(item)
    } catch (err) {
      if (err?.code === 11000) {
        const item = await Watchlist.findOne({ user: req.user.id, tmdbId: req.body.tmdbId }).lean()
        return res.status(200).json(item)
      }
      console.error("Add to watchlist failed:", err)
      res.status(500).json({ error: "Failed to add to watchlist" })
    }
  }
)

/* DELETE /api/watchlist/:id */
router.delete("/:id", auth, [param("id").isMongoId()], validate, async (req, res) => {
  try {
    const deleted = await Watchlist.findOneAndDelete({ _id: req.params.id, user: req.user.id })
    if (!deleted) return res.status(404).json({ error: "Not on your watchlist" })
    res.json({ message: "Removed from watchlist", id: deleted._id })
  } catch {
    res.status(500).json({ error: "Failed to remove from watchlist" })
  }
})

export default router
