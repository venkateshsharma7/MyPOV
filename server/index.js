// Must be the first import: ES modules are hoisted, and routes read
// process.env at import time.
import "dotenv/config"
import mongoose from "mongoose"
import { createApp } from "./app.js"

const REQUIRED_ENV = ["MONGO_URI", "JWT_SECRET", "OMDB_KEY", "TMDB_KEY", "CLIENT_URL"]

const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key])
if (missingEnv.length) {
  console.error(`Missing required environment variables: ${missingEnv.join(", ")}`)
  process.exit(1)
}

if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters in production")
  process.exit(1)
}

const app = createApp()
const PORT = process.env.PORT || 5000

mongoose
  .connect(process.env.MONGO_URI, { autoIndex: true })
  .then(() => {
    console.log("MongoDB connected")
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`))
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err)
    process.exit(1)
  })
