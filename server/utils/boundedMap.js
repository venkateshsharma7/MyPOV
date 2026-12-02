/**
 * A Map that holds at most `maxSize` entries. When full, it evicts the oldest
 * entry (Maps iterate in insertion order). Re-setting a key moves it to the end,
 * so frequently refreshed keys survive. Drop-in replacement for `new Map()`.
 */
export class BoundedMap extends Map {
  constructor(maxSize = 500) {
    super()
    this.maxSize = maxSize
  }

  set(key, value) {
    if (this.has(key)) this.delete(key)
    super.set(key, value)
    while (this.size > this.maxSize) {
      this.delete(this.keys().next().value)
    }
    return this
  }
}
