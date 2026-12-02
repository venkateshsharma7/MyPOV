import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import StarRating from "../components/StarRating"

describe("StarRating", () => {
  it("reports half-star clicks on the 1–10 scale", () => {
    const onChange = vi.fn()
    render(<StarRating value={0} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Rate 3.5 stars" }))
    expect(onChange).toHaveBeenCalledWith(7)
  })

  it("clicking the current rating clears it", () => {
    const onChange = vi.fn()
    render(<StarRating value={8} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Rate 4 stars" }))
    expect(onChange).toHaveBeenCalledWith(0)
  })

  it("supports arrow keys as a slider", () => {
    const onChange = vi.fn()
    render(<StarRating value={5} onChange={onChange} label="Your rating" />)
    const slider = screen.getByRole("slider", { name: "Your rating" })
    expect(slider).toHaveAttribute("aria-valuenow", "2.5")
    fireEvent.keyDown(slider, { key: "ArrowRight" })
    expect(onChange).toHaveBeenLastCalledWith(6)
    fireEvent.keyDown(slider, { key: "ArrowLeft" })
    expect(onChange).toHaveBeenLastCalledWith(4)
  })

  it("is read-only without onChange", () => {
    render(<StarRating value={9} />)
    expect(screen.getByRole("img", { name: "4.5 out of 5 stars" })).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
