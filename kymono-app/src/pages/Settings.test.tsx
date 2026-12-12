import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { renderApp } from '@/test/render'
import { CONFIG_STORAGE_KEY } from '@/utils/configStorage'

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

  it('narrows the pages, and widens them again', async () => {
    renderApp('/settings')
    const app = document.getElementById('app') as HTMLElement
    const field = within(row('Page width on large screens')).getByRole('combobox')
    expect(field).toHaveValue('wide')
    expect(app.closest('.narrow-pages')).toBeNull()

    await userEvent.selectOptions(field, 'narrow')

    expect(stored().global.pageWidth).toBe('narrow')
    expect(app.closest('.narrow-pages')).not.toBeNull()

    await userEvent.selectOptions(field, 'wide')

    expect(app.closest('.narrow-pages')).toBeNull()
  })

  it('reorders home modules', async () => {
    renderApp('/settings')
    expect(moduleLabels().slice(0, 2)).toEqual(['Most Populated Nodes', 'Quick Bookmarks'])

    await userEvent.click(screen.getAllByTitle('Move down')[0])

    expect(moduleLabels().slice(0, 2)).toEqual(['Quick Bookmarks', 'Most Populated Nodes'])
    expect(stored().home).toMatchObject({ mpnOrder: 1, quickBookmarksOrder: 0 })
  })

  it('enables and disables a home module', async () => {
    renderApp('/settings')
    const toggle = screen.getByText('Fresh K').closest('label') as HTMLElement

    await userEvent.click(within(toggle).getByRole('checkbox'))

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

    // Off by default, and then there is nothing to set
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
    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'M mail'])

    // Off on Home, and can be in the menu all the same
    await userEvent.click(toggle('Latest Submissions'))
    await userEvent.click(toggle('Most Populated Nodes'))

    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'M mpn', 'L last', 'M mail'])
    expect(toggle('Latest Submissions')).toHaveAttribute('aria-pressed', 'true')
    expect(stored().home).toEqual({ latestSubmissionsMenu: true, mpnMenu: true })

    await userEvent.click(toggle('Most Populated Nodes'))

    expect(menu()).toEqual(['H home', 'B book', 'K kacka', 'L last', 'M mail'])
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
