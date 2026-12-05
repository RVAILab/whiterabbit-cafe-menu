import { describe, expect, it } from 'vitest'
import { isAnimatedWebp } from './animatedImage'

/** A RIFF/WEBP header with a VP8X chunk carrying the given flags byte. */
function webpHeader(chunk: string, flags = 0): Uint8Array {
  const bytes = new Uint8Array(30)
  bytes.set(new TextEncoder().encode('RIFF'), 0)
  bytes.set(new TextEncoder().encode('WEBP'), 8)
  bytes.set(new TextEncoder().encode(chunk), 12)
  bytes[20] = flags
  return bytes
}

describe('isAnimatedWebp', () => {
  it('is true for an extended WebP with the animation flag', () => {
    expect(isAnimatedWebp(webpHeader('VP8X', 0x02 | 0x10))).toBe(true)
  })

  it('is false for an extended WebP without it (a still with transparency)', () => {
    expect(isAnimatedWebp(webpHeader('VP8X', 0x10))).toBe(false)
  })

  it('is false for a simple WebP, a PNG, or too few bytes', () => {
    expect(isAnimatedWebp(webpHeader('VP8 '))).toBe(false)
    expect(isAnimatedWebp(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false)
    expect(isAnimatedWebp(new Uint8Array(4))).toBe(false)
  })
})
