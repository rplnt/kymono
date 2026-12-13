import { foldText } from './highlight'

/**
 * The text an item is filtered by, as it is compared (see foldText): made when the item is
 * first looked at and kept for as long as the item is, so that a list is not folded again
 * at every key typed.
 */
export function foldedText<T extends object>(text: (item: T) => string): (item: T) => string {
  const kept = new WeakMap<T, string>()
  return (item) => {
    let folded = kept.get(item)
    if (folded === undefined) {
      folded = foldText(text(item))
      kept.set(item, folded)
    }
    return folded
  }
}

/** Whether a folded text has every one of the folded words, each anywhere in it. */
export const hasEveryWord = (folded: string, words: readonly string[]) =>
  words.every((word) => folded.includes(word))
