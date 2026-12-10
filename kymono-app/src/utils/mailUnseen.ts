const MAIL_UNSEEN_KEY = 'kymono.mailUnseen'

/**
 * Ids of mail that the server counts as read but that was not opened here.
 *
 * The server can only mark all mail read at once (see markMailRead), which happens when
 * one conversation is opened. What was new in the other conversations is kept here, so
 * that they go on showing as new on this device until they are opened too.
 */
export function loadUnseenMail(): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(MAIL_UNSEEN_KEY) || '[]')
    if (Array.isArray(raw)) return new Set(raw.filter((id) => typeof id === 'string'))
  } catch {
    // Malformed: nothing is remembered
  }
  return new Set()
}

export function saveUnseenMail(ids: Iterable<string>): void {
  const list = [...ids]
  try {
    if (list.length === 0) localStorage.removeItem(MAIL_UNSEEN_KEY)
    else localStorage.setItem(MAIL_UNSEEN_KEY, JSON.stringify(list))
  } catch {
    // Storage full or unavailable: the mail just stops showing as new
  }
}
