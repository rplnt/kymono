import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { navigateTo, renderApp, setStoredConfig } from '@/test/render'
import { CONFIG_STORAGE_KEY } from '@/utils/configStorage'
import { watchInstallPrompt } from '@/utils/installPrompt'

const stored = () => JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '{}')
const row = (description: string) =>
  screen.getByText(description).closest('.setting-row') as HTMLElement
const moduleLabels = () =>
  Array.from(document.querySelectorAll('.setting-order-label')).map((el) => el.textContent)

describe('Settings page', () => {
  beforeEach(() => mockBackend())

  it('shows defaults and stores a toggled option', async () => {
    renderApp('/settings')
    const checkbox = within(row('Display full timestamps')).getByRole('checkbox')
    expect(checkbox).not.toBeChecked()

    await userEvent.click(checkbox)

    expect(checkbox).toBeChecked()
    expect(stored().global.fullTimestamps).toBe(true)
  })

  it('stores a choice from a list', async () => {
    renderApp('/settings')

    await userEvent.selectOptions(
      within(row('Screen to show when KyMoNo is started')).getByRole('combobox'),
      'K'
    )

    expect(stored().global.defaultScreen).toBe('K')
  })

  it('applies the font size to the page', async () => {
    renderApp('/settings')

    await userEvent.selectOptions(within(row('Size')).getByRole('combobox'), 'L')

    expect(document.documentElement.style.fontSize).toBe('21px')
  })

  it('widens the pages, and narrows them again', async () => {
    renderApp('/settings')
    const app = document.getElementById('app') as HTMLElement
    const field = within(row('Page width on large screens')).getByRole('combobox')
    expect(field).toHaveValue('narrow')
    expect(app.closest('.narrow-pages')).not.toBeNull()

    await userEvent.selectOptions(field, 'wide')

    expect(stored().global.pageWidth).toBe('wide')
    expect(app.closest('.narrow-pages')).toBeNull()

    await userEvent.selectOptions(field, 'narrow')

    expect(app.closest('.narrow-pages')).not.toBeNull()
  })

  it('reorders home modules', async () => {
    renderApp('/settings')
    expect(moduleLabels().slice(0, 2)).toEqual(['Most Populated Nodes', 'Quick Bookmarks'])

    await userEvent.click(screen.getAllByTitle('Move down')[0])

    expect(moduleLabels().slice(0, 2)).toEqual(['Quick Bookmarks', 'Most Populated Nodes'])
    expect(stored().home).toMatchObject({ mpnOrder: 1, quickBookmarksOrder: 0 })
  })

  it('disables and enables a home module', async () => {
    renderApp('/settings')
    const checkbox = within(screen.getByText('Fresh K').closest('label') as HTMLElement).getByRole(
      'checkbox'
    )
    expect(checkbox).toBeChecked()

    await userEvent.click(checkbox)

    expect(stored().home.freshKEnabled).toBe(false)

    await userEvent.click(checkbox)

    expect(stored().home.freshKEnabled).toBe(true)
  })

  it('sets how many submissions a module shows on the module itself', async () => {
    renderApp('/settings')
    const card = (label: string) =>
      within(screen.getByText(label).closest('.setting-order-item') as HTMLElement)
    const friends = card("Friends' Submissions")
    expect(friends.getByLabelText('show')).toHaveValue('5')
    expect(friends.getByLabelText('up to')).toHaveValue('15')

    await userEvent.selectOptions(friends.getByLabelText('show'), '10')
    await userEvent.selectOptions(friends.getByLabelText('up to'), '50')

    expect(stored().home).toEqual({ friendsSubmissionsCount: 10, friendsSubmissionsMax: 50 })

    // Off on Home by default, and then there is nothing to set
    const latest = card('Latest Submissions')
    expect(latest.queryByLabelText('show')).not.toBeInTheDocument()

    await userEvent.click(latest.getByRole('checkbox'))

    expect(latest.getByLabelText('show')).toHaveValue('5')
    expect(card('Hot Nodes').queryByLabelText('show')).not.toBeInTheDocument()
  })

  it('puts modules in the menu between K and M, in their order', async () => {
    renderApp('/settings')
    const menu = () =>
      Array.from(document.querySelectorAll('#main-menu a.btn-menu')).map((el) =>
        Array.from(el.children, (part) => part.textContent).join(' ')
      )
    const toggle = (label: string) => screen.getByRole('button', { name: `${label} in the menu` })
    // Off on Home, and in the menu all the same: every module is in reach from the start
    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'L last', 'M mail'])
    expect(toggle('Latest Submissions')).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(toggle('Most Populated Nodes'))

    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'M mpn', 'L last', 'M mail'])
    expect(stored().home).toEqual({ mpnMenu: true })

    await userEvent.click(toggle('Latest Submissions'))

    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'M mpn', 'M mail'])
    expect(toggle('Latest Submissions')).toHaveAttribute('aria-pressed', 'false')
    expect(stored().home).toEqual({ mpnMenu: true, latestSubmissionsMenu: false })
  })

  describe('the menu position', () => {
    const original = window.matchMedia
    const touchScreen = (touch: boolean) => {
      window.matchMedia = jest.fn((query: string) => ({
        matches: touch && query === '(pointer: coarse)',
      })) as unknown as typeof window.matchMedia
    }
    afterEach(() => {
      window.matchMedia = original
    })
    const field = () => within(row('Menu position')).getByRole('combobox')
    const atBottom = () => document.querySelector('.layout.menu-bottom') !== null

    it('is at the top on a screen used with a mouse', () => {
      touchScreen(false)
      renderApp('/settings')
      expect(field()).toHaveValue('top')
      expect(atBottom()).toBe(false)
    })

    it('is at the bottom on a touch screen, until another is chosen, and again after a reset', async () => {
      touchScreen(true)
      renderApp('/settings')
      expect(field()).toHaveValue('bottom')
      expect(atBottom()).toBe(true)

      await userEvent.selectOptions(field(), 'top')

      expect(stored().global.menuPosition).toBe('top')
      expect(atBottom()).toBe(false)

      await userEvent.click(screen.getByText('reset config'))
      await userEvent.click(screen.getByText('confirm reset'))

      expect(field()).toHaveValue('bottom')
      expect(atBottom()).toBe(true)
    })
  })

  it('resets the config only after confirmation', async () => {
    renderApp('/settings')
    await userEvent.click(within(row('Display full timestamps')).getByRole('checkbox'))

    await userEvent.click(screen.getByText('reset config'))
    expect(localStorage.getItem(CONFIG_STORAGE_KEY)).not.toBeNull()

    await userEvent.click(screen.getByText('confirm reset'))
    expect(localStorage.getItem(CONFIG_STORAGE_KEY)).toBeNull()
    expect(within(row('Display full timestamps')).getByRole('checkbox')).not.toBeChecked()
  })
})

