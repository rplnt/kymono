import { render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import App from '@/App'
import { CONFIG_STORAGE_KEY } from '@/utils/configStorage'
import { TEST_USER_ID } from './fixtures'

/**
 * Seed the stored config. Keys are the same dot-paths the app uses
 * (CONFIG_PATHS), e.g. setStoredConfig({ 'k.autoLoadOnScroll': false }).
 * Having any stored config also skips the first-run redirect to /settings.
 */
export function setStoredConfig(values: Record<string, unknown> = {}): void {
  const stored: Record<string, unknown> = { version: 'test' }
  for (const [path, value] of Object.entries(values)) {
    const parts = path.split('.')
    let current = stored
    for (const part of parts.slice(0, -1)) {
      current[part] = (current[part] as Record<string, unknown>) ?? {}
      current = current[part] as Record<string, unknown>
    }
    current[parts[parts.length - 1]] = value
  }
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(stored))
}

/**
 * The backend embeds the signed-in user and their friend list in the host page
 * (templates/deploy.tpl); this does the same for the test document.
 */
export function setHostPage({
  userId = TEST_USER_ID,
  userName = null,
  friends = [],
}: { userId?: string | null; userName?: string | null; friends?: string[] } = {}): void {
  document.querySelectorAll('script[id^="kymono."]').forEach((el) => el.remove())
  const add = (id: string, content: string) => {
    const el = document.createElement('script')
    el.type = 'application/json'
    el.id = id
    el.textContent = content
    document.body.appendChild(el)
  }
  if (userId) add('kymono.userId', userId)
  if (userName !== null) add('kymono.userName', JSON.stringify(userName))
  add('kymono.friendList', JSON.stringify(Object.fromEntries(friends.map((f) => [f, true]))))
}

/** Render the whole app at a hash route, e.g. renderApp('/id/500'). */
export function renderApp(route = '/home'): RenderResult {
  if (!localStorage.getItem(CONFIG_STORAGE_KEY)) setStoredConfig()
  if (!document.getElementById('kymono.userId')) setHostPage()
  window.location.hash = `#${route}`
  return render(<App />)
}

/** Navigate the running app the way a link click or the back button would. */
export function navigateTo(route: string): void {
  window.location.hash = `#${route}`
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
