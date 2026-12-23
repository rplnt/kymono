import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawMail } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

// jsdom has no layout. The test says where the node's top line (in parent, filter, star)
// ends on screen; the menu covers nothing (the bar's top is 0), so the bar shows once
// that is above 0.
let lineEnd = 200
const originalScrollTo = window.scrollTo

beforeEach(() => {
  lineEnd = 200
  jest
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(() => ({ top: lineEnd, bottom: lineEnd }) as DOMRect)
  window.scrollTo = jest.fn()
  setStoredConfig({ 'global.stickyHeaders': true, 'node.progressiveComments': false })
  mockBackend({
    nodes: {
      '500': nodeResponse({
        node_id: '500',
        node_name: 'Some forum',
        node_parent: '400',
        node_parent_name: 'The parent',
      }),
      '600': nodeResponse({ node_id: '600', node_name: 'A submission', template_id: '4' }),
    },
  })
})

afterEach(() => {
  jest.restoreAllMocks()
  window.scrollTo = originalScrollTo
})

const open = async (id = '500', name = 'Some forum') => {
  renderApp(`/id/${id}`)
  await screen.findAllByText(name)
}

/** The page is scrolled so that the top line ends at `top` */
const topLineAt = (top: number) =>
  act(() => {
    lineEnd = top
    window.dispatchEvent(new Event('scroll'))
  })

const bar = () => screen.queryByRole('region', { name: 'Node' })

describe('the sticky bar of a node', () => {
  it('is not there when the option is off', async () => {
    setStoredConfig({ 'global.stickyHeaders': false, 'node.progressiveComments': false })
    await open()
    topLineAt(-100)
    await new Promise((r) => setTimeout(r, 50))
    expect(document.querySelector('.sticky-bar')).toBeNull()
  })

  it('shows once the top line has gone under the menu, and goes when it is back', async () => {
    await open()
    expect(bar()).toBeNull()
    topLineAt(-100)
    await waitFor(() => expect(bar()).not.toBeNull())
    expect(within(bar()!).getByRole('button', { name: 'Some forum' })).toBeInTheDocument()
    topLineAt(50)
    await waitFor(() => expect(bar()).toBeNull())
  })

  it('stars the node with the header: the two stars are one', async () => {
    await open()
    topLineAt(-100)
    await waitFor(() => expect(bar()).not.toBeNull())
    await userEvent.click(within(bar()!).getByTitle('Star'))
    expect(screen.getAllByTitle('Unstar')).toHaveLength(2)
  })

  it('leaves the filter of the comments to the header', async () => {
    await open()
    topLineAt(-100)
    await waitFor(() => expect(bar()).not.toBeNull())
    expect(within(bar()!).queryByRole('button', { name: 'Filter comments' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Filter comments' })).toBeInTheDocument()
  })

  it('takes the reader back to the top, where the parent is: it does not leave the node', async () => {
    await open()
    topLineAt(-100)
    await waitFor(() => expect(bar()).not.toBeNull())
    await userEvent.click(within(bar()!).getByRole('button', { name: 'Some forum' }))
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
    expect(within(bar()!).queryByRole('link')).toBeNull()
  })

  it('names a submission as its header does', async () => {
    await open('600', 'A submission')
    topLineAt(-100)
    await waitFor(() => expect(bar()).not.toBeNull())
    expect(within(bar()!).getByRole('button', { name: 'A submission' })).toBeInTheDocument()
  })
})

describe('the top row of the mail', () => {
  const openConversation = async () => {
    mockBackend({
      mail: [
        rawMail({
          mail_from: '2000',
          mail_from_name: 'alice',
          mail_to: '1000',
          mail_to_name: 'me',
        }),
      ],
    })
    renderApp('/mail/2000')
    await screen.findByText('alice', { selector: '.conv-header-name' })
  }
  const row = () => document.querySelector('.mail-top') as HTMLElement

  it('stays where it is when the option is off', async () => {
    setStoredConfig({ 'global.stickyHeaders': false })
    await openConversation()
    topLineAt(-100)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(row()).not.toHaveClass('sticky')
    expect(row()).not.toHaveClass('pinned')
  })

  it('is kept under the menu, a line under it once the mail goes on beneath it', async () => {
    await openConversation()
    expect(row()).toHaveClass('sticky')
    expect(row()).not.toHaveClass('pinned')
    topLineAt(-100)
    await waitFor(() => expect(row()).toHaveClass('pinned'))
    topLineAt(200)
    await waitFor(() => expect(row()).not.toHaveClass('pinned'))
    // No second bar: the row is it
    expect(screen.queryByRole('region', { name: 'Conversation' })).toBeNull()
  })
})