describe('leaving the settings', () => {
  beforeEach(() => mockBackend())

  const close = () => screen.getByRole('button', { name: 'Close the settings' })
  const openFromSidePanel = async () => {
    await userEvent.click(screen.getByLabelText('Toggle side panel'))
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }))
    await waitFor(() => expect(window.location.hash).toBe('#/settings'))
  }

  it('steps back to the page they were opened from', async () => {
    renderApp('/home')
    await screen.findByTitle('Home')
    navigateTo('/bookmarks')
    await openFromSidePanel()

    const entries = window.history.length
    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/bookmarks'))
    expect(window.history.length).toBe(entries)

    // That page's own entry, not another one for it: the page before it is next
    act(() => window.history.back())
    await waitFor(() => expect(window.location.hash).toBe('#/home'))
  })

  it('opened again while open, still step back to that page', async () => {
    renderApp('/home')
    await screen.findByTitle('Home')
    navigateTo('/bookmarks')
    await openFromSidePanel()
    await openFromSidePanel()

    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/bookmarks'))
  })

  it('opened by their address, go to the first screen in their place', async () => {
    setStoredConfig({ 'global.defaultScreen': 'K' })
    renderApp('/settings')

    const entries = window.history.length
    await userEvent.click(close())
    await waitFor(() => expect(window.location.hash).toBe('#/k'))
    expect(window.history.length).toBe(entries)
  })
})

describe('installing the app', () => {
  const button = () => screen.queryByRole('button', { name: 'install' })
  const offerInstall = () => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: jest.fn().mockResolvedValue({ outcome: 'accepted' }),
    })
    act(() => void window.dispatchEvent(event))
    return event
  }
  let stop: () => void

  beforeEach(() => {
    mockBackend()
    stop = watchInstallPrompt()
  })
  afterEach(() => act(() => stop()))

  it('is not offered where the browser does not offer it', () => {
    renderApp('/settings')
    expect(button()).not.toBeInTheDocument()
  })

  it('is offered first, also when the browser said so before the settings were open', async () => {
    const event = offerInstall()
    expect(event.defaultPrevented).toBe(true)
    renderApp('/settings')
    expect(document.querySelector('.setting-section')).toContainElement(button())

    await userEvent.click(button() as HTMLElement)

    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(button()).not.toBeInTheDocument()
  })

  it('is no longer offered once installed from the browser itself', () => {
    renderApp('/settings')
    offerInstall()
    expect(button()).toBeInTheDocument()

    act(() => void window.dispatchEvent(new Event('appinstalled')))

    expect(button()).not.toBeInTheDocument()
  })

  it('is not offered in the installed app', () => {
    const original = window.matchMedia
    window.matchMedia = jest.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia
    try {
      renderApp('/settings')
      offerInstall()
      expect(button()).not.toBeInTheDocument()
    } finally {
      window.matchMedia = original
    }
  })
})
