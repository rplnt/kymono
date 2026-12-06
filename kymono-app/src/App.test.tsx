import { StrictMode } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { mockBackend } from '@/test/mockBackend'
import { renderApp } from '@/test/render'
import { CONFIG_STORAGE_KEY } from '@/utils/configStorage'
import { config } from '@/config'

describe('App', () => {
  it('renders navigation menu', async () => {
    mockBackend()
    renderApp('/home')

    expect(await screen.findByTitle('Home')).toBeInTheDocument()
    expect(screen.getByTitle('Bookmarks')).toBeInTheDocument()
    expect(screen.getByTitle('K')).toBeInTheDocument()
    expect(screen.getByTitle('Mail')).toBeInTheDocument()
  })

  it('sends a first-time visitor to settings and creates the config', async () => {
    mockBackend()
    window.location.hash = '#/'
    // No stored config and no renderApp(): this is what a brand new browser sees
    render(<App />)

    expect(await screen.findByText('reset config')).toBeInTheDocument()
    expect(localStorage.getItem(CONFIG_STORAGE_KEY)).not.toBeNull()
  })

  it('sends a first-time visitor to settings under StrictMode too', async () => {
    mockBackend()
    window.location.hash = '#/'
    // main.tsx renders the app in StrictMode, which renders components twice in development
    render(
      <StrictMode>
        <App />
      </StrictMode>
    )

    expect(await screen.findByText('reset config')).toBeInTheDocument()
  })

  it('keeps the stored version when a setting is changed right after the first run', async () => {
    mockBackend()
    window.location.hash = '#/'
    render(<App />)
    await screen.findByText('reset config')

    await userEvent.selectOptions(screen.getAllByRole('combobox')[0], 'XL')

    const stored = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY)!)
    expect(stored).toMatchObject({ version: config.version, global: { fontSize: 'XL' } })
  })

  it('opens the configured default screen', async () => {
    mockBackend()
    localStorage.setItem(
      CONFIG_STORAGE_KEY,
      JSON.stringify({ version: 'test', global: { defaultScreen: 'B' } })
    )
    renderApp('/')

    expect(await screen.findByPlaceholderText('Filter Bookmarks')).toBeInTheDocument()
  })

  it('shows the unread mail count in the menu and the title', async () => {
    mockBackend({ mailCount: 3 })
    renderApp('/home')

    expect(await screen.findByText('3')).toHaveClass('menu-badge')
    expect(document.title).toBe('[3] Home | KyMoNo')
  })

  it('keeps the unread mail count in the title when navigating', async () => {
    mockBackend({ mailCount: 3 })
    renderApp('/home')
    await waitFor(() => expect(document.title).toBe('[3] Home | KyMoNo'))

    await userEvent.click(screen.getByTitle('Starred'))

    expect(document.title).toBe('[3] Starred | KyMoNo')
  })
})
