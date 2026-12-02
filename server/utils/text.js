/** Escapes user input so it can be used safely inside a MongoDB $regex. */
export function escapeRegex(value) {
  return String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** Case-insensitive "contains" filter built from untrusted search text. */
export function containsRegex(value, maxLength = 100) {
  return { $regex: escapeRegex(String(value ?? "").slice(0, maxLength)), $options: "i" }
}
