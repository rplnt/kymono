import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawKItems, rawLastKItem } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

// Leave the page through a real in-app link, then come back like the back button does
const goBack = () =>
  act(async () => {
    window.history.back()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

const target = () => nodeResponse({ node_id: '777', node_name: 'Elsewhere' })

describe('coming back to the K page', () => {
  beforeEach(() => setStoredConfig({ 'k.autoLoadOnScroll': false }))

  it('shows as many items as were revealed before leaving', async () => {
    mockBackend({ k: rawKItems(8), nodes: { '601': target() } })
    renderApp('/k')
    await screen.findByText('k item 4')
    await userEvent.click(screen.getByText(/display next/))
    await userEvent.click(screen.getByText(/display next/))
    expect(screen.getByText('k item 6')).toBeInTheDocument()

    await userEvent.click(screen.getByText('k item 1'))
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await goBack()

    expect(await screen.findByText('k item 6')).toBeInTheDocument()
    expect(screen.queryByText('k item 7')).not.toBeInTheDocument()
  })

  it('opens on the tab that was selected before leaving', async () => {
    mockBackend({
      k: rawKItems(2),
      lastK: [rawLastKItem({ node_id: '650', node_name: 'from last day' })],
      nodes: { '650': target() },
    })
    renderApp('/k')
    await screen.findByText('k item 1')
    await userEvent.click(screen.getByText('1D', { selector: '.k-tab' }))

    await userEvent.click(await screen.findByText('from last day'))
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await goBack()

    expect(await screen.findByText('from last day')).toBeInTheDocument()
    expect(screen.getByText('1D', { selector: '.k-tab' })).toHaveClass('k-tab-active')
    expect(screen.queryByText('k item 1')).not.toBeInTheDocument()
  })

  it('starts from the first items again after switching tabs', async () => {
    mockBackend({ k: rawKItems(8) })
    renderApp('/k')
    await screen.findByText('k item 4')
    await userEvent.click(screen.getByText(/display next/))

    await userEvent.click(screen.getByText('1D', { selector: '.k-tab' }))
    await screen.findByText('No karma items')
    await userEvent.click(screen.getByText('K', { selector: '.k-tab' }))

    expect(await screen.findByText('k item 4')).toBeInTheDocument()
    expect(screen.queryByText('k item 5')).not.toBeInTheDocument()
  })

  it('starts from the first items on a fresh visit', async () => {
    mockBackend({ k: rawKItems(8) })
    renderApp('/k')
    await screen.findByText('k item 4')
    await userEvent.click(screen.getByText(/display next/))

    await userEvent.click(screen.getByTitle('Home'))
    await waitFor(() => expect(screen.queryByText('k item 1')).not.toBeInTheDocument())
    await userEvent.click(screen.getByTitle('K'))

    expect(await screen.findByText('k item 4')).toBeInTheDocument()
    expect(screen.queryByText('k item 5')).not.toBeInTheDocument()
  })
})

describe('coming back to a node', () => {
  const forum = () =>
    nodeResponse({ node_id: '500', node_name: 'Some forum', template_id: '3' }, [
      { node_id: '501', node_content: 'first thread', depth: 8, node_creator: '777' },
      { node_id: '503', node_content: 'second thread', depth: 8 },
      { node_id: '504', node_content: 'third thread', depth: 8 },
    ])

  beforeEach(() =>
    setStoredConfig({ 'node.progressiveComments': true, 'node.autoLoadCommentsOnScroll': false })
  )

  const leaveAndComeBack = async () => {
    await userEvent.click(document.querySelector('#comment-501 .comment-author') as HTMLElement)
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await goBack()
    await screen.findByRole('heading', { name: 'Some forum' })
  }

  it('shows as many threads as were revealed before leaving', async () => {
    mockBackend({ nodes: { '500': forum(), '777': target() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.click(screen.getByText(/display next/))
    expect(screen.getByText('second thread')).toBeInTheDocument()

    await leaveAndComeBack()

    expect(screen.getByText('second thread')).toBeInTheDocument()
    expect(screen.queryByText('third thread')).not.toBeInTheDocument()
  })

  it('keeps comments collapsed that were collapsed before leaving', async () => {
    mockBackend({ nodes: { '500': forum(), '777': target() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.click(document.querySelector('#comment-501 .comment-header') as HTMLElement)
    expect(screen.queryByText('first thread')).not.toBeInTheDocument()

    await leaveAndComeBack()

    expect(screen.queryByText('first thread')).not.toBeInTheDocument()
    expect(document.querySelector('#comment-501')).toBeInTheDocument()
  })

  it('keeps the topic open or closed as it was left', async () => {
    mockBackend({
      nodes: {
        '500': nodeResponse(
          { node_id: '500', node_name: 'Some forum', template_id: '3', node_content: 'the topic' },
          [{ node_id: '501', node_content: 'first thread', depth: 8, node_creator: '777' }]
        ),
        '777': target(),
      },
    })
    renderApp('/id/500')
    await screen.findByText('first thread')
    // Topics start hidden (node.hideTopic); open it
    expect(screen.queryByText('the topic')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('heading', { name: 'Some forum' }))
    expect(screen.getByText('the topic')).toBeInTheDocument()

    await leaveAndComeBack()

    expect(screen.getByText('the topic')).toBeInTheDocument()
  })

  it('starts collapsed state afresh on a different node', async () => {
    mockBackend({ nodes: { '500': forum(), '777': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.click(screen.getByText(/display next/))

    await userEvent.click(document.querySelector('#comment-501 .comment-author') as HTMLElement)
    await waitFor(() => expect(window.location.hash).toBe('#/id/777'))

    expect(await screen.findByText('first thread')).toBeInTheDocument()
    expect(screen.queryByText('second thread')).not.toBeInTheDocument()
  })
})
