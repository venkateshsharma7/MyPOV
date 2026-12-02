import { useState } from "react"
import { toStars } from "../utils/rating"

const GOLD = "#d4af37"
const DIM = "rgba(255,255,255,0.18)"

/**
 * Five-star rating with half stars. `value` and `onChange` use the 1–10 scale the
 * API stores (each half star is one point). Read-only when `onChange` is omitted.
 */
export default function StarRating({ value = 0, onChange, size = 28, label = "Rating" }){
  const [hover, setHover] = useState(0)
  const readOnly = !onChange
  const shown = toStars(hover || value)

  function handleKey(e){
    if(readOnly) return
    const current = Number(value) || 0
    if(e.key === "ArrowRight" || e.key === "ArrowUp"){ e.preventDefault(); onChange(Math.min(10, current + 1)) }
    if(e.key === "ArrowLeft" || e.key === "ArrowDown"){ e.preventDefault(); onChange(Math.max(1, current - 1)) }
    if(e.key === "Backspace" || e.key === "Delete" || e.key === "0"){ e.preventDefault(); onChange(0) }
  }

  return (
    <div
      role={readOnly ? "img" : "slider"}
      aria-label={readOnly ? `${toStars(value)} out of 5 stars` : label}
      aria-valuemin={readOnly ? undefined : 0.5}
      aria-valuemax={readOnly ? undefined : 5}
      aria-valuenow={readOnly ? undefined : toStars(value)}
      aria-valuetext={readOnly ? undefined : `${toStars(value)} stars`}
      tabIndex={readOnly ? undefined : 0}
      onKeyDown={handleKey}
      onMouseLeave={() => setHover(0)}
      style={{ display: "inline-flex", gap: Math.round(size / 8), outline: "none" }}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const fill = Math.max(0, Math.min(1, shown - (star - 1)))
        return (
          <span key={star} style={{ position: "relative", width: size, height: size, lineHeight: 1, fontSize: size }}>
            <span aria-hidden="true" style={{ color: DIM, position: "absolute", inset: 0 }}>★</span>
            <span
              aria-hidden="true"
              style={{ color: GOLD, position: "absolute", inset: 0, width: `${fill * 100}%`, overflow: "hidden", transition: "width 80ms" }}
            >★</span>
            {!readOnly && [1, 2].map((half) => {
              const points = (star - 1) * 2 + half
              return (
                <button
                  key={half}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Rate ${points / 2} stars`}
                  onMouseEnter={() => setHover(points)}
                  onClick={() => onChange(points === Number(value) ? 0 : points)}
                  style={{
                    position: "absolute", top: 0, bottom: 0, width: "50%",
                    left: half === 1 ? 0 : "50%", background: "none", border: 0, padding: 0, cursor: "pointer",
                  }}
                />
              )
            })}
          </span>
        )
      })}
    </div>
  )
}
