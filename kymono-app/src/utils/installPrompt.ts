import { useSyncExternalStore } from 'react'

/** Chromium's own event (not in the DOM types): the page can be installed, and is not yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let offer: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setOffer(next: BeforeInstallPromptEvent | null): void {
  offer = next
  listeners.forEach((listener) => listener())
}

const runsInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false

/** Listens from the start of the app: the browser says it once, long before Settings is open. */
export function watchInstallPrompt(): () => void {
  const onOffer = (e: Event) => {
    // Without this, Android shows a banner of its own
    e.preventDefault()
    if (!runsInstalled()) setOffer(e as BeforeInstallPromptEvent)
  }
  const onInstalled = () => setOffer(null)
  window.addEventListener('beforeinstallprompt', onOffer)
  window.addEventListener('appinstalled', onInstalled)
  return () => {
    window.removeEventListener('beforeinstallprompt', onOffer)
    window.removeEventListener('appinstalled', onInstalled)
    setOffer(null)
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function install(): Promise<void> {
  const current = offer
  if (!current) return
  // An offer can be used once. After a refusal the browser may make another.
  setOffer(null)
  try {
    await current.prompt()
  } catch (err) {
    console.error('Failed to offer the install:', err)
  }
}

/** Opens the browser's install dialog; null where it has none, or the app is installed already. */
export function useInstall(): (() => Promise<void>) | null {
  return useSyncExternalStore(subscribe, () => offer) ? install : null
}
