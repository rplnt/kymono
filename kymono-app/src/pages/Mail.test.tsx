import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { config } from '@/config'
import { nodeResponse, rawMail } from '@/test/fixtures'
import { navigateTo, renderApp } from '@/test/render'

// The signed-in user is 1000 ("me"); see TEST_USER_ID
const fromThem = (overrides = {}) =>
  rawMail({
    mail_from: '2000',
    mail_from_name: 'alice',
    mail_to: '1000',
    mail_to_name: 'me',
    ...overrides,
  })
const fromMe = (overrides = {}) =>
  rawMail({
    mail_from: '1000',
    mail_from_name: 'me',
    mail_to: '3000',
    mail_to_name: 'bob',
    ...overrides,
  })

const fromCarol = (overrides = {}) =>
  fromThem({ mail_from: '4000', mail_from_name: 'carol', ...overrides })

const conversation = (name: string) => screen.getByText(name).closest('.conv-entry') as HTMLElement

// Showing the site's mail node is what makes the server mark mail read
const MAIL_NODE_PAGE = `/id/${config.mailNodeId}/${config.templates.mail}`
const backToList = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(window.location.hash).toBe('#/mail'))
  await screen.findByText('new mail')
}
const reload = () => userEvent.click(screen.getByTitle('Reload'))

