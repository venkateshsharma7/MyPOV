import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import RatingHistogram from "../components/RatingHistogram"

describe("RatingHistogram", () => {
  it("shows an empty state with no ratings", () => {
    render(<RatingHistogram distribution={[]} />)
    expect(screen.getByText("No ratings yet.")).toBeInTheDocument()
  })

  it("draws ten bars and the total", () => {
    const { container } = render(
      <RatingHistogram distribution={[{ rating: 8, count: 3 }, { rating: 10, count: 1 }]} />
    )
    expect(screen.getByText("4 ratings")).toBeInTheDocument()
    expect(container.querySelectorAll("[title$=': 0']").length).toBe(8)
    expect(screen.getByTitle("4 stars: 3")).toBeInTheDocument()
  })
})
