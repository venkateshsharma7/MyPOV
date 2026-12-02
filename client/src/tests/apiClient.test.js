import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { apiFetch } from "../api/client"

function mockFetch(status, body){
  return vi.fn().mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) })
}

describe("apiFetch", () => {
  const originalLocation = window.location

  beforeEach(() => {
    delete window.location
    window.location = { pathname: "/diary", search: "", assign: vi.fn() }
  })

  afterEach(() => {
    window.location = originalLocation
    vi.unstubAllGlobals()
  })

  it("sends the bearer token and returns JSON", async () => {
    localStorage.setItem("token", "abc")
    const fetchMock = mockFetch(200, { ok: 1 })
    vi.stubGlobal("fetch", fetchMock)
    await expect(apiFetch("/entries")).resolves.toEqual({ ok: 1 })
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer abc")
  })

  it("throws the server's error message with its status", async () => {
    vi.stubGlobal("fetch", mockFetch(400, { error: "Bad rating" }))
    await expect(apiFetch("/entries")).rejects.toMatchObject({ message: "Bad rating", status: 400 })
  })

  it("signs out and redirects to login when the token is rejected", async () => {
    localStorage.setItem("token", "expired")
    localStorage.setItem("user", "{}")
    vi.stubGlobal("fetch", mockFetch(401, { error: "Invalid or expired token" }))
    await expect(apiFetch("/watchlist")).rejects.toThrow("Invalid or expired token")
    expect(localStorage.getItem("token")).toBeNull()
    expect(window.location.assign).toHaveBeenCalledWith("/login?expired=1&next=%2Fdiary")
  })

  it("does not redirect for a failed login attempt", async () => {
    localStorage.setItem("token", "old")
    vi.stubGlobal("fetch", mockFetch(401, { error: "Invalid credentials" }))
    await expect(apiFetch("/auth/login", { method: "POST" })).rejects.toThrow()
    expect(window.location.assign).not.toHaveBeenCalled()
  })
})