describe('Mail page', () => {
  it('groups messages into conversations, most recent first', async () => {
    mockBackend({
      mail: [
        fromThem({ mail_id: '1', mail_text: 'older', mail_timestamp: '2026-03-01 10:00:00' }),
        fromMe({ mail_id: '2', mail_text: 'to bob', mail_timestamp: '2026-03-03 10:00:00' }),
        fromThem({ mail_id: '3', mail_text: 'newer', mail_timestamp: '2026-03-02 10:00:00' }),
      ],
    })
    renderApp('/mail')
    await screen.findByText('alice')

    const names = Array.from(document.querySelectorAll('.conv-top .mail-name')).map((el) => el.textContent)
    expect(names).toEqual(['bob', 'alice'])
    // Their own mail is theirs, the row being theirs: only the reader's is said to be theirs
    expect(within(conversation('alice')).getByText('newer')).toBeInTheDocument()
    expect(conversation('bob').querySelector('.conv-preview')).toHaveTextContent('you: to bob')
  })

  describe('history', () => {
    const openFromHome = async () => {
      const backend = mockBackend({ mail: [fromThem({ mail_text: 'hello' })] })
      renderApp('/home')
      await userEvent.click(await screen.findByTitle('Mail'))
      await userEvent.click(await screen.findByText('alice'))
      await screen.findByPlaceholderText('Write a message...')
      expect(window.location.hash).toBe('#/mail/2000')
      return backend
    }
    const goBack = () => act(() => window.history.back())

    it('goes back from a conversation to the list, then to the page before', async () => {
      const backend = await openFromHome()

      goBack()
      expect(await screen.findByText('new mail')).toBeInTheDocument()
      expect(window.location.hash).toBe('#/mail')
      expect(backend.gets(`${config.base}${config.templates.mail}`)).toHaveLength(1)

      goBack()
      await waitFor(() => expect(window.location.hash).toBe('#/home'))
    })

    it('does not reopen the conversation on the way back after the arrow', async () => {
      await openFromHome()
      await backToList()

      goBack()
      await waitFor(() => expect(window.location.hash).toBe('#/home'))
    })

    it('goes back to the list from a conversation started by the search', async () => {
      mockBackend({ mail: [fromThem()] })
      renderApp('/mail')
      await userEvent.click(await screen.findByText('new mail'))
      await userEvent.type(document.querySelector('.new-conv-input') as HTMLElement, '3000{Enter}')
      await screen.findByPlaceholderText('Write a message...')
      expect(window.location.hash).toBe('#/mail/3000')

      goBack()
      expect(await screen.findByText('new mail')).toBeInTheDocument()
      expect(window.location.hash).toBe('#/mail')
    })
  })

  it('marks only unread incoming mail as NEW', async () => {
    mockBackend({
      mail: [
        fromThem({ mail_id: '1', mail_read: 'no' }),
        // sent by me and not yet read by bob: nothing new for me
        fromMe({ mail_id: '2', mail_read: 'no' }),
      ],
    })
    renderApp('/mail')
    await screen.findByText('alice')

    expect(within(conversation('alice')).getByText('NEW')).toBeInTheDocument()
    expect(within(conversation('bob')).queryByText('NEW')).not.toBeInTheDocument()

    await userEvent.click(conversation('bob'))
    await screen.findByPlaceholderText('Write a message...')
    expect(screen.queryByText('NEW')).not.toBeInTheDocument()
  })

  it('leaves mail unread until its conversation is opened', async () => {
    const backend = mockBackend({
      mail: [fromThem({ mail_id: '1', mail_text: 'unread one', mail_read: 'no' })],
      mailCount: 1,
    })
    renderApp('/mail')
    await screen.findByText('alice')
    expect(within(conversation('alice')).getByText('NEW')).toBeInTheDocument()
    expect(await screen.findByText('1')).toHaveClass('menu-badge')
    await reload()
    await screen.findByText('alice')

    expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(0)
    expect(backend.data.mail[0].mail_read).toBe('no')

    await userEvent.click(conversation('alice'))
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))

    // Read on the server and no longer counted, but still pointed out in the open thread
    expect(backend.data.mail[0].mail_read).toBe('yes')
    await waitFor(() => expect(document.querySelector('.menu-badge')).toBeNull())
    expect(document.title).toBe('Mail | KyMoNo')
    expect(screen.getByText('NEW')).toBeInTheDocument()

    await backToList()
    expect(within(conversation('alice')).queryByText('NEW')).not.toBeInTheDocument()
    expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1)
  })

  it('does not ask the server to mark anything when the conversation has nothing new', async () => {
    const backend = mockBackend({
      mail: [fromThem({ mail_id: '1' }), fromMe({ mail_id: '2', mail_read: 'no' })],
    })
    renderApp('/mail/3000')
    await screen.findByPlaceholderText('Write a message...')
    await backToList()
    await userEvent.click(conversation('alice'))
    await screen.findByPlaceholderText('Write a message...')

    expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(0)
  })

  it('keeps the other conversations new after the server marked all mail read', async () => {
    const backend = mockBackend({
      mail: [
        fromThem({ mail_id: '1', mail_text: 'from alice', mail_read: 'no' }),
        fromCarol({ mail_id: '2', mail_text: 'from carol', mail_read: 'no' }),
      ],
    })
    renderApp('/mail')
    await userEvent.click(await screen.findByText('alice'))
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    expect(backend.data.mail.map((m) => m.mail_read)).toEqual(['yes', 'yes'])

    await backToList()
    await reload()
    await screen.findByText('carol')
    expect(within(conversation('carol')).getByText('NEW')).toBeInTheDocument()
    expect(within(conversation('alice')).queryByText('NEW')).not.toBeInTheDocument()

    // Opening it is enough: the server has nothing left to mark
    await userEvent.click(conversation('carol'))
    expect(await screen.findByText('NEW')).toBeInTheDocument()
    await backToList()
    expect(screen.queryByText('NEW')).not.toBeInTheDocument()
    expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1)
  })

  it('keeps mail new that arrived elsewhere just before the server marked all read', async () => {
    const backend = mockBackend({
      mail: [fromThem({ mail_id: '1', mail_text: 'from alice', mail_read: 'no' })],
    })
    renderApp('/mail')
    await screen.findByText('alice')
    backend.data.mail.unshift(fromCarol({ mail_id: '2', mail_text: 'from carol', mail_read: 'no' }))

    await userEvent.click(conversation('alice'))
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    await backToList()

    await screen.findByText('carol')
    expect(within(conversation('carol')).getByText('NEW')).toBeInTheDocument()
  })

  it('marks mail read that shows up in the open conversation on reload', async () => {
    const backend = mockBackend({ mail: [fromThem({ mail_id: '1', mail_text: 'first' })] })
    renderApp('/mail/2000')
    await screen.findByText('first')
    backend.data.mail.unshift(fromThem({ mail_id: '2', mail_text: 'second', mail_read: 'no' }))

    await reload()

    expect(await screen.findByText('second')).toBeInTheDocument()
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    expect(backend.data.mail[0].mail_read).toBe('yes')
  })

  it('does not keep asking when the server leaves the mail unread', async () => {
    const backend = mockBackend({ mail: [fromThem({ mail_id: '1', mail_read: 'no' })] })
    const page = () => ({
      body:
        jsonScript('kymono.mail', backend.data.mail) +
        jsonScript('kymono.anticsrf', 'test-anticsrf'),
    })
    backend.on(MAIL_NODE_PAGE, page)
    renderApp('/mail/2000')

    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1)
    expect(screen.getByText('NEW')).toBeInTheDocument()
  })

  it('tries again on the next load when marking failed', async () => {
    const backend = mockBackend({ mail: [fromThem({ mail_id: '1', mail_read: 'no' })] })
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    let failing = true
    backend.on(MAIL_NODE_PAGE, () => (failing ? { status: 500 } : undefined))
    renderApp('/mail/2000')
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(screen.getByText('NEW')).toBeInTheDocument()

    failing = false
    await reload()

    await waitFor(() => expect(backend.data.mail[0].mail_read).toBe('yes'))
    error.mockRestore()
  })

  it('does not take mail for unread again that was asked for before it was read', async () => {
    const mailPath = `${config.base}${config.templates.mail}`
    const unreadMail = [
      fromThem({ mail_id: '1', mail_text: 'from alice', mail_read: 'no' }),
      fromMe({ mail_id: '2', mail_text: 'to bob' }),
    ]
    const backend = mockBackend({ mail: unreadMail.map((m) => ({ ...m })) })
    renderApp('/mail')
    await userEvent.click(await screen.findByText('bob'))

    // Sending loads the mail again, and this time the answer is slow
    const slow = deferred<MockResponse>()
    backend.on(mailPath, () => slow.promise)
    await userEvent.type(await screen.findByPlaceholderText('Write a message...'), 'hi')
    await userEvent.click(screen.getByText('Send'))
    await waitFor(() => expect(backend.gets(mailPath)).toHaveLength(2))

    await backToList()
    await userEvent.click(conversation('alice'))
    await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
    await backToList()
    await waitFor(() =>
      expect(within(conversation('alice')).queryByText('NEW')).not.toBeInTheDocument()
    )

    await act(async () => {
      slow.resolve({
        body:
          jsonScript('kymono.mail', unreadMail) + jsonScript('kymono.anticsrf', 'test-anticsrf'),
      })
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(within(conversation('alice')).queryByText('NEW')).not.toBeInTheDocument()
  })

  it('sends a reply with the CSRF token and reloads', async () => {
    const backend = mockBackend({ mail: [fromThem()] })
    renderApp('/mail/2000')

    await userEvent.type(await screen.findByPlaceholderText('Write a message...'), 'hi there')
    await userEvent.click(screen.getByText('Send'))

    await screen.findByPlaceholderText('Write a message...')
    expect(backend.posts('/id/24')[0].form).toEqual({
      mail_to: '2000',
      mail_to_type: 'id',
      mail_text: 'hi there',
      event: 'send',
      anticsrf: 'test-anticsrf',
    })
  })

  it('keeps the conversation on screen while it reloads after sending', async () => {
    const backend = mockBackend({ mail: [fromThem({ mail_text: 'earlier message' })] })
    renderApp('/mail/2000')
    await screen.findByText('earlier message')
    const reload = deferred<MockResponse>()
    backend.on(`${config.base}${config.templates.mail}`, () => reload.promise)

    await userEvent.type(screen.getByPlaceholderText('Write a message...'), 'hi there')
    await userEvent.click(screen.getByText('Send'))
    await waitFor(() =>
      expect(backend.gets(`${config.base}${config.templates.mail}`)).toHaveLength(2)
    )

    // Still reloading: the thread and the form's confirmation stay where they were
    expect(screen.getByText('earlier message')).toBeInTheDocument()
    expect(screen.getByText('Sent')).toBeInTheDocument()

    await act(async () =>
      reload.resolve({
        body:
          jsonScript('kymono.mail', [
            fromMe({ mail_id: '9', mail_to: '2000', mail_to_name: 'alice', mail_text: 'hi there' }),
            fromThem({ mail_text: 'earlier message' }),
          ]) + jsonScript('kymono.anticsrf', 'test-anticsrf'),
      })
    )

    expect(await screen.findByText('hi there')).toBeInTheDocument()
  })

  describe('an unsent mail', () => {
    const DRAFTS = 'kymono.mailDrafts'
    const field = () => screen.findByPlaceholderText('Write a message...')
    const mail = () => [fromThem({ mail_id: '1' }), fromMe({ mail_id: '2' })]

    it('is there again after leaving the conversation, only for its own user', async () => {
      mockBackend({ mail: mail() })
      renderApp('/mail')
      await userEvent.click(await screen.findByText('alice'))
      await userEvent.type(await field(), 'unsent to alice')
      await backToList()

      await userEvent.click(conversation('bob'))
      expect(await field()).toHaveValue('')
      await backToList()

      await userEvent.click(conversation('alice'))
      expect(await field()).toHaveValue('unsent to alice')
    })

    it('is not carried over to another user when one conversation follows the other', async () => {
      mockBackend({ mail: mail() })
      renderApp('/mail/2000')
      await userEvent.type(await field(), 'unsent to alice')

      navigateTo('/mail/3000')
      await screen.findByText('bob', { selector: '.conv-header-name' })
      expect(await field()).toHaveValue('')

      navigateTo('/mail/2000')
      await screen.findByText('alice', { selector: '.conv-header-name' })
      expect(await field()).toHaveValue('unsent to alice')
    })

    it('is there again after the mail was loaded anew', async () => {
      mockBackend({ mail: mail() })
      renderApp('/mail/2000')
      await userEvent.type(await field(), 'unsent to alice')

      await reload()

      expect(await field()).toHaveValue('unsent to alice')
    })

    it('is gone 15 minutes after it was last typed in', async () => {
      mockBackend({ mail: mail() })
      const first = renderApp('/mail/2000')
      await userEvent.type(await field(), 'unsent to alice')
      first.unmount()

      const later = Date.now() + 15 * 60 * 1000
      const now = jest.spyOn(Date, 'now').mockReturnValue(later)
      renderApp('/mail/2000')

      expect(await field()).toHaveValue('')
      expect(localStorage.getItem(DRAFTS)).toBeNull()
      now.mockRestore()
    })

    it('is forgotten once it is sent', async () => {
      mockBackend({ mail: mail() })
      const first = renderApp('/mail/2000')
      await userEvent.type(await field(), 'hi there')
      expect(localStorage.getItem(DRAFTS)).toContain('hi there')

      await userEvent.click(screen.getByText('Send'))
      await screen.findByText('Sent')
      expect(localStorage.getItem(DRAFTS)).toBeNull()
      first.unmount()

      renderApp('/mail/2000')
      expect(await field()).toHaveValue('')
    })

    it('is kept when sending it fails', async () => {
      const backend = mockBackend({ mail: mail() })
      const error = jest.spyOn(console, 'error').mockImplementation(() => {})
      renderApp('/mail/2000')
      await userEvent.type(await field(), 'hi there')
      backend.on('/id/24', () => Promise.reject<MockResponse>(new Error('offline')))

      await userEvent.click(screen.getByText('Send'))

      expect(await screen.findByText('Error')).toBeInTheDocument()
      expect(await field()).toHaveValue('hi there')
      expect(localStorage.getItem(DRAFTS)).toContain('hi there')
      error.mockRestore()
    })
  })

  it('opens a link to a node inside the app', async () => {
    mockBackend({
      mail: [fromThem({ mail_text: 'read <a href="https://kyberia.sk/id/500">this</a>' })],
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Linked node' }) },
    })
    renderApp('/mail/2000')

    await userEvent.click(await screen.findByText('this'))

    await waitFor(() => expect(window.location.hash).toBe('#/id/500'))
    expect((await screen.findAllByText('Linked node')).length).toBeGreaterThan(0)
  })

  it('renders message bodies through the mail sanitizer', async () => {
    mockBackend({
      mail: [
        fromThem({ mail_text: 'see <a href="https://x.sk/">this</a><img src=x onerror="boom()">' }),
      ],
    })
    renderApp('/mail/2000')

    const link = await screen.findByText('this')
    expect(link).toHaveAttribute('href', 'https://x.sk/')
    expect(document.querySelector('.mail-body img')).toBeNull()
  })

  describe('by pages', () => {
    const MAIL_PAGE = `${config.base}${config.templates.mail}`
    const names = () =>
      Array.from(document.querySelectorAll('.conv-top .mail-name')).map((el) => el.textContent)
    const bodies = () =>
      Array.from(document.querySelectorAll('.mail-body')).map((el) => el.textContent)
    const day = (n: number) => `2026-03-${String(n).padStart(2, '0')} 10:00:00`
    const olderMail = () => screen.getByRole('button', { name: 'load older mail' })
    const olderMessages = () => screen.getByRole('button', { name: 'load older messages' })

    // Newest first, as the server lists it
    const longMail = () => [
      fromThem({ mail_id: '9', mail_text: 'a9', mail_timestamp: day(9) }),
      fromThem({ mail_id: '8', mail_text: 'a8', mail_timestamp: day(8) }),
      fromThem({ mail_id: '7', mail_text: 'a7', mail_timestamp: day(7) }),
      fromMe({ mail_id: '6', mail_text: 'b6', mail_timestamp: day(6) }),
      fromCarol({ mail_id: '5', mail_text: 'c5', mail_timestamp: day(5) }),
      fromThem({ mail_id: '4', mail_text: 'a4', mail_timestamp: day(4) }),
      fromThem({ mail_id: '3', mail_text: 'a3', mail_timestamp: day(3) }),
    ]

    it('loads older mail under the latest, and says how far back it got', async () => {
      const backend = mockBackend({ mail: longMail(), listingAmount: 2 })
      renderApp('/mail')
      await screen.findByText('alice')
      expect(names()).toEqual(['alice'])
      expect(screen.getByText(/loaded back to 08\.03\.2026/)).toBeInTheDocument()
      expect(screen.queryByText('more in /id/24')).not.toBeInTheDocument()

      await userEvent.click(olderMail())
      await waitFor(() => expect(names()).toEqual(['alice', 'bob']))
      expect(screen.getByText(/loaded back to 06\.03\.2026/)).toBeInTheDocument()
      await userEvent.click(olderMail())
      await waitFor(() => expect(names()).toEqual(['alice', 'bob', 'carol']))
      await userEvent.click(olderMail())
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'load older mail' })).not.toBeInTheDocument()
      )

      expect(backend.posts(MAIL_PAGE).map((r) => r.form)).toEqual([
        { get_children_offset: '2' },
        { get_children_offset: '4' },
        { get_children_offset: '6' },
      ])
      // Paging through mail reads none of it
      expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(0)
    })

    it('loads a conversation further by itself, and the rest of the mail after that', async () => {
      const backend = mockBackend({ mail: longMail(), listingAmount: 2 })
      renderApp('/mail')
      await userEvent.click(await screen.findByText('alice'))
      expect(bodies()).toEqual(['a9', 'a8'])

      await userEvent.click(olderMessages())
      await waitFor(() => expect(bodies()).toEqual(['a9', 'a8', 'a7', 'a4']))
      await userEvent.click(olderMessages())
      await waitFor(() => expect(bodies()).toEqual(['a9', 'a8', 'a7', 'a4', 'a3']))
      expect(screen.queryByRole('button', { name: 'load older messages' })).not.toBeInTheDocument()
      expect(backend.posts(MAIL_PAGE).map((r) => r.form)).toEqual(
        ['2', '4'].map((get_children_offset) => ({
          template_event: 'filter_by',
          search_type: 'mail_both',
          mail_to: 'alice',
          get_children_offset,
        }))
      )

      // The list goes on from where it was: the conversation got further than it did
      await backToList()
      expect(names()).toEqual(['alice'])
      await userEvent.click(olderMail())
      await waitFor(() => expect(names()).toEqual(['alice', 'bob']))
      expect(backend.posts(MAIL_PAGE).at(-1)?.form).toEqual({ get_children_offset: '2' })
      await userEvent.click(olderMail())
      await waitFor(() => expect(names()).toContain('carol'))
      // A page with nothing that is not loaded yet is still not the end by itself
      await userEvent.click(olderMail())
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'load older mail' })).not.toBeInTheDocument()
      )
    })

    it('keeps the older mail when a message is sent and when mail is marked read', async () => {
      const mail = longMail()
      mail[0].mail_read = 'no'
      const backend = mockBackend({ mail, listingAmount: 2 })
      renderApp('/mail')
      await screen.findByText('alice')
      await userEvent.click(olderMail())
      await waitFor(() => expect(names()).toContain('bob'))

      await userEvent.click(conversation('alice'))
      await waitFor(() => expect(backend.gets(MAIL_NODE_PAGE)).toHaveLength(1))
      await waitFor(() => expect(bodies()).toEqual(['a9', 'a8', 'a7']))

      backend.data.mail.unshift(
        fromMe({
          mail_id: '10',
          mail_to: '2000',
          mail_to_name: 'alice',
          mail_text: 'mine',
          mail_timestamp: day(10),
        })
      )
      await userEvent.type(screen.getByPlaceholderText('Write a message...'), 'mine')
      await userEvent.click(screen.getByText('Send'))
      await waitFor(() => expect(bodies()).toEqual(['mine', 'a9', 'a8', 'a7']))
      await backToList()
      expect(names()).toEqual(['alice', 'bob'])
      expect(screen.queryByText('NEW')).not.toBeInTheDocument()
    })

    it('finds the older mail again on the way back, and starts over on reload', async () => {
      const mail = longMail()
      mail[3].mail_text = '<a href="/id/500">a node</a>'
      mockBackend({
        mail,
        listingAmount: 2,
        nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Linked node' }) },
      })
      renderApp('/mail')
      await screen.findByText('alice')
      await userEvent.click(olderMail())
      await userEvent.click(await screen.findByText('bob'))
      await userEvent.click(screen.getByText('a node'))
      await screen.findByRole('heading', { name: 'Linked node' })

      act(() => window.history.back())
      expect(await screen.findByText('a node')).toBeInTheDocument()
      await backToList()
      expect(names()).toEqual(['alice', 'bob'])

      await reload()
      await waitFor(() => expect(names()).toEqual(['alice']))
    })

    it('offers older mail where a conversation has none loaded to go by', async () => {
      mockBackend({ mail: longMail(), listingAmount: 2 })
      renderApp('/mail/4000')
      expect(await screen.findByText('No messages yet')).toBeInTheDocument()

      await userEvent.click(olderMail())
      await screen.findByText(/loaded back to 06/)
      await userEvent.click(olderMail())
      expect(await screen.findByText('c5')).toBeInTheDocument()
    })

    it('links to the site where the template does not page yet', async () => {
      const backend = mockBackend()
      backend.on(MAIL_PAGE, () => ({ body: jsonScript('kymono.mail', longMail()) }))
      renderApp('/mail')

      expect(await screen.findByText('more in /id/24')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'load older mail' })).not.toBeInTheDocument()
    })
  })
})
