export function getCommentIndent(level: number): number {
  // Logarithmic indent: each level adds less than the previous
  // e.g. 24, 20, 16, 13, 11, 9, 8, 7, 6, 5, 4, 4, 3, 3, 3...
  let indent = 0
  for (let i = 0; i < level; i++) {
    indent += Math.max(Math.round(24 * Math.pow(0.82, i)), 3)
  }
  return indent
}
