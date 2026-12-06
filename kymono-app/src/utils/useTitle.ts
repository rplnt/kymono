import { useEffect } from 'react'

const APP_NAME = 'KyMoNo'

// The tab title has two independent sources: the current page and the unread mail count.
let pageTitle: string | null = null
let unreadMail = 0

function render(): void {
  const prefix = unreadMail > 0 ? `[${unreadMail}] ` : ''
  document.title = prefix + (pageTitle ? `${pageTitle} | ${APP_NAME}` : APP_NAME)
}

/** Show the unread mail count in front of the page title (0 removes it). */
export function setTitleMailCount(count: number): void {
  unreadMail = count
  render()
}

export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    pageTitle = title || null
    render()
  }, [title])
}
