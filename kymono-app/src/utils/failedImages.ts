// Addresses nothing loaded from, for as long as the app is open: the same missing picture
// is in a thread many times, and in the next list again
const failed = new Set<string>()

export const imageFailed = (src: string): boolean => failed.has(src)

export function rememberFailedImage(src: string): void {
  failed.add(src)
}

/** Forget which pictures did not load (used by tests). */
export function forgetFailedImages(): void {
  failed.clear()
}
