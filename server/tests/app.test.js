import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import mongoose from "mongoose"
import request from "supertest"

process.env.JWT_SECRET ||= "test-secret-that-is-at-least-32-characters-long"

// No database in these tests: fail fast instead of buffering queries for 10s.
mongoose.set("bufferCommands", false)

const { createApp } = await import("../app.js")
const { updateSettings } = await import("../services/siteSettings.js")
const app = createApp({ clientUrls: "http://localhost:5173" })

before(() => updateSettings({ allowRegistrations: true }))
after(() => updateSettings({ allowRegistrations: true }))

test("GET /api/health reports ok", async () => {
  const res = await request(app).get("/api/health").expect(200)
  assert.equal(res.body.status, "ok")
  assert.ok(res.body.timestamp)
})

test("unknown routes return JSON 404", async () => {
  const res = await request(app).get("/api/does-not-exist").expect(404)
  assert.equal(res.body.error, "Route not found")
})

test("malformed JSON gets a 400, not a stack trace", async () => {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Content-Type", "application/json")
    .send("{ bad json")
    .expect(400)
  assert.equal(res.body.error, "Malformed JSON body")
})

test("CORS allows the configured client and rejects other origins", async () => {
  const ok = await request(app).get("/api/health").set("Origin", "http://localhost:5173").expect(200)
  assert.equal(ok.headers["access-control-allow-origin"], "http://localhost:5173")
  await request(app).get("/api/health").set("Origin", "https://evil.example").expect(403)
})

test("security headers are set", async () => {
  const res = await request(app).get("/api/health")
  assert.equal(res.headers["x-content-type-options"], "nosniff")
})

for (const [method, path] of [
  ["get", "/api/watchlist"],
  ["post", "/api/watchlist"],
  ["get", "/api/entries"],
  ["post", "/api/entries"],
  ["put", "/api/users/me/favorites"],
  ["get", "/api/admin/settings"],
]) {
  test(`${method.toUpperCase()} ${path} requires a token`, async () => {
    const res = await request(app)[method](path).expect(401)
    assert.ok(res.body.error)
  })
}

test("register validates input before touching the database", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ username: "x", email: "not-an-email", password: "1" })
    .expect(400)
  assert.ok(res.body.error || res.body.errors)
})

test("register is refused while registrations are closed", async () => {
  updateSettings({ allowRegistrations: false })
  const res = await request(app)
    .post("/api/auth/register")
    .send({ username: "newuser", email: "new@example.com", password: "secret123" })
    .expect(403)
  assert.match(res.body.error, /closed/)
  updateSettings({ allowRegistrations: true })
})
