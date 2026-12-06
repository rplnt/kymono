import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { config } from '@/config'
import { rawMail } from '@/test/fixtures'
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

const conversation = (name: string) => screen.getByText(name).closest('.conv-entry') as HTMLElement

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
