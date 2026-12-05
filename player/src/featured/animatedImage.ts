import { useEffect, useState } from 'react'

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.slice(from, to))

/** An animated WebP: RIFF/WEBP with an extended (VP8X) header whose animation flag is set. */
export function isAnimatedWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 21) return false
  return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP' && ascii(bytes, 12, 16) === 'VP8X' && (bytes[20] & 0x02) !== 0
}

/** Whether the picture at src is an animated WebP: it moves on its own, so the wall doesn't spin it.
 *  The <img> loads the same URL, so the browser's cache serves this read. */
export function useAnimatedImage(src: string | null): boolean {
  const [animated, setAnimated] = useState<{ src: string; yes: boolean } | null>(null)
  useEffect(() => {
    if (!src) return
    let live = true
    fetch(src)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => { if (live && buf) setAnimated({ src, yes: isAnimatedWebp(new Uint8Array(buf, 0, Math.min(32, buf.byteLength))) }) })
      .catch(() => {}) // the picture's own onError handles a dead link; a failed check just keeps the spin
    return () => { live = false }
  }, [src])
  return animated?.src === src && animated.yes
}
