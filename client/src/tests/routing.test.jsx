import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { MemoryRouter, Routes, Route } from "react-router-dom"
import { ProtectedRoute } from "../App"

function renderAt(path, requireAdmin = false){
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>home</p>} />
        <Route path="/login" element={<p>login page</p>} />
        <Route path="/private" element={<ProtectedRoute requireAdmin={requireAdmin}><p>secret</p></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>
  )
}

describe("ProtectedRoute", () => {
  it("sends signed-out visitors to /login", () => {
    renderAt("/private")
    expect(screen.getByText("login page")).toBeInTheDocument()
  })

  it("lets signed-in users through", () => {
    localStorage.setItem("token", "t")
    renderAt("/private")
    expect(screen.getByText("secret")).toBeInTheDocument()
  })

  it("keeps non-admins out of admin pages", () => {
    localStorage.setItem("token", "t")
    localStorage.setItem("user", JSON.stringify({ role: "user" }))
    renderAt("/private", true)
    expect(screen.getByText("home")).toBeInTheDocument()
  })
})
