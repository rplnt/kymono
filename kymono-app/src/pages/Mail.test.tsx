import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { config } from '@/config'
import { nodeResponse, rawMail } from '@/test/fixtures'
import { renderApp } from '@/test/render'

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
const backToList = () => userEvent.click(document.querySelector('.conv-back') as HTMLElement)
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

    const names = Array.from(document.querySelectorAll('.conv-name')).map((el) => el.textContent)
    expect(names).toEqual(['bob', 'alice'])
    expect(within(conversation('alice')).getByText(/alice: newer/)).toBeInTheDocument()
    expect(within(conversation('bob')).getByText(/you: to bob/)).toBeInTheDocument()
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

  it('sends a reply with the CSRF token and reloads', async () => {
    const backend = mockBackend({ mail: [fromThem()] })
    renderApp('/mail/2000')

    await userEvent.type(await screen.findByPlaceholderText('Write a message...'), 'hi there')
    await userEvent.click(screen.getByText('send'))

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
    await userEvent.click(screen.getByText('send'))
    await waitFor(() =>
      expect(backend.gets(`${config.base}${config.templates.mail}`)).toHaveLength(2)
    )

    // Still reloading: the thread and the form's confirmation stay where they were
    expect(screen.getByText('earlier message')).toBeInTheDocument()
    expect(screen.getByText('sent')).toBeInTheDocument()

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
})
