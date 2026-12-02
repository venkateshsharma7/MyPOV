import express from "express"
import cors from "cors"
import helmet from "helmet"
import compression from "compression"

import entryRoutes from "./routes/entries.js"
import recommendationRoutes from "./routes/recommendations.js"
import authRoutes from "./routes/auth.js"
import userRoutes from "./routes/users.js"
import activityRoutes from "./routes/activity.js"
import trendingRoutes from "./routes/trending.js"
import commentRoutes from "./routes/comments.js"
import tmdbRoutes from "./routes/tmdb.js"
import adminRoutes from "./routes/admin.js"
import aiRoutes from "./routes/ai.js"
import spaceRoutes from "./routes/spaces.js"
import watchlistRoutes from "./routes/watchlist.js"

/**
 * Builds the Express app without connecting to the database or listening,
 * so tests can import it and drive it with Supertest.
 */
export function createApp({ clientUrls = process.env.CLIENT_URL || "" } = {}) {
  const app = express()

  const allowedOrigins = String(clientUrls)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)

  // Render (and most hosts) sit behind one proxy. Without this, every request
  // appears to come from the proxy's IP and all users share one rate-limit bucket.
  app.set("trust proxy", 1)

  app.use(helmet())
  app.use(compression())

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
        const err = new Error("Not allowed by CORS")
        err.status = 403
        return callback(err)
      },
      credentials: true,
    })
  )

  app.use(express.json({ limit: "1mb" }))

  /* HEALTH (used by Render health checks) */
  app.get("/", (req, res) => res.send("MyPOV API running"))
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", service: "mypov-api", timestamp: new Date().toISOString() })
  })

  /* ROUTES */
  app.use("/api/admin", adminRoutes)
  app.use("/api/ai", aiRoutes)
  app.use("/api/spaces", spaceRoutes)
  app.use("/api/auth", authRoutes)
  app.use("/api/entries", entryRoutes)
  app.use("/api/recommendations", recommendationRoutes)
  app.use("/api/users", userRoutes)
  app.use("/api/activity", activityRoutes)
  app.use("/api/trending", trendingRoutes)
  app.use("/api/comments", commentRoutes)
  app.use("/api/tmdb", tmdbRoutes)
  app.use("/api/watchlist", watchlistRoutes)

  /* 404 */
  app.use((req, res) => {
    res.status(404).json({ error: "Route not found" })
  })

  /* ERROR HANDLER */
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500
    if (status >= 500) console.error("Server error:", err)
    // express.json() reports malformed bodies as 400 "entity.parse.failed"
    const message =
      err.type === "entity.parse.failed" ? "Malformed JSON body"
        : status < 500 ? err.message
        : "Internal server error"
    res.status(status).json({ error: message })
  })

  return app
}

export default createApp
